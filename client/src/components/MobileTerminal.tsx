import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  BarChart3,
  CandlestickChart,
  ChevronLeft,
  ChevronRight,
  Layers,
  Pin,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { useColorScheme } from '../hooks/useColorScheme';
import { useMarketStream } from '../hooks/useMarketStream';
import { useSparklines } from '../hooks/useSparklines';
import { SearchResult } from '../types';
import {
  formatAmount,
  formatPct,
  formatPrice,
  formatSigned,
  formatVolume,
  getChangeTextClass,
  getTrendColors,
} from '../utils/format';
import { CapitalFlowPanel } from './CapitalFlowPanel';
import { ChartPanel } from './ChartPanel';
import { ChinaOverviewChart } from './ChinaOverviewChart';
import { OrderBookPanel } from './OrderBookPanel';
import { Sparkline } from './Sparkline';

type MobileTab = 'watchlist' | 'chart' | 'book' | 'market';

export const MobileTerminal: React.FC = () => {
  const [tab, setTab] = useState<MobileTab>('watchlist');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('00700.HK');
  const initializedRef = useRef(false);
  const [colorScheme, toggleColorScheme] = useColorScheme();
  const [marketFilter, setMarketFilter] = useState<'ALL' | 'HK' | 'US' | 'CN'>('ALL');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const updater = useAppUpdater();

  const {
    connected,
    indices,
    watchlist,
    selectedQuote,
    orderBook,
    ticks,
    capitalFlow,
    cnOverview,
    addStock,
    removeStock,
    togglePin,
    searchStocks,
    fetchKlines,
  } = useMarketStream(selectedSymbol);

  const sparklines = useSparklines(watchlist, fetchKlines, tab === 'watchlist');

  useEffect(() => {
    if (initializedRef.current || watchlist.length === 0) return;
    initializedRef.current = true;
    if (watchlist[0]?.pinned) {
      setSelectedSymbol(watchlist[0].symbol);
    }
  }, [watchlist]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchStocks(q);
        setSearchResults(res);
      } finally {
        setSearching(false);
      }
    }, 240);
    return () => clearTimeout(t);
  }, [searchQuery, searchStocks]);

  const watchlistSymbols = useMemo(() => new Set(watchlist.map((q) => q.symbol)), [watchlist]);
  const filteredWatchlist = useMemo(
    () => (marketFilter === 'ALL' ? watchlist : watchlist.filter((q) => q.market === marketFilter)),
    [watchlist, marketFilter]
  );
  const cnIndices = useMemo(() => indices.filter((i) => i.market === 'CN'), [indices]);
  const globalIndices = useMemo(() => indices.filter((i) => i.market !== 'CN'), [indices]);
  const colors = getTrendColors(colorScheme);

  // Switchable stock list for chart & book tabs (watchlist + active index if viewing an index)
  const switchableStocks = useMemo(() => {
    if (selectedQuote && !watchlistSymbols.has(selectedQuote.symbol)) {
      return [selectedQuote, ...watchlist];
    }
    return watchlist;
  }, [watchlist, watchlistSymbols, selectedQuote]);

  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (tab === 'chart' || tab === 'book') {
      activeChipRef.current?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [selectedSymbol, tab]);

  const handleStepStock = (delta: -1 | 1) => {
    if (switchableStocks.length < 2) return;
    const idx = switchableStocks.findIndex((q) => q.symbol === selectedSymbol);
    const nextIdx =
      idx < 0
        ? 0
        : (idx + delta + switchableStocks.length) % switchableStocks.length;
    setSelectedSymbol(switchableStocks[nextIdx].symbol);
  };

  const handlePickStock = (symbol: string) => {
    setSelectedSymbol(symbol);
    setTab('chart');
  };

  const handleSelectSearch = async (item: SearchResult) => {
    if (!watchlistSymbols.has(item.symbol)) {
      await addStock(item);
    }
    setSearchOpen(false);
    setSearchQuery('');
    setSelectedSymbol(item.symbol);
    if (tab !== 'book') {
      setTab('chart');
    }
  };

  return (
    <div
      className="h-screen w-screen flex flex-col bg-[#0b0e14] text-slate-100 overflow-hidden select-none"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* Mobile Top Header */}
      <header className="h-12 shrink-0 px-3 bg-[#101520] border-b border-slate-800/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#0d1424] border border-sky-400/40 flex items-center justify-center">
            <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none">
              <path
                d="M5 23 L11.5 16.5 L16.5 19.5 L26 9"
                stroke="#38bdf8"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="26" cy="9" r="2.4" fill="#34d399" />
            </svg>
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-100">ZenTick</span>
          <span
            className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-400'}`}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSearchOpen(true)}
            className="h-8 px-2.5 rounded-lg bg-[#0b0e14] border border-slate-700/80 text-xs text-slate-300 flex items-center gap-1.5"
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span>搜港/美/A股</span>
          </button>

          <button
            onClick={toggleColorScheme}
            className="h-8 px-2 rounded-lg text-[11px] font-medium bg-[#182032] border border-slate-700/70 text-slate-200"
          >
            {colorScheme === 'cn' ? '红涨' : '绿涨'}
          </button>
        </div>
      </header>

      {/* Mobile Update Banner */}
      {updater.showBadge && updater.updateInfo && (
        <div className="px-3 py-1.5 bg-emerald-500/15 border-b border-emerald-500/30 flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-1.5 text-emerald-300 min-w-0">
            <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">发现新版本 v{updater.updateInfo.latestVersion}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => void updater.startUpdate()}
              className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-semibold text-[11px]"
            >
              立即更新
            </button>
            <button
              onClick={updater.dismissUpdate}
              className="text-slate-400 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Stock Switcher Bar on Chart & Book Tabs */}
      {(tab === 'chart' || tab === 'book') && switchableStocks.length > 0 && (
        <div className="px-2 py-1.5 bg-[#0d121c] border-b border-slate-800/80 flex items-center gap-1 shrink-0">
          <button
            onClick={() => handleStepStock(-1)}
            disabled={switchableStocks.length < 2}
            aria-label="上一只股票"
            className="w-6 h-7 shrink-0 rounded-md bg-[#121928] border border-slate-800 text-slate-300 flex items-center justify-center active:bg-slate-800 disabled:opacity-35"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {switchableStocks.map((q) => {
              const active = q.symbol === selectedSymbol;
              const cls = getChangeTextClass(q.changePct, colorScheme);
              return (
                <button
                  key={q.symbol}
                  ref={active ? activeChipRef : null}
                  onClick={() => setSelectedSymbol(q.symbol)}
                  className={`shrink-0 px-2.5 py-1 rounded-md border text-[11px] flex items-center gap-1.5 tabular-nums transition-colors ${
                    active
                      ? 'bg-sky-500/20 border-sky-500/50 text-sky-200 font-semibold'
                      : 'bg-[#121928] border-slate-800/90 text-slate-300 active:bg-slate-800'
                  }`}
                >
                  <span className="max-w-[72px] truncate">{q.name}</span>
                  <span className={`text-[10px] font-semibold ${cls}`}>
                    {formatPct(q.changePct)}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => handleStepStock(1)}
            disabled={switchableStocks.length < 2}
            aria-label="下一只股票"
            className="w-6 h-7 shrink-0 rounded-md bg-[#121928] border border-slate-800 text-slate-300 flex items-center justify-center active:bg-slate-800 disabled:opacity-35"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {tab === 'watchlist' && (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Quick CN Indices Ticker */}
            <div className="px-3 py-2 bg-[#0d121c] border-b border-slate-800/80 grid grid-cols-3 gap-2 shrink-0">
              {cnIndices.map((idx) => {
                const cls = getChangeTextClass(idx.changePct, colorScheme);
                return (
                  <button
                    key={idx.symbol}
                    onClick={() => handlePickStock(idx.symbol)}
                    className="rounded-lg bg-[#111827] border border-slate-800 px-2 py-1.5 text-left tabular-nums"
                  >
                    <div className="text-[10px] text-slate-400 truncate">{idx.name}</div>
                    <div className={`text-xs font-bold ${cls}`}>{formatPrice(idx.price, idx.market)}</div>
                    <div className={`text-[10px] font-semibold ${cls}`}>{formatPct(idx.changePct)}</div>
                  </button>
                );
              })}
            </div>

            {/* Market Filter Pills */}
            <div className="px-3 py-2 flex items-center justify-between border-b border-slate-800/80 shrink-0">
              <div className="flex items-center gap-1.5">
                {(['ALL', 'HK', 'US', 'CN'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setMarketFilter(t)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                      marketFilter === t
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                        : 'bg-[#121928] text-slate-400 border border-slate-800'
                    }`}
                  >
                    {t === 'ALL' ? '全部' : t === 'HK' ? '港股' : t === 'US' ? '美股' : 'A股'}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500">{filteredWatchlist.length} 只</span>
            </div>

            {/* Watchlist Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/50">
              {filteredWatchlist.map((q) => {
                const cls = getChangeTextClass(q.changePct, colorScheme);
                const badgeBg =
                  q.changePct > 0
                    ? colors.upBgSoft
                    : q.changePct < 0
                      ? colors.downBgSoft
                      : 'bg-slate-800';
                return (
                  <div
                    key={q.symbol}
                    onClick={() => handlePickStock(q.symbol)}
                    className="px-3 py-3 flex items-center justify-between active:bg-slate-800/60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void togglePin(q.symbol);
                        }}
                        className={`p-1 rounded ${q.pinned ? 'text-amber-400' : 'text-slate-600'}`}
                      >
                        <Pin className={`w-3.5 h-3.5 ${q.pinned ? 'fill-amber-400/30' : ''}`} />
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-100 truncate">
                            {q.name}
                          </span>
                          {q.pinned && (
                            <span className="text-[9px] px-1 rounded bg-amber-500/15 text-amber-300">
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
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-indigo-500/15 text-indigo-300'
                            }`}
                          >
                            {q.market}
                          </span>
                          <span className="text-xs text-slate-400 tabular-nums">{q.code}</span>
                          {q.source === 'simulated' && <span className="text-[9px] text-amber-400">模拟</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <Sparkline
                        quote={q}
                        series={sparklines[q.symbol]}
                        colorScheme={colorScheme}
                        width={54}
                        height={24}
                      />
                      <div className="text-right min-w-[54px]">
                        <div className={`text-sm font-bold ${cls}`}>
                          {formatPrice(q.price, q.market)}
                        </div>
                        <div className="text-[10px] text-slate-500">{q.currency}</div>
                      </div>
                      <div
                        className={`min-w-[66px] py-1.5 px-2 rounded-md text-right text-xs font-bold ${badgeBg} ${cls}`}
                      >
                        {formatPct(q.changePct)}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void removeStock(q.symbol);
                        }}
                        className="p-1 text-slate-600 active:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'chart' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {selectedQuote && (
              <div className="px-3.5 py-2.5 bg-[#101520] border-b border-slate-800/90 shrink-0">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-slate-100">
                        {selectedQuote.name}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">
                        {selectedQuote.symbol}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span
                      className={`text-xl font-bold ${getChangeTextClass(
                        selectedQuote.changePct,
                        colorScheme
                      )}`}
                    >
                      {formatPrice(selectedQuote.price, selectedQuote.market)}
                    </span>
                    <span
                      className={`text-xs font-semibold ${getChangeTextClass(
                        selectedQuote.changePct,
                        colorScheme
                      )}`}
                    >
                      {formatSigned(selectedQuote.change)} ({formatPct(selectedQuote.changePct)})
                    </span>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-4 gap-2 text-[11px] tabular-nums">
                  <div>
                    <span className="text-slate-500 block">今开</span>
                    <span className="text-slate-200">{formatPrice(selectedQuote.open, selectedQuote.market)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">最高</span>
                    <span className="text-slate-200">{formatPrice(selectedQuote.high, selectedQuote.market)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">最低</span>
                    <span className="text-slate-200">{formatPrice(selectedQuote.low, selectedQuote.market)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">成交额</span>
                    <span className="text-slate-200">{formatAmount(selectedQuote.turnover)}</span>
                  </div>
                </div>
              </div>
            )}

            <ChartPanel
              symbol={selectedSymbol}
              quote={selectedQuote}
              colorScheme={colorScheme}
              fetchKlines={fetchKlines}
            />

            {capitalFlow && !selectedQuote?.isIndex && (
              <div className="px-3.5 py-2 bg-[#101520] border-t border-slate-800/80 flex items-center justify-between text-xs tabular-nums shrink-0">
                <span className="text-slate-400 flex items-center gap-1">
                  <Activity className="w-3.5 h-3.5 text-sky-400" />
                  主力净流入
                </span>
                <span
                  className={`font-bold ${getChangeTextClass(
                    capitalFlow.breakdown.mainNet,
                    colorScheme
                  )}`}
                >
                  {formatAmount(capitalFlow.breakdown.mainNet, true)} {capitalFlow.currency}
                </span>
                <button
                  onClick={() => setTab('book')}
                  className="text-sky-400 text-[11px] font-medium"
                >
                  看盘口与资金 →
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'book' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {selectedQuote && (
              <div className="px-3.5 py-2 bg-[#101520] border-b border-slate-800/90 flex items-center justify-between gap-2 shrink-0 tabular-nums">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm font-bold text-slate-100 truncate">
                    {selectedQuote.name}
                  </span>
                  <span className="text-[11px] text-slate-400">{selectedQuote.symbol}</span>
                </div>
                <div className="flex items-baseline gap-1.5 shrink-0">
                  <span
                    className={`text-base font-bold ${getChangeTextClass(
                      selectedQuote.changePct,
                      colorScheme
                    )}`}
                  >
                    {formatPrice(selectedQuote.price, selectedQuote.market)}
                  </span>
                  <span
                    className={`text-xs font-semibold ${getChangeTextClass(
                      selectedQuote.changePct,
                      colorScheme
                    )}`}
                  >
                    {formatPct(selectedQuote.changePct)}
                  </span>
                </div>
              </div>
            )}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-800/90">
              <div className="[&>aside]:w-full [&>aside]:border-l-0">
                <OrderBookPanel
                  quote={selectedQuote}
                  orderBook={orderBook}
                  ticks={ticks}
                  colorScheme={colorScheme}
                />
              </div>
              <div className="[&>section]:h-auto">
                <CapitalFlowPanel
                  capitalFlow={capitalFlow}
                  cnOverview={cnOverview}
                  colorScheme={colorScheme}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'market' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            <div className="rounded-xl bg-[#101520] border border-slate-800/90 overflow-hidden">
              <div className="px-3 py-2 border-b border-slate-800/80 text-xs font-semibold text-slate-200">
                中国 A 股核心指数
              </div>
              <div className="p-2.5 grid grid-cols-3 gap-2">
                {cnIndices.map((idx) => {
                  const cls = getChangeTextClass(idx.changePct, colorScheme);
                  return (
                    <button
                      key={idx.symbol}
                      onClick={() => handlePickStock(idx.symbol)}
                      className="rounded-lg bg-[#0b0e14] border border-slate-800 p-2 text-left tabular-nums"
                    >
                      <div className="text-[11px] text-slate-400">{idx.name}</div>
                      <div className={`text-sm font-bold mt-0.5 ${cls}`}>
                        {formatPrice(idx.price, idx.market)}
                      </div>
                      <div className={`text-xs font-semibold ${cls}`}>
                        {formatPct(idx.changePct)}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="border-t border-slate-800/80">
                <ChinaOverviewChart overview={cnOverview} colorScheme={colorScheme} />
              </div>
            </div>

            <div className="rounded-xl bg-[#101520] border border-slate-800/90 overflow-hidden">
              <div className="px-3 py-2 border-b border-slate-800/80 text-xs font-semibold text-slate-200">
                港股 & 美股核心指数
              </div>
              <div className="p-2.5 grid grid-cols-2 gap-2">
                {globalIndices.map((idx) => {
                  const cls = getChangeTextClass(idx.changePct, colorScheme);
                  return (
                    <button
                      key={idx.symbol}
                      onClick={() => handlePickStock(idx.symbol)}
                      className="rounded-lg bg-[#0b0e14] border border-slate-800 p-2.5 text-left tabular-nums"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-300">{idx.name}</span>
                        <span className="text-[10px] text-slate-500">{idx.market}</span>
                      </div>
                      <div className={`text-base font-bold mt-1 ${cls}`}>
                        {formatPrice(idx.price, idx.market)}
                      </div>
                      <div className={`text-xs font-semibold ${cls}`}>
                        {formatPct(idx.changePct)} · 成交 {formatVolume(idx.volume)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Tab Navigation */}
      <nav className="h-14 shrink-0 bg-[#101520] border-t border-slate-800/90 grid grid-cols-4">
        {[
          { key: 'watchlist' as MobileTab, label: '自选', icon: Star },
          { key: 'chart' as MobileTab, label: '走势', icon: CandlestickChart },
          { key: 'book' as MobileTab, label: '盘口资金', icon: Layers },
          { key: 'market' as MobileTab, label: 'A股大盘', icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-sky-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Full-Screen Search Sheet */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0b0e14] flex flex-col"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          <div className="h-12 px-3 bg-[#101520] border-b border-slate-800 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              autoFocus
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="输入港/美/A股代码或名称 (如 NVDA / 00700 / 600519)"
              className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            <button
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
              className="p-1.5 text-slate-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/50">
            {searching && (
              <div className="py-6 text-center text-xs text-slate-400">搜索中...</div>
            )}
            {!searching && searchQuery.trim() && searchResults.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-400">未找到匹配的港股或美股</div>
            )}
            {searchResults.map((item) => {
              const inList = watchlistSymbols.has(item.symbol);
              return (
                <button
                  key={item.symbol}
                  onClick={() => void handleSelectSearch(item)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left active:bg-slate-800/60"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] px-1 py-0.5 rounded font-semibold ${
                          item.market === 'HK'
                            ? 'bg-cyan-500/15 text-cyan-300'
                            : item.market === 'CN'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-indigo-500/15 text-indigo-300'
                        }`}
                      >
                        {item.market}
                      </span>
                      <span className="text-sm font-semibold text-slate-100">{item.name}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 tabular-nums">{item.symbol}</div>
                  </div>
                  <span
                    className={`text-xs px-2.5 py-1 rounded flex items-center gap-1 ${
                      inList ? 'bg-slate-800 text-slate-400' : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {inList ? '已自选' : <><Plus className="w-3 h-3" /> 加自选</>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
