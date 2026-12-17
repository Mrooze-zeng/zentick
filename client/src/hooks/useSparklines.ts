import { useEffect, useMemo, useRef, useState } from 'react';
import { KlineBar, KlineInterval, MarketType, Quote } from '../types';

export type SparklinePhase = 'prev_day' | 'call_auction' | 'today';

export interface SparklineSeries {
  prices: number[];
  /** Fraction (0..1) of the trading day's total minutes covered by `prices` */
  progress: number;
  phase: SparklinePhase;
}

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

function getSessionTotalSlots(market: MarketType): number {
  if (market === 'CN') return 241; // 09:30-11:30, 13:00-15:00
  if (market === 'HK') return 331; // 09:30-12:00, 13:00-16:00
  return 391; // 09:30-16:00 ET
}

/**
 * Determines the current market session phase:
 * - 'prev_day': Weekend, or weekday before call auction (CN/HK < 09:15, US < 09:25 ET)
 * - 'call_auction': Weekday during call auction (CN/HK 09:15-09:29, US 09:25-09:29 ET)
 * - 'today': Weekday at or after market open (>= 09:30 local time)
 */
export function getMarketSessionPhase(market: MarketType, now = new Date()): SparklinePhase {
  const { isWeekday, mins } = getMarketLocalParts(now, market);
  if (!isWeekday) return 'prev_day';
  const auctionStart = market === 'US' ? 9 * 60 + 25 : 9 * 60 + 15;
  const openStart = 9 * 60 + 30;
  if (mins < auctionStart) return 'prev_day';
  if (mins < openStart) return 'call_auction';
  return 'today';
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

function buildSparklineSeries(bars: KlineBar[], market: MarketType): SparklineSeries {
  const now = new Date();
  const phase = getMarketSessionPhase(market, now);
  const { dateStr: todayStr, mins } = getMarketLocalParts(now, market);
  const totalSlots = getSessionTotalSlots(market);

  // 1. Before call auction or on weekend: show previous trading day's valid session curve
  if (phase === 'prev_day') {
    return {
      prices: bars.length >= 2 ? downsampleCloses(bars, 32) : [],
      progress: 1,
      phase: 'prev_day',
    };
  }

  // Filter strictly for bars belonging to today's local trading date
  const todayBars = bars.filter(
    (b) => getMarketLocalParts(new Date(b.time * 1000), market).dateStr === todayStr
  );

  // 2. During call auction (09:15-09:29): show today's auction state (never yesterday's curve)
  if (phase === 'call_auction') {
    return {
      prices: todayBars.length >= 2 ? downsampleCloses(todayBars, 32) : [],
      progress: Math.max(0.06, Math.min(1, todayBars.length / totalSlots)),
      phase: 'call_auction',
    };
  }

  // 3. During/after today's trading session (>= 09:30): show today's intraday curve scaled to session length
  if (todayBars.length >= 2) {
    return {
      prices: downsampleCloses(todayBars, 32),
      progress: Math.max(0.08, Math.min(1, todayBars.length / totalSlots)),
      phase: 'today',
    };
  }

  // First few minutes of open (09:30-09:35) before 2nd minute bar arrives: show today's live state
  if (mins < 9 * 60 + 35) {
    return {
      prices: todayBars.map((b) => b.close),
      progress: 0.08,
      phase: 'call_auction',
    };
  }

  // Holiday fallback (> 09:35 with zero bars from today): show previous trading day's closed curve
  return {
    prices: bars.length >= 2 ? downsampleCloses(bars, 32) : [],
    progress: 1,
    phase: 'prev_day',
  };
}

/**
 * Lazily fetches real intraday sparkline series for watchlist stocks in small batches,
 * refreshing every 30s when visible.
 */
export function useSparklines(
  watchlist: Quote[],
  fetchKlines: (symbol: string, interval: KlineInterval) => Promise<{ bars: KlineBar[]; source: string }>,
  enabled = true
): Record<string, SparklineSeries> {
  const [sparklines, setSparklines] = useState<Record<string, SparklineSeries>>({});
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
      const stale = items.filter((item) => now - (fetchedAtRef.current[item.symbol] || 0) > 45_000);
      if (stale.length === 0) return;

      for (let i = 0; i < stale.length; i += 3) {
        if (cancelled || document.hidden) return;
        const batch = stale.slice(i, i + 3);
        const results = await Promise.all(
          batch.map(async (item) => {
            try {
              const res = await fetchKlines(item.symbol, 'intraday');
              return {
                sym: item.symbol,
                series: buildSparklineSeries(res.bars || [], item.market),
              };
            } catch {
              // ignore transient errors
            }
            return null;
          })
        );
        if (cancelled) return;
        const updates: Record<string, SparklineSeries> = {};
        const ts = Date.now();
        for (const r of results) {
          if (r) {
            fetchedAtRef.current[r.sym] = ts;
            updates[r.sym] = r.series;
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
