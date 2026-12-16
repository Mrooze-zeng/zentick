import React, { useMemo, useState } from 'react';
import { Pin, Star, Trash2 } from 'lucide-react';
import { ColorScheme, Quote } from '../types';
import { formatPct, formatPrice, getChangeTextClass, getTrendColors } from '../utils/format';

interface WatchlistPanelProps {
  watchlist: Quote[];
  selectedSymbol: string;
  priceDirections: Record<string, 'up' | 'down' | null>;
  colorScheme: ColorScheme;
  onSelect: (symbol: string) => void;
  onRemove: (symbol: string) => void;
  onTogglePin: (symbol: string) => void;
}

type FilterTab = 'ALL' | 'HK' | 'US';

export const WatchlistPanel: React.FC<WatchlistPanelProps> = ({
  watchlist,
  selectedSymbol,
  priceDirections,
  colorScheme,
  onSelect,
  onRemove,
  onTogglePin,
}) => {
  const [tab, setTab] = useState<FilterTab>('ALL');

  const filtered = useMemo(() => {
    if (tab === 'ALL') return watchlist;
    return watchlist.filter((q) => q.market === tab);
  }, [watchlist, tab]);

  const colors = getTrendColors(colorScheme);

  return (
    <aside className="w-60 xl:w-64 shrink-0 bg-[#101520] border-r border-slate-800/90 flex flex-col min-h-0 select-none">
      {/* Header & Market Tabs */}
      <div className="px-3 pt-2.5 pb-2 border-b border-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20" />
            <span>自选股</span>
            <span className="text-[11px] font-normal text-slate-500">({filtered.length})</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-[#0b0e14] p-0.5 rounded-md border border-slate-800/80">
          {(['ALL', 'HK', 'US'] as FilterTab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                tab === t
                  ? 'bg-[#1d273b] text-sky-300 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t === 'ALL' ? '全部' : t === 'HK' ? '港股 HK' : '美股 US'}
            </button>
          ))}
        </div>
      </div>

      {/* Column Headers */}
      <div className="px-3 py-1.5 text-[10px] text-slate-500 flex items-center justify-between border-b border-slate-800/50">
        <span>名称 / 代码</span>
        <div className="flex items-center gap-4">
          <span>最新价</span>
          <span className="w-14 text-right">涨跌幅</span>
        </div>
      </div>

      {/* Watchlist Items */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/40">
        {filtered.map((q) => {
          const isSelected = q.symbol === selectedSymbol;
          const dir = priceDirections[q.symbol];
          const flashCls =
            dir === 'up'
              ? colorScheme === 'cn'
                ? 'animate-flash-up'
                : 'animate-flash-down'
              : dir === 'down'
                ? colorScheme === 'cn'
                  ? 'animate-flash-down'
                  : 'animate-flash-up'
                : '';

          const changeTextCls = getChangeTextClass(q.changePct, colorScheme);
          const badgeBg =
            q.changePct > 0
              ? colors.upBgSoft
              : q.changePct < 0
                ? colors.downBgSoft
                : 'bg-slate-800';

          return (
            <div
              key={q.symbol}
              onClick={() => onSelect(q.symbol)}
              className={`group px-3 py-2 flex items-center justify-between cursor-pointer transition-colors ${flashCls} ${
                isSelected
                  ? 'bg-sky-500/12 border-l-2 border-l-sky-400 pl-2.5'
                  : 'hover:bg-slate-800/45 border-l-2 border-l-transparent'
              }`}
            >
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePin(q.symbol);
                    }}
                    title={q.pinned ? '已优先显示（点击取消置顶）' : '设为优先显示（置顶并默认展示）'}
                    className={`p-0.5 rounded cursor-pointer transition-colors shrink-0 ${
                      q.pinned
                        ? 'text-amber-400 hover:text-amber-300'
                        : 'text-slate-600 opacity-0 group-hover:opacity-100 hover:text-slate-300'
                    }`}
                  >
                    <Pin className={`w-3 h-3 ${q.pinned ? 'fill-amber-400/30' : ''}`} />
                  </button>
                  <span className="text-xs font-medium text-slate-100 truncate">{q.name}</span>
                  {q.pinned && (
                    <span className="text-[9px] px-1 rounded bg-amber-500/15 text-amber-300 shrink-0">
                      优先
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`text-[9px] px-1 rounded font-semibold ${
                      q.market === 'HK'
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'bg-indigo-500/15 text-indigo-300'
                    }`}
                  >
                    {q.market}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{q.code}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <div className={`text-xs font-semibold tabular-nums ${changeTextCls}`}>
                    {formatPrice(q.price, q.market)}
                  </div>
                  <div className="text-[10px] text-slate-500 tabular-nums">{q.currency}</div>
                </div>

                <div
                  className={`w-[58px] py-1 rounded text-right pr-1.5 text-[11px] font-semibold tabular-nums ${badgeBg} ${changeTextCls}`}
                >
                  {formatPct(q.changePct)}
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(q.symbol);
                  }}
                  title="移出自选"
                  className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-rose-400 transition-opacity p-0.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
