import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  GripHorizontal,
  Lock,
  Maximize2,
  Minus,
  Pin,
  Plus,
  Search,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { ChinaOverviewChart } from './ChinaOverviewChart';
import { Sparkline } from './Sparkline';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { useColorScheme } from '../hooks/useColorScheme';
import { useMarketStream } from '../hooks/useMarketStream';
import { useSparklines } from '../hooks/useSparklines';
import { desktopBridge } from '../services/desktopBridge';
import { KlineBar, KlineInterval, SearchResult } from '../types';
import {
  formatAmount,
  formatPct,
  formatPrice,
  getChangeTextClass,
  getTrendColors,
} from '../utils/format';

interface DesktopWidgetProps {
  onExitWebPreview?: () => void;
}

const CHART_INTERVALS: Array<{ key: KlineInterval; label: string }> = [
  { key: 'intraday', label: '分时' },
  { key: '5m', label: '5分' },
  { key: '1D', label: '日K' },
];

function formatMarketTime(unixSec: number, market: 'CN' | 'HK' | 'US', isDaily: boolean): string {
  const timeZone = market === 'US' ? 'America/New_York' : 'Asia/Shanghai';
  const date = new Date(unixSec * 1000);
  if (isDaily) {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone,
      month: '2-digit',
      day: '2-digit',
    })
      .format(date)
      .replace('/', '-');
  }
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function getSessionMeta(market: 'CN' | 'HK' | 'US') {
  if (market === 'CN') {
    return { totalSlots: 241, labels: ['09:30', '11:30/13:00', '15:00'] };
  }
  if (market === 'HK') {
    return { totalSlots: 331, labels: ['09:30', '12:00/13:00', '16:00'] };
  }
  return { totalSlots: 391, labels: ['09:30', '12:45', '16:00 ET'] };
}

