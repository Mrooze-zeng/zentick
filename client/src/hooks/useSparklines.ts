import { useEffect, useMemo, useRef, useState } from 'react';
import { KlineBar, KlineInterval, Quote } from '../types';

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
 * refreshing every 60s when visible.
 */
export function useSparklines(
  watchlist: Quote[],
  fetchKlines: (symbol: string, interval: KlineInterval) => Promise<{ bars: KlineBar[]; source: string }>,
  enabled = true
): Record<string, number[]> {
  const [sparklines, setSparklines] = useState<Record<string, number[]>>({});
  const fetchedAtRef = useRef<Record<string, number>>({});

  const symbolKey = useMemo(
    () => watchlist.map((q) => q.symbol).join(','),
    [watchlist]
  );

  useEffect(() => {
    if (!enabled || !symbolKey) return;
    const symbols = symbolKey.split(',').filter(Boolean);
    let cancelled = false;

    const loadBatch = async () => {
      if (cancelled || document.hidden) return;
      const now = Date.now();
      const stale = symbols.filter((s) => now - (fetchedAtRef.current[s] || 0) > 60_000);
      if (stale.length === 0) return;

      for (let i = 0; i < stale.length; i += 3) {
        if (cancelled || document.hidden) return;
        const batch = stale.slice(i, i + 3);
        const results = await Promise.all(
          batch.map(async (sym) => {
            try {
              const res = await fetchKlines(sym, 'intraday');
              if (res.bars && res.bars.length >= 2) {
                return { sym, pts: downsampleCloses(res.bars, 32) };
              }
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
    const timer = setInterval(() => void loadBatch(), 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [symbolKey, fetchKlines, enabled]);

  return sparklines;
}
