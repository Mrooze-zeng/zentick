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

interface ActiveWindow {
  startSec: number;
  endSec: number;
  totalSlots: number;
  kind: 'regular' | 'extended' | 'call_auction';
}

function getOffsetHours(market: MarketType, date: Date): number {
  if (market !== 'US') return 8;
  const m = date.getUTCMonth() + 1;
  return m >= 3 && m <= 10 ? -4 : -5;
}

/**
 * Returns the active trading session window (regular, call auction, pre-market,
 * after-hours, or night session) covering `now`, or null if outside all sessions.
 */
function getActiveSessionWindow(market: MarketType, now = new Date()): ActiveWindow | null {
  const offSec = getOffsetHours(market, now) * 3600;
  const nowSec = Math.floor(now.getTime() / 1000);
  const local = new Date((nowSec + offSec) * 1000);
  const wd = local.getUTCDay(); // 0=Sun..6=Sat
  const mins = local.getUTCHours() * 60 + local.getUTCMinutes();
  const midnightSec =
    Math.floor(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) / 1000) -
    offSec;
  const atMin = (m: number) => midnightSec + m * 60;

  if (market === 'US') {
    // Overnight night session: Sun 20:00 -> Mon 04:00, ..., Thu 20:00 -> Fri 04:00 ET
    if (wd >= 0 && wd <= 4 && mins >= 1200) {
      return { startSec: atMin(1200), endSec: atMin(1440 + 240), totalSlots: 480, kind: 'extended' };
    }
    if (wd >= 1 && wd <= 5 && mins < 240) {
      return { startSec: atMin(-240), endSec: atMin(240), totalSlots: 480, kind: 'extended' };
    }
    if (wd >= 1 && wd <= 5) {
      // Pre-market: 04:00 - 09:24 ET
      if (mins >= 240 && mins < 565) {
        return { startSec: atMin(240), endSec: atMin(570), totalSlots: 330, kind: 'extended' };
      }
      // Call auction / opening: 09:25 - 09:29 ET
      if (mins >= 565 && mins < 570) {
        return { startSec: atMin(565), endSec: atMin(570), totalSlots: 391, kind: 'call_auction' };
      }
      // Regular session: 09:30 - 16:00 ET
      if (mins >= 570 && mins <= 960) {
        return { startSec: atMin(570), endSec: atMin(960), totalSlots: 391, kind: 'regular' };
      }
      // After-hours: 16:01 - 20:00 ET
      if (mins > 960 && mins <= 1200) {
        return { startSec: atMin(960), endSec: atMin(1200), totalSlots: 240, kind: 'extended' };
      }
    }
    return null;
  }

  if (market === 'HK') {
    // Night session (e.g. HSI night futures / extended): Mon-Fri 17:15 -> next day 03:00 HKT
    if (wd >= 1 && wd <= 5 && mins >= 1035) {
      return { startSec: atMin(1035), endSec: atMin(1440 + 180), totalSlots: 585, kind: 'extended' };
    }
    if (wd >= 2 && wd <= 6 && mins <= 180) {
      return { startSec: atMin(1035 - 1440), endSec: atMin(180), totalSlots: 585, kind: 'extended' };
    }
    if (wd >= 1 && wd <= 5) {
      if (mins >= 555 && mins < 570) {
        return { startSec: atMin(555), endSec: atMin(570), totalSlots: 331, kind: 'call_auction' };
      }
      if (mins >= 570 && mins <= 960) {
        return { startSec: atMin(570), endSec: atMin(960), totalSlots: 331, kind: 'regular' };
      }
    }
    return null;
  }

  // CN A-share & night futures: Mon-Fri 21:00 -> next day 02:30 CST
  if (wd >= 1 && wd <= 5 && mins >= 1260) {
    return { startSec: atMin(1260), endSec: atMin(1440 + 150), totalSlots: 330, kind: 'extended' };
  }
  if (wd >= 2 && wd <= 6 && mins <= 150) {
    return { startSec: atMin(1260 - 1440), endSec: atMin(150), totalSlots: 330, kind: 'extended' };
  }
  if (wd >= 1 && wd <= 5) {
    if (mins >= 555 && mins < 570) {
      return { startSec: atMin(555), endSec: atMin(570), totalSlots: 241, kind: 'call_auction' };
    }
    if (mins >= 570 && mins <= 900) {
      return { startSec: atMin(570), endSec: atMin(900), totalSlots: 241, kind: 'regular' };
    }
  }
  return null;
}

/**
 * Extracts the latest contiguous session segment (splitting on gaps > 120 minutes,
 * which preserves CN/HK lunch breaks while separating distinct trading days / night sessions).
 */
function extractLatestSessionBars(bars: KlineBar[]): KlineBar[] {
  if (bars.length <= 2) return bars;
  let startIdx = 0;
  for (let i = bars.length - 1; i > 0; i--) {
    if (bars[i].time - bars[i - 1].time > 7200) {
      startIdx = i;
      break;
    }
  }
  return bars.slice(startIdx);
}

