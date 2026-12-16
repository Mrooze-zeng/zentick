import React, { useMemo } from 'react';
import { ChinaMarketOverview, ColorScheme } from '../types';
import { getSourceLabel, getTrendColors } from '../utils/format';

interface ChinaOverviewChartProps {
  overview: ChinaMarketOverview | null;
  colorScheme: ColorScheme;
  compact?: boolean;
}

function formatTurnoverTrillion(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '--';
  if (amount >= 1e12) return `${(amount / 1e12).toFixed(2)}万亿`;
  if (amount >= 1e8) return `${(amount / 1e8).toFixed(0)}亿`;
  return `${Math.round(amount).toLocaleString()}`;
}

export const ChinaOverviewChart: React.FC<ChinaOverviewChartProps> = React.memo(({
  overview,
  colorScheme,
  compact = false,
}) => {
  const colors = getTrendColors(colorScheme);

  const { maxCount, total, upPct, flatPct, downPct } = useMemo(() => {
    if (!overview) {
      return { maxCount: 1, total: 1, upPct: 50, flatPct: 0, downPct: 50 };
    }
    const safeCounts = overview.buckets.map((b) =>
      Number.isFinite(b.count) && b.count >= 0 ? b.count : 0
    );
    const maxC = Math.max(1, ...safeCounts);
    const up = Number.isFinite(overview.upCount) ? overview.upCount : 0;
    const flat = Number.isFinite(overview.flatCount) ? overview.flatCount : 0;
    const down = Number.isFinite(overview.downCount) ? overview.downCount : 0;
    const tot = Math.max(1, up + flat + down);
    return {
      maxCount: maxC,
      total: tot,
      upPct: (up / tot) * 100,
      flatPct: (flat / tot) * 100,
      downPct: (down / tot) * 100,
    };
  }, [overview]);

  if (!overview) {
    return (
      <div className="h-24 flex items-center justify-center text-[11px] text-slate-500">
        加载中国 A 股涨跌分布...
      </div>
    );
  }

  const barAreaHeight = compact ? 54 : 104;

  return (
    <div className={`select-none ${compact ? 'px-2.5 py-1.5' : 'px-4 py-2.5 h-full flex flex-col justify-between'}`}>
      {/* Header Row: Counts & Turnover */}
      <div className="flex items-center justify-between gap-2 text-[10px] tabular-nums">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-200">A股涨跌分布</span>
          <span className="text-[9px] px-1 py-0.5 rounded bg-slate-800 text-slate-400">
            {getSourceLabel(overview.source)}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className={colors.upText}>
            涨 <b>{overview.upCount}</b>
          </span>
          <span className="text-slate-400">
            平 <b>{overview.flatCount}</b>
          </span>
          <span className={colors.downText}>
            跌 <b>{overview.downCount}</b>
          </span>
          <span className="text-slate-400 hidden sm:inline">
            成交 <b className="text-slate-200">{formatTurnoverTrillion(overview.totalTurnover)}</b>
          </span>
        </div>
      </div>

      {/* Breadth Ratio Progress Bar */}
      <div className="mt-1 h-1.5 w-full rounded-full overflow-hidden flex bg-slate-800">
        <div
          className={`${colors.downSolid} transition-all duration-300`}
          style={{ width: `${downPct}%` }}
          title={`下跌 ${overview.downCount} 家 (${downPct.toFixed(1)}%)`}
        />
        <div
          className="bg-slate-500 transition-all duration-300"
          style={{ width: `${flatPct}%` }}
          title={`平盘 ${overview.flatCount} 家`}
        />
        <div
          className={`${colors.upSolid} transition-all duration-300`}
          style={{ width: `${upPct}%` }}
          title={`上涨 ${overview.upCount} 家 (${upPct.toFixed(1)}%)`}
        />
      </div>

      {/* 9-Bucket Vertical Bar Chart */}
      <div
        className="mt-1.5 grid grid-cols-9 gap-1 items-end tabular-nums"
        style={{ height: `${barAreaHeight + 28}px` }}
      >
        {overview.buckets.map((bucket) => {
          const ratio = bucket.count / maxCount;
          const barPx = Math.max(3, Math.round(ratio * barAreaHeight));
          const barColor =
            bucket.direction === 'up'
              ? colors.upSolid
              : bucket.direction === 'down'
                ? colors.downSolid
                : 'bg-slate-500';
          const textColor =
            bucket.direction === 'up'
              ? colors.upText
              : bucket.direction === 'down'
                ? colors.downText
                : 'text-slate-400';

          return (
            <div
              key={bucket.label}
              className="flex flex-col items-center justify-end h-full"
              title={`${bucket.label}: ${bucket.count} 家 (${((bucket.count / total) * 100).toFixed(1)}%)`}
            >
              <span className={`text-[9px] leading-none mb-1 font-medium ${textColor}`}>
                {bucket.count}
              </span>
              <div
                className={`w-full max-w-[22px] rounded-t-xs ${barColor} transition-all duration-300 opacity-90 hover:opacity-100`}
                style={{ height: `${barPx}px` }}
              />
              <span className="text-[9px] text-slate-400 mt-1 leading-none whitespace-nowrap">
                {bucket.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
});
