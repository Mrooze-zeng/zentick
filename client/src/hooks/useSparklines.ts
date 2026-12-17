import { useEffect, useMemo, useRef, useState } from 'react';
import { KlineBar, KlineInterval, MarketType, Quote } from '../types';

function getMarketLocalParts(date: Date, market: MarketType) {
  const timeZone = market === 'US' ? 'America/New_York' : 'Asia/Shanghai';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  const weekday = get('weekday');
  return {
    dateStr: `${get('year')}-${get('month')}-${get('day')}`,
    isWeekday: weekday !== 'Sat' && weekday !== 'Sun',
    mins: hour * 60 + minute,
  };
}

/**
 * True on a weekday before continuous trading opens (00:00–09:29 local market time),
 * covering overnight pre-open and 09:15–09:25 call auction (集合竞价).
 */
export function isMarketPreOpen(market: MarketType, now = new Date()): boolean {
  const { isWeekday, mins } = getMarketLocalParts(now, market);
  return isWeekday && mins < 9 * 60 + 30;
}

function filterTodayBarsIfPreOpen(bars: KlineBar[], market: MarketType): KlineBar[] {
  if (bars.length === 0) return [];
  const now = new Date();
  if (!isMarketPreOpen(market, now)) return bars;
  const todayStr = getMarketLocalParts(now, market).dateStr;
  return bars.filter((b) => getMarketLocalParts(new Date(b.time * 1000), market).dateStr === todayStr);
}

function downsampleCloses(bars: KlineBar[], maxPoints = 32): number[] {
  if (bars.length <= maxPoints) return bars.map((b) => b.close);
  const out: number[] = [];
  const step = (bars.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    out.push(bars[Math.round(i * step)].close);
  }
  return out;
}

/**
 * Lazily fetches real intraday sparkline arrays for watchlist stocks in small batches,
 * refreshing every 60s when visible. Filters out previous trading day bars during
 * pre-open / call auction so stale curves are never shown as today's trend.
 */
export function useSparklines(
  watchlist: Quote[],
  fetchKlines: (symbol: string, interval: KlineInterval) => Promise<{ bars: KlineBar[]; source: string }>,
  enabled = true
): Record<string, number[]> {
  const [sparklines, setSparklines] = useState<Record<string, number[]>>({});
  const fetchedAtRef = useRef<Record<string, number>>({});

  const symbolList = useMemo(
    () => watchlist.map((q) => ({ symbol: q.symbol, market: q.market })),
    [watchlist]
  );
  const symbolKey = useMemo(
    () => symbolList.map((s) => `${s.symbol}|${s.market}`).join(','),
    [symbolList]
  );

  useEffect(() => {
    if (!enabled || !symbolKey) return;
    const items = symbolKey
      .split(',')
      .filter(Boolean)
      .map((entry) => {
        const [symbol, market] = entry.split('|');
        return { symbol, market: (market || 'HK') as MarketType };
      });
    let cancelled = false;

    const loadBatch = async () => {
      if (cancelled || document.hidden) return;
      const now = Date.now();
      const stale = items.filter((item) => now - (fetchedAtRef.current[item.symbol] || 0) > 60_000);
      if (stale.length === 0) return;

      for (let i = 0; i < stale.length; i += 3) {
        if (cancelled || document.hidden) return;
        const batch = stale.slice(i, i + 3);
        const results = await Promise.all(
          batch.map(async (item) => {
            try {
              const res = await fetchKlines(item.symbol, 'intraday');
              const validBars = filterTodayBarsIfPreOpen(res.bars || [], item.market);
              if (validBars.length >= 2) {
                return { sym: item.symbol, pts: downsampleCloses(validBars, 32) };
              }
              return { sym: item.symbol, pts: [] as number[] };
            } catch {
              // ignore transient errors
            }
            return null;
          })
        );
        if (cancelled) return;
        const updates: Record<string, number[]> = {};
        const ts = Date.now();
        for (const r of results) {
          if (r) {
            fetchedAtRef.current[r.sym] = ts;
            updates[r.sym] = r.pts;
          }
        }
        if (Object.keys(updates).length > 0) {
          setSparklines((prev) => ({ ...prev, ...updates }));
        }
      }
    };

    void loadBatch();
    const timer = setInterval(() => void loadBatch(), 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [symbolKey, fetchKlines, enabled]);

  return sparklines;
}