export const DesktopWidget: React.FC<DesktopWidgetProps> = ({ onExitWebPreview }) => {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('00700.HK');
  const initializedSelectionRef = useRef(false);
  const [tickerIdx, setTickerIdx] = useState(0);
  const [chartInterval, setChartInterval] = useState<KlineInterval>('intraday');
  const [chartBars, setChartBars] = useState<KlineBar[]>([]);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [colorScheme, toggleColorScheme] = useColorScheme();
  const [marketTab, setMarketTab] = useState<'ALL' | 'HK' | 'US' | 'CN'>('ALL');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [animPhase, setAnimPhase] = useState<'expanded' | 'collapsing' | 'collapsed'>('collapsed');
  const [transformOrigin, setTransformOrigin] = useState<string>('top right');
  const [locked, setLocked] = useState(false);

  const enterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDesktop = desktopBridge.isDesktop();
  const updater = useAppUpdater();

  const {
    connected,
    indices,
    watchlist,
    selectedQuote,
    orderBook,
    capitalFlow,
    cnOverview,
    addStock,
    removeStock,
    togglePin,
    searchStocks,
    fetchKlines,
  } = useMarketStream(selectedSymbol);

  const sparklines = useSparklines(watchlist, fetchKlines, true);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchStocks(q);
        setSearchResults(res);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, searchStocks]);

  const watchlistSymbols = useMemo(() => new Set(watchlist.map((q) => q.symbol)), [watchlist]);

  const handleToggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next && !locked) {
        setLocked(true);
        desktopBridge.setWidgetLocked(true).catch(() => {});
      }
      if (!next) {
        setSearchQuery('');
        setSearchResults([]);
      }
      return next;
    });
  };

  const handleAddFromSearch = async (item: SearchResult) => {
    if (!watchlistSymbols.has(item.symbol)) {
      await addStock(item);
    }
    setSelectedSymbol(item.symbol);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
  };

  // Auto-focus #1 priority (pinned) stock on initial watchlist load
  useEffect(() => {
    if (initializedSelectionRef.current || watchlist.length === 0) return;
    initializedSelectionRef.current = true;
    if (watchlist[0]?.pinned) {
      setSelectedSymbol(watchlist[0].symbol);
    }
  }, [watchlist]);

  useEffect(() => {
    if (isDesktop) {
      document.documentElement.classList.add('widget-mode');
      document.body.classList.add('widget-mode');
    }
    const unsub = desktopBridge.onWidgetExpandedChanged((state) => {
      setExpanded(state.expanded);
      setAnimPhase(state.phase);
      if (state.origin) setTransformOrigin(state.origin);
    });
    return () => {
      if (isDesktop) {
        document.documentElement.classList.remove('widget-mode');
        document.body.classList.remove('widget-mode');
      }
      unsub();
      if (enterTimerRef.current) clearTimeout(enterTimerRef.current);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, [isDesktop]);

  // Fetch kline/intraday bars for the mini trend chart whenever expanded or symbol/interval changes
  useEffect(() => {
    if (!expanded) return;
    let cancelled = false;
    async function loadChart() {
      try {
        const data = await fetchKlines(selectedSymbol, chartInterval);
        if (!cancelled && Array.isArray(data.bars)) {
          setChartBars(chartInterval === 'intraday' ? data.bars : data.bars.slice(-90));
        }
      } catch {
        // ignore transient fetch errors
      }
    }
    void loadChart();
    const refreshTimer = setInterval(() => {
      void loadChart();
    }, 15_000);
    return () => {
      cancelled = true;
      clearInterval(refreshTimer);
    };
  }, [selectedSymbol, chartInterval, expanded, fetchKlines]);

  // Live-update last chart point when selectedQuote price ticks
  useEffect(() => {
    if (!selectedQuote || selectedQuote.symbol !== selectedSymbol) return;
    setChartBars((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      if (last.close === selectedQuote.price) return prev;
      const next = prev.slice();
      next[next.length - 1] = {
        ...last,
        close: selectedQuote.price,
        high: Math.max(last.high, selectedQuote.price),
        low: Math.min(last.low, selectedQuote.price),
      };
      return next;
    });
  }, [selectedQuote?.price, selectedQuote?.symbol, selectedSymbol]);

  const syncWindowExpanded = (next: boolean) => {
    setExpanded(next);
    if (isDesktop) {
      desktopBridge.setWidgetExpanded(next).catch(() => {});
    }
  };

  // In Desktop mode (Tauri / Electron), main-process global cursor polling is the single source of truth
  const handleMouseEnter = () => {
    if (isDesktop) return;
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (expanded) return;
    enterTimerRef.current = setTimeout(() => {
      syncWindowExpanded(true);
    }, 180);
  };

  const handleMouseLeave = () => {
    if (isDesktop) return;
    if (enterTimerRef.current) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (locked || !expanded) return;
    leaveTimerRef.current = setTimeout(() => {
      syncWindowExpanded(false);
    }, 220);
  };

  const handleToggleLock = () => {
    setLocked((prev) => {
      const next = !prev;
      desktopBridge.setWidgetLocked(next).catch(() => {});
      return next;
    });
  };

  const handleOpenFull = () => {
    if (isDesktop) {
      desktopBridge.openFullMode().catch(() => {});
    } else if (onExitWebPreview) {
      onExitWebPreview();
    }
  };

  const cnIndices = useMemo(() => indices.filter((i) => i.market === 'CN'), [indices]);
  const globalIndices = useMemo(() => indices.filter((i) => i.market !== 'CN'), [indices]);

  const filteredWatchlist = useMemo(() => {
    if (marketTab === 'ALL') return watchlist;
    return watchlist.filter((q) => q.market === marketTab);
  }, [watchlist, marketTab]);

  // Stocks to scroll in the collapsed capsule: prefer pinned priority stocks if any, else full watchlist
  const tickerList = useMemo(() => {
    const pinned = watchlist.filter((q) => q.pinned);
    return pinned.length > 0 ? pinned : watchlist;
  }, [watchlist]);

  useEffect(() => {
    if (expanded || tickerList.length <= 1) return;
    const timer = setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % tickerList.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [expanded, tickerList.length]);

  const currentTicker =
    tickerList.length > 0 ? tickerList[tickerIdx % tickerList.length] : selectedQuote;

  const colors = getTrendColors(colorScheme);

  const topAsks = useMemo(() => orderBook?.asks.slice(0, 3) ?? [], [orderBook]);
  const topBids = useMemo(() => orderBook?.bids.slice(0, 3) ?? [], [orderBook]);
  const maxDepthVol = useMemo(
    () => Math.max(1, ...topAsks.map((a) => a.volume), ...topBids.map((b) => b.volume)),
    [topAsks, topBids]
  );

  // Build responsive SVG trend chart geometry
  const trendSvg = useMemo(() => {
    if (chartBars.length < 2) return null;
    const width = 368;
    const height = 92;
    const padX = 4;
    const padY = 8;

    const prevClose = selectedQuote?.prevClose;
    const closes = chartBars.map((b) => b.close);
    const vwaps = chartBars.map((b) => b.vwap).filter((v): v is number => typeof v === 'number');
    const allPrices = [...closes, ...vwaps];
    if (chartInterval === 'intraday' && prevClose && prevClose > 0) {
      allPrices.push(prevClose);
    }

    const minP = Math.min(...allPrices);
    const maxP = Math.max(...allPrices);
    const span = Math.max(maxP - minP, maxP * 0.002, 0.01);

    const market = selectedQuote?.market || 'HK';
    const session = getSessionMeta(market);
    const denom =
      chartInterval === 'intraday'
        ? Math.max(session.totalSlots - 1, chartBars.length - 1, 1)
        : Math.max(chartBars.length - 1, 1);

    const toX = (i: number) => padX + (i / denom) * (width - padX * 2);
    const toY = (p: number) => padY + ((maxP - p) / span) * (height - padY * 2);

    const linePath = chartBars
      .map((b, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(b.close).toFixed(1)}`)
      .join(' ');

    const areaPath = `${linePath} L ${toX(chartBars.length - 1).toFixed(1)} ${(height - padY).toFixed(1)} L ${toX(0).toFixed(1)} ${(height - padY).toFixed(1)} Z`;

    const vwapPath =
      chartInterval === 'intraday' && vwaps.length === chartBars.length
        ? chartBars
            .map(
              (b, i) =>
                `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(b.vwap as number).toFixed(1)}`
            )
            .join(' ')
        : null;

    const prevCloseY =
      chartInterval === 'intraday' && prevClose && prevClose > 0 ? toY(prevClose) : null;

    const isUp = selectedQuote ? selectedQuote.changePct >= 0 : closes[closes.length - 1] >= closes[0];
    const strokeColor = isUp ? colors.upHex : colors.downHex;

    const basePrice =
      chartInterval === 'intraday' && prevClose && prevClose > 0
        ? prevClose
        : chartBars[0].open || chartBars[0].close;

    const maxPct = basePrice > 0 ? ((maxP - basePrice) / basePrice) * 100 : 0;
    const minPct = basePrice > 0 ? ((minP - basePrice) / basePrice) * 100 : 0;
    const rangePct =
      basePrice > 0 ? ((closes[closes.length - 1] - basePrice) / basePrice) * 100 : 0;

    return {
      width,
      height,
      padX,
      linePath,
      areaPath,
      vwapPath,
      prevCloseY,
      strokeColor,
      minP,
      maxP,
      maxPct,
      minPct,
      rangePct,
      basePrice,
      denom,
      sessionLabels: session.labels,
      toX,
      toY,
    };
  }, [chartBars, chartInterval, selectedQuote, colors]);

  const hoverPoint = useMemo(() => {
    if (hoverIdx === null || !trendSvg || !chartBars[hoverIdx]) return null;
    const bar = chartBars[hoverIdx];
    const pct =
      trendSvg.basePrice > 0 ? ((bar.close - trendSvg.basePrice) / trendSvg.basePrice) * 100 : 0;
    const market = selectedQuote?.market || 'HK';
    const timeLabel = formatMarketTime(
      bar.time,
      market,
      chartInterval === '1D' || chartInterval === '1W'
    );
    return {
      x: trendSvg.toX(hoverIdx),
      y: trendSvg.toY(bar.close),
      price: bar.close,
      pct,
      timeLabel,
    };
  }, [hoverIdx, trendSvg, chartBars, chartInterval, selectedQuote?.market]);

  const supportsTransparentPill =
    !isDesktop ||
    (typeof navigator !== 'undefined' &&
      (navigator.userAgent.includes('Windows') ||
        navigator.userAgent.includes('Macintosh') ||
        navigator.userAgent.includes('Mac OS')));

  // Collapsed capsule: left drag zone & rim move the capsule; hovering/clicking stock content expands panel
  if (!expanded) {
    const tickerCls = currentTicker
      ? getChangeTextClass(currentTicker.changePct, colorScheme)
      : 'text-slate-300';
    return (
      <div
        data-tauri-drag-region
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('[data-capsule-stock]')) return;
          desktopBridge.startDragging();
        }}
        className={`widget-drag ${
          isDesktop ? 'w-full h-full' : 'w-[276px] h-[38px]'
        } flex items-center justify-center select-none cursor-grab active:cursor-grabbing ${
          supportsTransparentPill ? 'p-[3px] bg-transparent' : 'bg-[#0f1522]'
        }`}
      >
        <div
          data-tauri-drag-region
          className={`animate-pill-appear w-full h-full ${
            supportsTransparentPill
              ? 'rounded-full bg-[#0f1522]/92 backdrop-blur-md'
              : 'rounded-none bg-[#0f1522]'
          } hover:bg-[#162033] border border-sky-400/45 flex items-center justify-between gap-1 pl-2 pr-2.5 transition-colors overflow-hidden`}
        >
          <span
            data-tauri-drag-region
            className="widget-drag w-6 h-full text-slate-400 hover:text-slate-200 cursor-grab active:cursor-grabbing flex items-center justify-center shrink-0 border-r border-slate-700/60 pr-1"
            title="按住拖动胶囊位置"
            onMouseDown={(e) => {
              e.stopPropagation();
              desktopBridge.startDragging();
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <GripHorizontal className="w-3.5 h-3.5" />
          </span>

          <div
            data-capsule-stock
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onClick={() => syncWindowExpanded(true)}
            title="悬停或点击展开实时行情"
            className="widget-no-drag flex-1 min-w-0 h-full flex items-center pl-1 cursor-pointer"
          >
            {currentTicker ? (
              <div
                key={currentTicker.symbol}
                className="animate-ticker-in flex-1 min-w-0 flex items-center justify-between gap-1.5 tabular-nums"
              >
                <span className="text-[11px] font-medium text-slate-200 truncate">
                  {currentTicker.name}
                </span>
                <Sparkline
                  quote={currentTicker}
                  series={sparklines[currentTicker.symbol]}
                  colorScheme={colorScheme}
                  width={38}
                  height={16}
                />
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`text-[11px] font-bold ${tickerCls}`}>
                    {formatPrice(currentTicker.price, currentTicker.market)}
                  </span>
                  <span className={`text-[10px] font-semibold ${tickerCls}`}>
                    {formatPct(currentTicker.changePct)}
                  </span>
                </div>
              </div>
            ) : (
              <span className="flex-1 text-[11px] text-slate-400 truncate">加载行情...</span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`${
        isDesktop
          ? 'w-full h-full'
          : 'w-[416px] max-w-[calc(100vw-24px)] h-[700px] max-h-[calc(100vh-48px)]'
      } select-none ${supportsTransparentPill ? 'p-1 bg-transparent' : 'bg-[#0d121c]'}`}
    >
      <div
        style={{ transformOrigin }}
        className={`${
          animPhase === 'collapsing' ? 'animate-widget-collapse' : 'animate-widget-expand'
        } w-full h-full ${
          supportsTransparentPill ? 'rounded-xl bg-[#0d121c]/95 backdrop-blur-xl' : 'bg-[#0d121c]'
        } border border-slate-700/85 shadow-2xl flex flex-col overflow-hidden text-slate-100`}
      >
        {/* Draggable Top Bar */}
        <div
          data-tauri-drag-region
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            desktopBridge.startDragging();
          }}
          className="widget-drag h-9 shrink-0 px-2.5 bg-[#121928]/95 border-b border-slate-800 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="text-xs font-bold text-slate-100 truncate">ZenTick 灵动看盘</span>
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                connected ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
          </div>

          <div className="widget-no-drag flex items-center gap-1 shrink-0">
            {updater.showBadge && updater.updateInfo && (
              <button
                onClick={() => void updater.startUpdate()}
                disabled={updater.updating}
                title={`发现新版本 v${updater.updateInfo.latestVersion}，点击立即更新`}
                className="h-6 px-1.5 rounded text-[10px] font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-300 flex items-center gap-1 cursor-pointer"
              >
                <ArrowUpCircle className="w-3 h-3" />
                <span>
                  {updater.updating && updater.progress
                    ? `${updater.progress.percent}%`
                    : `v${updater.updateInfo.latestVersion}`}
                </span>
              </button>
            )}
            <button
              onClick={toggleColorScheme}
              title="切换红涨绿跌 / 绿涨红跌"
              className="h-6 px-1.5 rounded text-[10px] bg-slate-800/90 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              {colorScheme === 'cn' ? '红涨' : '绿涨'}
            </button>
            <button
              onClick={handleToggleLock}
              title={locked ? '已锁定展开（点击恢复移开自动隐藏）' : '锁定展开（移开鼠标不隐藏）'}
              className={`h-6 w-6 rounded flex items-center justify-center cursor-pointer transition-colors ${
                locked
                  ? 'bg-sky-500/25 text-sky-300 border border-sky-500/40'
                  : 'bg-slate-800/90 hover:bg-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            </button>
            <button
              onClick={handleOpenFull}
              title={isDesktop ? '切回完整看盘终端' : '退出小组件预览'}
              className="h-6 w-6 rounded bg-slate-800/90 hover:bg-sky-600/80 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            {isDesktop && (
              <button
                onClick={() => desktopBridge.hideToTray().catch(() => {})}
                title="隐藏到系统托盘（后台运行）"
                className="h-6 w-6 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-400 hover:text-slate-100 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Minus className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Update Progress Bar in Widget */}
        {updater.updating && updater.progress && (
          <div className="px-2.5 py-1 bg-emerald-500/10 border-b border-emerald-500/30 shrink-0">
            <div className="flex items-center justify-between text-[10px] text-emerald-300 tabular-nums mb-0.5">
              <span>{updater.progress.stage === 'launching' ? '正在启动更新程序...' : '正在下载新版本...'}</span>
              <span>{updater.progress.percent}%</span>
            </div>
            <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${updater.progress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* China A-Share Major Indices (中国大盘) */}
        <div className="px-2.5 pt-2 pb-1.5 bg-[#0b0f18] border-b border-slate-800/80 shrink-0 space-y-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            {cnIndices.map((idx) => {
              const cls = getChangeTextClass(idx.changePct, colorScheme);
              const active = idx.symbol === selectedSymbol;
              return (
                <button
                  key={idx.symbol}
                  onClick={() => setSelectedSymbol(idx.symbol)}
                  className={`rounded-md px-2 py-1 text-left border transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'bg-sky-500/15 border-sky-500/50'
                      : 'bg-[#111827]/90 border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[10px] text-slate-400 truncate">{idx.name}</div>
                  <div className={`text-[11px] font-bold leading-tight ${cls}`}>
                    {formatPrice(idx.price, idx.market)}
                  </div>
                  <div className={`text-[10px] font-semibold leading-tight ${cls}`}>
                    {formatPct(idx.changePct)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* HK & US Major Indices Strip */}
          <div className="flex items-center justify-between gap-2 px-0.5 overflow-x-auto no-scrollbar">
            {globalIndices.map((idx) => {
              const cls = getChangeTextClass(idx.changePct, colorScheme);
              return (
                <button
                  key={idx.symbol}
                  onClick={() => setSelectedSymbol(idx.symbol)}
                  className="flex items-center gap-1 text-[10px] tabular-nums shrink-0 hover:opacity-85 cursor-pointer"
                >
                  <span className="text-slate-400">
                    {idx.name.replace('指数', '').replace('500', '')}
                  </span>
                  <span className={`font-semibold ${cls}`}>{formatPct(idx.changePct)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* China A-Share Market Breadth Bar Chart (中国股票总览柱状图) */}
        <div className="bg-[#0d1320] border-b border-slate-800/80 shrink-0">
          <ChinaOverviewChart overview={cnOverview} colorScheme={colorScheme} compact />
        </div>

        {/* Focused Stock Detail: Quote + Mini Trend Chart + Capital Flow + 3-Level OrderBook */}
        {selectedQuote && (
          <div className="px-3 py-2 bg-[#111827]/90 border-b border-slate-800/90 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-slate-100 truncate">
                  {selectedQuote.name}
                </span>
                <span className="text-[10px] text-slate-400 tabular-nums">
                  {selectedQuote.code}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 tabular-nums shrink-0">
                <span
                  className={`text-base font-bold ${getChangeTextClass(
                    selectedQuote.changePct,
                    colorScheme
                  )}`}
                >
                  {formatPrice(selectedQuote.price, selectedQuote.market)}
                </span>
                <span
                  className={`text-[11px] font-semibold ${getChangeTextClass(
                    selectedQuote.changePct,
                    colorScheme
                  )}`}
                >
                  {formatPct(selectedQuote.changePct)}
                </span>
              </div>
            </div>

            {/* Mini Real-Time Price Trend Chart */}
            <div className="mt-1.5 rounded-md bg-[#0b0f18] border border-slate-800/80 px-2 pt-1.5 pb-1">
              <div className="flex items-center justify-between mb-1 gap-1">
                <div className="flex items-center gap-1 shrink-0">
                  {CHART_INTERVALS.map((iv) => (
                    <button
                      key={iv.key}
                      onClick={() => {
                        setChartInterval(iv.key);
                        setHoverIdx(null);
                      }}
                      className={`px-1.5 py-0.5 text-[10px] rounded cursor-pointer transition-colors ${
                        chartInterval === iv.key
                          ? 'bg-sky-500/20 text-sky-300 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {iv.label}
                    </button>
                  ))}
                </div>
                {hoverPoint ? (
                  <div className="flex items-center gap-1.5 text-[10px] tabular-nums">
                    <span className="text-slate-400">{hoverPoint.timeLabel}</span>
                    <span className="text-slate-100 font-semibold">
                      {formatPrice(hoverPoint.price, selectedQuote.market)}
                    </span>
                    <span className={`font-bold ${getChangeTextClass(hoverPoint.pct, colorScheme)}`}>
                      {formatPct(hoverPoint.pct)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-[9px] tabular-nums">
                    {(selectedQuote.high > 0 || trendSvg) && (
                      <span
                        className={getChangeTextClass(
                          (selectedQuote.high > 0 ? selectedQuote.high : trendSvg!.maxP) -
                            (selectedQuote.prevClose || selectedQuote.price),
                          colorScheme
                        )}
                      >
                        <span className="text-slate-400 mr-0.5">高</span>
                        <span className="font-semibold">
                          {formatPrice(
                            selectedQuote.high > 0 ? selectedQuote.high : trendSvg!.maxP,
                            selectedQuote.market
                          )}
                        </span>
                      </span>
                    )}
                    {(selectedQuote.low > 0 || trendSvg) && (
                      <span
                        className={getChangeTextClass(
                          (selectedQuote.low > 0 ? selectedQuote.low : trendSvg!.minP) -
                            (selectedQuote.prevClose || selectedQuote.price),
                          colorScheme
                        )}
                      >
                        <span className="text-slate-400 mr-0.5">低</span>
                        <span className="font-semibold">
                          {formatPrice(
                            selectedQuote.low > 0 ? selectedQuote.low : trendSvg!.minP,
                            selectedQuote.market
                          )}
                        </span>
                      </span>
                    )}
                    {chartInterval !== 'intraday' && trendSvg && (
                      <span className={`font-semibold ${getChangeTextClass(trendSvg.rangePct, colorScheme)}`}>
                        区间 {formatPct(trendSvg.rangePct)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {trendSvg ? (
                <div className="relative">
                  <svg
                    viewBox={`0 0 ${trendSvg.width} ${trendSvg.height}`}
                    className="w-full h-[86px] overflow-visible cursor-crosshair"
                    preserveAspectRatio="none"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const rawIdx = Math.round(ratio * trendSvg.denom);
                      const idx = Math.max(0, Math.min(chartBars.length - 1, rawIdx));
                      setHoverIdx(idx);
                    }}
                    onMouseLeave={() => setHoverIdx(null)}
                  >
                    <defs>
                      <linearGradient id="widgetTrendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={trendSvg.strokeColor} stopOpacity="0.32" />
                        <stop offset="100%" stopColor={trendSvg.strokeColor} stopOpacity="0.02" />
                      </linearGradient>
                    </defs>

                    {trendSvg.prevCloseY !== null && (
                      <line
                        x1="0"
                        x2={trendSvg.width}
                        y1={trendSvg.prevCloseY}
                        y2={trendSvg.prevCloseY}
                        stroke="#475569"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                    )}

                    <path d={trendSvg.areaPath} fill="url(#widgetTrendGrad)" />
                    <path
                      d={trendSvg.linePath}
                      fill="none"
                      stroke={trendSvg.strokeColor}
                      strokeWidth="1.8"
                      vectorEffect="non-scaling-stroke"
                    />

                    {trendSvg.vwapPath && (
                      <path
                        d={trendSvg.vwapPath}
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="1.2"
                        strokeDasharray="3 2"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}

                    {hoverPoint && (
                      <>
                        <line
                          x1={hoverPoint.x}
                          x2={hoverPoint.x}
                          y1="0"
                          y2={trendSvg.height}
                          stroke="#94a3b8"
                          strokeWidth="1"
                          strokeDasharray="2 2"
                          vectorEffect="non-scaling-stroke"
                        />
                        <circle
                          cx={hoverPoint.x}
                          cy={hoverPoint.y}
                          r="3"
                          fill={trendSvg.strokeColor}
                          stroke="#0b0f18"
                          strokeWidth="1.5"
                        />
                      </>
                    )}
                  </svg>

                  {/* Right-side percentage reference overlay */}
                  <div className="pointer-events-none absolute right-0.5 top-0 bottom-0 flex flex-col justify-between text-[9px] tabular-nums leading-none py-0.5">
                    <span className={`px-1 rounded bg-[#0b0f18]/75 ${getChangeTextClass(trendSvg.maxPct, colorScheme)}`}>
                      {formatPct(trendSvg.maxPct)}
                    </span>
                    {chartInterval === 'intraday' && (
                      <span className="px-1 rounded bg-[#0b0f18]/75 text-slate-500">0.00%</span>
                    )}
                    <span className={`px-1 rounded bg-[#0b0f18]/75 ${getChangeTextClass(trendSvg.minPct, colorScheme)}`}>
                      {formatPct(trendSvg.minPct)}
                    </span>
                  </div>

                  {/* Valid trading session time-axis labels */}
                  <div className="flex items-center justify-between text-[9px] text-slate-500 tabular-nums mt-0.5">
                    {chartInterval === 'intraday' ? (
                      trendSvg.sessionLabels.map((lbl) => <span key={lbl}>{lbl}</span>)
                    ) : (
                      <>
                        <span>
                          {formatMarketTime(
                            chartBars[0].time,
                            selectedQuote.market,
                            chartInterval === '1D' || chartInterval === '1W'
                          )}
                        </span>
                        <span>
                          {formatMarketTime(
                            chartBars[Math.floor(chartBars.length / 2)].time,
                            selectedQuote.market,
                            chartInterval === '1D' || chartInterval === '1W'
                          )}
                        </span>
                        <span>
                          {formatMarketTime(
                            chartBars[chartBars.length - 1].time,
                            selectedQuote.market,
                            chartInterval === '1D' || chartInterval === '1W'
                          )}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="h-[86px] flex items-center justify-center text-[10px] text-slate-500">
                  加载走势图...
                </div>
              )}
            </div>

            {/* Capital Flow Mini Strip */}
            {capitalFlow && !selectedQuote.isIndex && (
              <div className="mt-1.5 flex items-center justify-between text-[10px] bg-[#0b0f18] rounded px-2 py-1 border border-slate-800/80 tabular-nums">
                <span className="text-slate-400 flex items-center gap-1">
                  <Activity className="w-3 h-3 text-sky-400" />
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
                <span className="text-slate-500">
                  超大单{' '}
                  <span
                    className={getChangeTextClass(
                      capitalFlow.breakdown.superLargeNet,
                      colorScheme
                    )}
                  >
                    {formatAmount(capitalFlow.breakdown.superLargeNet, true)}
                  </span>
                </span>
              </div>
            )}

            {/* Compact 3-Level Bid / Ask side-by-side */}
            {orderBook && !selectedQuote.isIndex && (
              <div className="mt-1.5 grid grid-cols-2 gap-2 text-[10px] tabular-nums">
                {/* Bids */}
                <div className="space-y-0.5">
                  {topBids.map((b, i) => (
                    <div key={`wb-${i}`} className="relative flex justify-between px-1 py-[1px]">
                      <div
                        className={`absolute left-0 top-0 bottom-0 ${colors.upBgBar}`}
                        style={{ width: `${Math.min(100, (b.volume / maxDepthVol) * 100)}%` }}
                      />
                      <span className="relative z-10 text-slate-400">买{i + 1}</span>
                      <span className={`relative z-10 font-medium ${colors.upText}`}>
                        {formatPrice(b.price, selectedQuote.market)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Asks */}
                <div className="space-y-0.5">
                  {topAsks.map((a, i) => (
                    <div key={`wa-${i}`} className="relative flex justify-between px-1 py-[1px]">
                      <div
                        className={`absolute right-0 top-0 bottom-0 ${colors.downBgBar}`}
                        style={{ width: `${Math.min(100, (a.volume / maxDepthVol) * 100)}%` }}
                      />
                      <span className="relative z-10 text-slate-400">卖{i + 1}</span>
                      <span className={`relative z-10 font-medium ${colors.downText}`}>
                        {formatPrice(a.price, selectedQuote.market)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Watchlist Filter Tabs + Add Stock Button */}
        <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-800/80 shrink-0 gap-1">
          <div className="flex items-center gap-0.5">
            {(['ALL', 'HK', 'US', 'CN'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setMarketTab(t)}
                className={`px-1.5 py-0.5 text-[10px] rounded cursor-pointer transition-colors ${
                  marketTab === t
                    ? 'bg-sky-500/20 text-sky-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t === 'ALL' ? '全部' : t === 'HK' ? '港股' : t === 'US' ? '美股' : 'A股'}
              </button>
            ))}
          </div>
          <button
            onClick={handleToggleSearch}
            title="搜索并添加港股 / 美股 / A 股到自选"
            className={`px-2 py-0.5 text-[10px] rounded flex items-center gap-1 cursor-pointer transition-colors ${
              searchOpen
                ? 'bg-sky-500/25 text-sky-200 border border-sky-500/40'
                : 'bg-slate-800/90 hover:bg-sky-500/20 text-sky-300 border border-slate-700/70'
            }`}
          >
            {searchOpen ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            <span>{searchOpen ? '取消' : '加自选'}</span>
          </button>
        </div>

        {/* Inline Add Stock Search Panel */}
        {searchOpen && (
          <div className="px-2.5 py-2 bg-[#0b0f18] border-b border-slate-800/90 shrink-0 space-y-1.5">
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="输入代码/名称 (如 NVDA / 00700 / 600519)"
                className="w-full h-7 pl-7 pr-6 text-[11px] rounded bg-[#111827] border border-sky-500/40 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {searchQuery.trim() && (
              <div className="max-h-36 overflow-y-auto rounded bg-[#111827] border border-slate-800 divide-y divide-slate-800/60">
                {searching && (
                  <div className="py-2 text-center text-[10px] text-slate-400">搜索中...</div>
                )}
                {!searching && searchResults.length === 0 && (
                  <div className="py-2 text-center text-[10px] text-slate-500">未找到匹配股票</div>
                )}
                {!searching &&
                  searchResults.map((item) => {
                    const added = watchlistSymbols.has(item.symbol);
                    return (
                      <button
                        key={item.symbol}
                        onClick={() => void handleAddFromSearch(item)}
                        className="w-full px-2 py-1.5 flex items-center justify-between text-left hover:bg-slate-800/70 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[9px] px-1 rounded font-semibold shrink-0 ${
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
                          <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                            {item.code}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                            added
                              ? 'bg-slate-800 text-slate-400'
                              : 'bg-sky-500/20 text-sky-300 font-semibold'
                          }`}
                        >
                          {added ? '已添加' : '+ 添加'}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* Compact Watchlist */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/40">
          {filteredWatchlist.map((q) => {
            const active = q.symbol === selectedSymbol;
            const cls = getChangeTextClass(q.changePct, colorScheme);
            return (
              <div
                key={q.symbol}
                onClick={() => setSelectedSymbol(q.symbol)}
                className={`group w-full px-2.5 py-1.5 flex items-center justify-between text-left cursor-pointer transition-colors ${
                  active ? 'bg-sky-500/15' : 'hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void togglePin(q.symbol);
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
                  <span
                    className={`text-[9px] px-1 rounded font-semibold shrink-0 ${
                      q.market === 'HK'
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : q.market === 'CN'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-indigo-500/15 text-indigo-300'
                    }`}
                  >
                    {q.market === 'CN' ? 'A' : q.market}
                  </span>
                  <span className="text-[11px] font-medium text-slate-200 truncate">{q.name}</span>
                  {q.pinned && (
                    <span className="text-[9px] px-1 rounded bg-amber-500/15 text-amber-300 shrink-0">
                      优先
                    </span>
                  )}
                  <span className="text-[10px] text-slate-500 tabular-nums shrink-0">{q.code}</span>
                </div>
                <div className="flex items-center gap-2 tabular-nums shrink-0">
                  <Sparkline
                    quote={q}
                    series={sparklines[q.symbol]}
                    colorScheme={colorScheme}
                    width={44}
                    height={18}
                  />
                  <span className={`text-[11px] font-semibold min-w-[46px] text-right ${cls}`}>
                    {formatPrice(q.price, q.market)}
                  </span>
                  <span className={`text-[10px] font-semibold w-12 text-right ${cls}`}>
                    {formatPct(q.changePct)}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void removeStock(q.symbol);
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
      </div>
    </div>
  );
};