/**
 * Determines the current market session phase:
 * - 'call_auction': Weekday during call auction (CN/HK 09:15-09:29, US 09:25-09:29 ET)
 * - 'today': Active regular OR active extended/night session
 * - 'prev_day': Closed / waiting for next session
 */
export function getMarketSessionPhase(market: MarketType, now = new Date()): SparklinePhase {
  const win = getActiveSessionWindow(market, now);
  if (!win) return 'prev_day';
  if (win.kind === 'call_auction') return 'call_auction';
  return 'today';
}

function downsampleMinMax(bars: KlineBar[], buckets = 20): number[] {
  if (bars.length <= buckets * 2) return bars.map((b) => b.close);
  const out: number[] = [bars[0].close];
  const inner = bars.length - 2;
  const bucketSize = inner / buckets;
  for (let b = 0; b < buckets; b++) {
    const start = 1 + Math.floor(b * bucketSize);
    const end = Math.min(bars.length - 1, 1 + Math.floor((b + 1) * bucketSize));
    if (start >= end) continue;
    let minIdx = start;
    let maxIdx = start;
    for (let i = start + 1; i < end; i++) {
      if (bars[i].close < bars[minIdx].close) minIdx = i;
      if (bars[i].close > bars[maxIdx].close) maxIdx = i;
    }
    if (minIdx === maxIdx) {
      out.push(bars[minIdx].close);
    } else if (minIdx < maxIdx) {
      out.push(bars[minIdx].close, bars[maxIdx].close);
    } else {
      out.push(bars[maxIdx].close, bars[minIdx].close);
    }
  }
  out.push(bars[bars.length - 1].close);
  return out;
}

function normalizeBars(rawBars: KlineBar[]): KlineBar[] {
  const byTime = new Map<number, KlineBar>();
  for (const b of rawBars) {
    if (Number.isFinite(b.time) && Number.isFinite(b.close) && b.close > 0) {
      byTime.set(b.time, b);
    }
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function buildSparklineSeries(rawBars: KlineBar[], market: MarketType): SparklineSeries {
  const bars = normalizeBars(rawBars);
  const now = new Date();
  const win = getActiveSessionWindow(market, now);
  const { dateStr: todayStr, mins } = getMarketLocalParts(now, market);

  // 1. Call auction (09:15-09:29 CN/HK, 09:25-09:29 US): never show yesterday's curve
  if (win && win.kind === 'call_auction') {
    const auctionBars = bars.filter((b) => b.time >= win.startSec && b.time <= win.endSec);
    return {
      prices: auctionBars.length >= 2 ? downsampleMinMax(auctionBars) : [],
      progress: Math.max(0.06, Math.min(1, auctionBars.length / win.totalSlots)),
      phase: 'call_auction',
    };
  }

  // 2. Active extended / night / pre-market / after-hours session:
  // If this instrument actually has live bars in the current extended/night window, display them!
  if (win && win.kind === 'extended') {
    const extBars = bars.filter((b) => b.time >= win.startSec && b.time <= win.endSec);
    if (extBars.length >= 2) {
      return {
        prices: downsampleMinMax(extBars),
        progress: Math.max(0.08, Math.min(1, extBars.length / win.totalSlots)),
        phase: 'today',
      };
    }
    // Instrument has no night/extended session data -> fall back to previous completed trading session
    const latest = extractLatestSessionBars(bars);
    return {
      prices: latest.length >= 2 ? downsampleMinMax(latest) : [],
      progress: 1,
      phase: 'prev_day',
    };
  }

  // 3. Active regular session (09:30 - close): strictly show today's regular session bars
  if (win && win.kind === 'regular') {
    const regBars = bars.filter((b) => b.time >= win.startSec && b.time <= win.endSec);
    if (regBars.length >= 2) {
      return {
        prices: downsampleMinMax(regBars),
        progress: Math.max(0.08, Math.min(1, regBars.length / win.totalSlots)),
        phase: 'today',
      };
    }
    // First 5 minutes after open before 2nd bar arrives
    if (mins < 9 * 60 + 35) {
      return {
        prices: regBars.map((b) => b.close),
        progress: 0.08,
        phase: 'call_auction',
      };
    }
  }

  // 4. After today's regular close or closed/weekend/holiday:
  // If bars belong to today's regular session, show today's completed session; otherwise previous trading day's session.
  const todayBars = bars.filter(
    (b) => getMarketLocalParts(new Date(b.time * 1000), market).dateStr === todayStr
  );
  if (todayBars.length >= 2 && mins >= 9 * 60 + 30) {
    const latestToday = extractLatestSessionBars(todayBars);
    return {
      prices: downsampleMinMax(latestToday),
      progress: 1,
      phase: 'today',
    };
  }

  const latest = extractLatestSessionBars(bars);
  return {
    prices: latest.length >= 2 ? downsampleMinMax(latest) : [],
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
              if (res.source === 'simulated') {
                return null;
              }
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
