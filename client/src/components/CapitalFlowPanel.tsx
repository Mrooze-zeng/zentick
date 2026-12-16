import React, { useMemo, useState } from 'react';
import { CapitalFlow, ChinaMarketOverview, ColorScheme } from '../types';
import { ChinaOverviewChart } from './ChinaOverviewChart';
import {
  formatAmount,
  getChangeTextClass,
  getSourceLabel,
  getTrendColors,
} from '../utils/format';

interface CapitalFlowPanelProps {
  capitalFlow: CapitalFlow | null;
  cnOverview: ChinaMarketOverview | null;
  colorScheme: ColorScheme;
}

export const CapitalFlowPanel: React.FC<CapitalFlowPanelProps> = React.memo(({
  capitalFlow,
  cnOverview,
  colorScheme,
}) => {
  const [activeTab, setActiveTab] = useState<'flow' | 'cn'>('flow');
  const colors = getTrendColors(colorScheme);

  const rows = useMemo(() => {
    if (!capitalFlow) return [];
    const b = capitalFlow.breakdown;
    return [
      { label: '超大单', inVal: b.superLargeIn, outVal: b.superLargeOut, net: b.superLargeNet },
      { label: '大单', inVal: b.largeIn, outVal: b.largeOut, net: b.largeNet },
      { label: '中单', inVal: b.mediumIn, outVal: b.mediumOut, net: b.mediumNet },
      { label: '小单', inVal: b.smallIn, outVal: b.smallOut, net: b.smallNet },
    ];
  }, [capitalFlow]);

  const maxBar = useMemo(() => {
    return Math.max(1, ...rows.flatMap((r) => [r.inVal, r.outVal]));
  }, [rows]);

  // Build SVG path for intraday net flow curve
  const svgData = useMemo(() => {
    const pts = capitalFlow?.intraday || [];
    if (pts.length < 2) return null;

    const width = 460;
    const height = 118;
    const padX = 8;
    const padY = 12;

    const allVals = pts.flatMap((p) => [p.mainNet, p.retailNet, 0]);
    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals);
    const span = Math.max(1, maxV - minV);

    const toX = (i: number) => padX + (i / (pts.length - 1)) * (width - padX * 2);
    const toY = (v: number) => padY + ((maxV - v) / span) * (height - padY * 2);

    const mainPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.mainNet).toFixed(1)}`)
      .join(' ');

    const retailPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.retailNet).toFixed(1)}`)
      .join(' ');

    const zeroY = toY(0);
    const areaPath = `${mainPath} L ${toX(pts.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${toX(0).toFixed(1)} ${zeroY.toFixed(1)} Z`;

    return {
      width,
      height,
      zeroY,
      mainPath,
      retailPath,
      areaPath,
      startLabel: pts[0].time,
      midLabel: pts[Math.floor(pts.length / 2)].time,
      endLabel: pts[pts.length - 1].time,
      latestMain: pts[pts.length - 1].mainNet,
      latestRetail: pts[pts.length - 1].retailNet,
    };
  }, [capitalFlow]);

  if (!capitalFlow) {
    return (
      <section className="h-52 shrink-0 bg-[#101520] px-4 flex items-center justify-center text-xs text-slate-500">
        加载资金流向数据...
      </section>
    );
  }

  const b = capitalFlow.breakdown;

  return (
    <section className="h-56 shrink-0 bg-[#101520] flex flex-col select-none">
      {/* Header Summary Strip */}
      <div className="h-9 px-3.5 border-b border-slate-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#0b0e14] p-0.5 rounded border border-slate-800">
            <button
              onClick={() => setActiveTab('flow')}
              className={`px-2 py-0.5 text-xs font-semibold rounded cursor-pointer transition-colors ${
                activeTab === 'flow'
                  ? 'bg-[#1d273b] text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              资金流向分析
            </button>
            <button
              onClick={() => setActiveTab('cn')}
              className={`px-2 py-0.5 text-xs font-semibold rounded cursor-pointer transition-colors ${
                activeTab === 'cn'
                  ? 'bg-[#1d273b] text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              中国A股总览
            </button>
          </div>
          {activeTab === 'flow' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
              {getSourceLabel(capitalFlow.source)} · {capitalFlow.currency}
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums">
          <div>
            <span className="text-slate-400 mr-1">主力净流入</span>
            <span className={`font-bold ${getChangeTextClass(b.mainNet, colorScheme)}`}>
              {formatAmount(b.mainNet, true)}
            </span>
          </div>
          <div className="hidden md:block">
            <span className="text-slate-400 mr-1">超大单</span>
            <span className={`font-semibold ${getChangeTextClass(b.superLargeNet, colorScheme)}`}>
              {formatAmount(b.superLargeNet, true)}
            </span>
          </div>
          <div className="hidden md:block">
            <span className="text-slate-400 mr-1">大单</span>
            <span className={`font-semibold ${getChangeTextClass(b.largeNet, colorScheme)}`}>
              {formatAmount(b.largeNet, true)}
            </span>
          </div>
          <div>
            <span className="text-slate-400 mr-1">中小单</span>
            <span className={`font-semibold ${getChangeTextClass(b.retailNet, colorScheme)}`}>
              {formatAmount(b.retailNet, true)}
            </span>
          </div>
        </div>
      </div>

      {/* Body */}
      {activeTab === 'cn' ? (
        <div className="flex-1 min-h-0">
          <ChinaOverviewChart overview={cnOverview} colorScheme={colorScheme} />
        </div>
      ) : (
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80">
        {/* Left: Tiered Inflow vs Outflow Breakdown */}
        <div className="lg:col-span-5 px-3.5 py-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
            <span>资金分层</span>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-xs ${colors.upSolid}`} /> 流入
              </span>
              <span className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-xs ${colors.downSolid}`} /> 流出
              </span>
              <span className="w-16 text-right">净流入</span>
            </div>
          </div>

          <div className="space-y-2">
            {rows.map((row) => {
              const inPct = Math.min(100, (row.inVal / maxBar) * 100);
              const outPct = Math.min(100, (row.outVal / maxBar) * 100);
              return (
                <div key={row.label} className="grid grid-cols-12 items-center gap-2 text-[11px] tabular-nums">
                  <span className="col-span-2 text-slate-300 font-medium">{row.label}</span>
                  <div className="col-span-7 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 h-1.5 bg-slate-800/90 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${colors.upSolid} rounded-full transition-all duration-300`}
                          style={{ width: `${inPct}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 w-12 text-right">
                        {formatAmount(row.inVal)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 h-1.5 bg-slate-800/90 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${colors.downSolid} rounded-full transition-all duration-300`}
                          style={{ width: `${outPct}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 w-12 text-right">
                        {formatAmount(row.outVal)}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`col-span-3 text-right font-semibold ${getChangeTextClass(
                      row.net,
                      colorScheme
                    )}`}
                  >
                    {formatAmount(row.net, true)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Intraday Net Capital Flow Curve */}
        <div className="lg:col-span-7 px-3.5 py-2 flex flex-col justify-between min-h-0">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="font-medium text-slate-300">日内资金净流入趋势</span>
            <div className="flex items-center gap-3 tabular-nums">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                主力:
                <span className={getChangeTextClass(b.mainNet, colorScheme)}>
                  {formatAmount(b.mainNet, true)}
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                散户:
                <span className={getChangeTextClass(b.retailNet, colorScheme)}>
                  {formatAmount(b.retailNet, true)}
                </span>
              </span>
            </div>
          </div>

          {svgData ? (
            <div className="flex-1 min-h-0 flex flex-col justify-center">
              <svg
                viewBox={`0 0 ${svgData.width} ${svgData.height}`}
                className="w-full h-[112px] overflow-visible"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="mainFlowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Zero axis */}
                <line
                  x1="0"
                  x2={svgData.width}
                  y1={svgData.zeroY}
                  y2={svgData.zeroY}
                  stroke="#334155"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />

                {/* Main net inflow area + line */}
                <path d={svgData.areaPath} fill="url(#mainFlowGrad)" />
                <path
                  d={svgData.mainPath}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />

                {/* Retail net flow dashed line */}
                <path
                  d={svgData.retailPath}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="1.5"
                  strokeDasharray="4 2"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              <div className="flex items-center justify-between text-[10px] text-slate-500 tabular-nums mt-0.5">
                <span>{svgData.startLabel}</span>
                <span>{svgData.midLabel}</span>
                <span>{svgData.endLabel}</span>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              暂无日内资金曲线
            </div>
          )}
        </div>
      </div>
      )}
    </section>
  );
});
