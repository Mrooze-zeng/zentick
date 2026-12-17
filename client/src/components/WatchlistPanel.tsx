import React, { useEffect, useMemo, useState } from 'react';
import { Pin, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { SparklineSeries } from '../hooks/useSparklines';
import { ColorScheme, Quote, SearchResult } from '../types';
import { formatPct, formatPrice, getChangeTextClass, getTrendColors } from '../utils/format';
import { Sparkline } from './Sparkline';

interface WatchlistPanelProps {
  watchlist: Quote[];
  selectedSymbol: string;
  priceDirections: Record<string, 'up' | 'down' | null>;
  sparklines?: Record<string, SparklineSeries>;
  colorScheme: ColorScheme;
  onSelect: (symbol: string) => void;
  onRemove: (symbol: string) => void;
  onTogglePin: (symbol: string) => void;
  onSearch: (q: string) => Promise<SearchResult[]>;
  onAddStock: (item: SearchResult) => Promise<void>;
}

type FilterTab = 'ALL' | 'HK' | 'US' | 'CN';

export const WatchlistPanel: React.FC<WatchlistPanelProps> = React.memo(({
  watchlist,
  selectedSymbol,
  priceDirections,
  sparklines,
  colorScheme,
  onSelect,
  onRemove,
  onTogglePin,
  onSearch,
  onAddStock,
}) => {
  const [tab, setTab] = useState<FilterTab>('ALL');
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await onSearch(q);
        setResults(res);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, onSearch]);

  const watchlistSymbols = useMemo(() => new Set(watchlist.map((q) => q.symbol)), [watchlist]);

  const filtered = useMemo(() => {
    if (tab === 'ALL') return watchlist;
    return watchlist.filter((q) => q.market === tab);
  }, [watchlist, tab]);

  const colors = getTrendColors(colorScheme);

  return (
    <aside className="w-[288px] xl:w-[310px] shrink-0 bg-[#101520] border-r border-slate-800/90 flex flex-col min-h-0 select-none">
      {/* Header & Market Tabs */}
      <div className="px-3 pt-2.5 pb-2 border-b border-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20" />
            <span>自选股</span>
            <span className="text-[11px] font-normal text-slate-500">({filtered.length})</span>
          </div>
          <button
            onClick={() => {
              setAdding((v) => !v);
              setQuery('');
              setResults([]);
            }}
            className={`px-2 py-0.5 rounded text-[11px] flex items-center gap-1 cursor-pointer transition-colors ${
              adding
                ? 'bg-sky-500/25 text-sky-200 border border-sky-500/40'
                : 'bg-slate-800 hover:bg-sky-500/20 text-sky-300 border border-slate-700/70'
            }`}
          >
            {adding ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            <span>{adding ? '取消' : '添加'}</span>
          </button>
        </div>

        {adding && (
          <div className="mb-2 space-y-1.5">
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜港/美/A股代码或名称"
                className="w-full h-7 pl-7 pr-6 text-[11px] rounded bg-[#0b0e14] border border-sky-500/40 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
            {query.trim() && (
              <div className="max-h-44 overflow-y-auto rounded bg-[#0b0e14] border border-slate-800 divide-y divide-slate-800/60">
                {loading && (
                  <div className="py-2 text-center text-[10px] text-slate-400">搜索中...</div>
                )}
                {!loading && results.length === 0 && (
                  <div className="py-2 text-center text-[10px] text-slate-500">未找到匹配股票</div>
                )}
                {!loading &&
                  results.map((item) => {
                    const inList = watchlistSymbols.has(item.symbol);
                    return (
                      <button
                        key={item.symbol}
                        onClick={async () => {
                          await onAddStock(item);
                          setAdding(false);
                          setQuery('');
                          setResults([]);
                        }}
                        className="w-full px-2 py-1.5 flex items-center justify-between text-left hover:bg-slate-800/70 cursor-pointer"
                      >
                        <div className="min-w-0 pr-1">
                          <div className="flex items-center gap-1">
                            <span
                              className={`text-[9px] px-1 rounded font-semibold ${
                                item.market === 'HK'
                                  ? 'bg-cyan-500/15 text-cyan-300'
                                  : item.market === 'CN'
                                    ? 'bg-rose-500/15 text-rose-300'
                                    : 'bg-indigo-500/15 text-indigo-300'
                              }`}
                            >
                              {item.market === 'CN' ? 'A' : item.market}
                            </span>
                            <span className="text-[11px] font-medium text-slate-100 truncate">
                              {item.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 tabular-nums">{item.symbol}</div>
                        </div>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                            inList ? 'bg-slate-800 text-slate-400' : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {inList ? '已添加' : '+ 添加'}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-4 gap-1 bg-[#0b0e14] p-0.5 rounded-md border border-slate-800/80">
          {(['ALL', 'HK', 'US', 'CN'] as FilterTab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                tab === t
                  ? 'bg-[#1d273b] text-sky-300 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t === 'ALL' ? '全部' : t === 'HK' ? '港股' : t === 'US' ? '美股' : 'A股'}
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
                        : q.market === 'CN'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-indigo-500/15 text-indigo-300'
                    }`}
                  >
                    {q.market === 'CN' ? 'A' : q.market}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{q.code}</span>
                  {q.source === 'simulated' && (
                    <span className="text-[9px] text-amber-400">模拟</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Sparkline
                  quote={q}
                  series={sparklines?.[q.symbol]}
                  colorScheme={colorScheme}
                  width={50}
                  height={22}
                />
                <div className="text-right min-w-[52px]">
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
});
