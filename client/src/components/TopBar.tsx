import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  PictureInPicture2,
  Pin,
  PinOff,
  Plus,
  Search,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { desktopBridge } from '../services/desktopBridge';
import { ColorScheme, MarketStatus, Quote, SearchResult } from '../types';
import { formatPct, formatPrice, getChangeTextClass } from '../utils/format';

interface TopBarProps {
  indices: Quote[];
  status: MarketStatus | null;
  connected: boolean;
  colorScheme: ColorScheme;
  onToggleColorScheme: () => void;
  onSearch: (q: string) => Promise<SearchResult[]>;
  onSelectSearchResult: (item: SearchResult) => void;
  watchlistSymbols: Set<string>;
  onOpenWidgetMode: () => void;
  hasUpdate: boolean;
  latestVersion?: string;
  onOpenUpdateModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  indices,
  status,
  connected,
  colorScheme,
  onToggleColorScheme,
  onSearch,
  onSelectSearchResult,
  watchlistSymbols,
  onOpenWidgetMode,
  hasUpdate,
  latestVersion,
  onOpenUpdateModal,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pinned, setPinned] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const isDesktop = desktopBridge.isDesktop();

  useEffect(() => {
    if (isDesktop) {
      desktopBridge.getAlwaysOnTop().then(setPinned).catch(() => {});
    }
  }, [isDesktop]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await onSearch(trimmed);
        setResults(res);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, onSearch]);

  const handleTogglePin = async () => {
    if (!isDesktop) return;
    const next = await desktopBridge.toggleAlwaysOnTop();
    setPinned(next);
  };

  return (
    <header className="h-12 shrink-0 bg-[#101520] border-b border-slate-800/90 px-3 flex items-center justify-between gap-3 select-none">
      {/* Left: Brand + Indices */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-[#0d1424] border border-sky-400/40 flex items-center justify-center shadow-sm shadow-sky-500/20">
            <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none">
              <path
                d="M5 23 L11.5 16.5 L16.5 19.5 L26 9"
                stroke="url(#ztLogoGrad)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="26" cy="9" r="2.4" fill="#34d399" />
              <defs>
                <linearGradient id="ztLogoGrad" x1="5" y1="23" x2="26" y2="9" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#34d399" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="leading-tight hidden sm:block">
            <div className="text-[13px] font-bold tracking-tight text-slate-100">ZenTick</div>
            <div className="text-[10px] text-slate-400">港美A股实时终端</div>
          </div>
        </div>

        <div className="h-5 w-px bg-slate-800 shrink-0" />

        {/* Major Indices Strip */}
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
          {indices.map((idx) => {
            const colorCls = getChangeTextClass(idx.changePct, colorScheme);
            return (
              <div key={idx.symbol} className="flex items-center gap-1.5 text-xs shrink-0">
                <span className="text-slate-400 font-medium">{idx.name}</span>
                <span className="tabular-nums font-semibold text-slate-200">
                  {formatPrice(idx.price, idx.market)}
                </span>
                <span className={`tabular-nums font-medium ${colorCls}`}>
                  {formatPct(idx.changePct)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Search + Status + Controls */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Search box */}
        <div ref={containerRef} className="relative w-52 md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder="搜索港/美/A股代码或名称 (如 NVDA / 00700 / 600519)"
            className="w-full h-7 pl-8 pr-7 text-xs rounded-md bg-[#0b0e14] border border-slate-700/80 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/70"
          />
          {query && (
            <button
              onClick={() => {
                setQuery('');
                setResults([]);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {open && query.trim() && (
            <div className="absolute right-0 mt-1.5 w-80 max-h-80 overflow-y-auto bg-[#151c2c] border border-slate-700/90 rounded-lg shadow-2xl z-50">
              {loading && (
                <div className="px-3 py-3 text-xs text-slate-400 text-center">搜索中...</div>
              )}
              {!loading && results.length === 0 && (
                <div className="px-3 py-3 text-xs text-slate-400 text-center">未找到匹配的港股或美股</div>
              )}
              {!loading &&
                results.map((item) => {
                  const inList = watchlistSymbols.has(item.symbol);
                  return (
                    <button
                      key={item.symbol}
                      onClick={() => {
                        onSelectSearchResult(item);
                        setOpen(false);
                        setQuery('');
                      }}
                      className="w-full px-3 py-2 flex items-center justify-between hover:bg-slate-800/80 transition-colors text-left border-b border-slate-800/50 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] px-1 py-0.5 rounded font-semibold ${
                              item.market === 'HK'
                                ? 'bg-cyan-500/15 text-cyan-300'
                                : item.market === 'CN'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-indigo-500/15 text-indigo-300'
                            }`}
                          >
                            {item.market === 'CN' ? 'A' : item.market}
                          </span>
                          <span className="text-xs font-semibold text-slate-100 truncate">
                            {item.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {item.symbol}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded flex items-center gap-1 shrink-0 ${
                          inList
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {inList ? '已自选' : <><Plus className="w-3 h-3" /> 自选</>}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}
        </div>

        {/* Market Session Status */}
        {status && (
          <div className="hidden xl:flex items-center gap-2 text-[11px] px-2 py-1 rounded bg-[#0b0e14] border border-slate-800">
            {status.cn && (
              <>
                <span className="flex items-center gap-1 text-slate-300">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      status.cn.status === 'trading' ? 'bg-emerald-400' : 'bg-slate-500'
                    }`}
                  />
                  A:{status.cn.label}
                </span>
                <span className="text-slate-700">|</span>
              </>
            )}
            <span className="flex items-center gap-1 text-slate-300">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  status.hk.status === 'trading' ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              港:{status.hk.label}
            </span>
            <span className="text-slate-700">|</span>
            <span className="flex items-center gap-1 text-slate-300">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  status.us.status === 'trading'
                    ? 'bg-emerald-400'
                    : status.us.status === 'pre_market' || status.us.status === 'after_hours'
                      ? 'bg-amber-400'
                      : 'bg-slate-500'
                }`}
              />
              美:{status.us.label}
            </span>
          </div>
        )}

        {/* Color Scheme Toggle */}
        <button
          onClick={onToggleColorScheme}
          title="切换涨跌配色习惯"
          className="h-7 px-2 rounded-md text-[11px] font-medium bg-[#182032] hover:bg-[#222d45] border border-slate-700/70 text-slate-200 transition-colors cursor-pointer"
        >
          {colorScheme === 'cn' ? (
            <span>
              <span className="text-rose-400">红涨</span>
              <span className="text-emerald-400">绿跌</span>
            </span>
          ) : (
            <span>
              <span className="text-emerald-400">绿涨</span>
              <span className="text-rose-400">红跌</span>
            </span>
          )}
        </button>

        {/* Data / Connection indicator */}
        <div
          title={
            connected
              ? `WebSocket 已连接 (${status?.dataMode === 'hybrid' ? '实时公开源 + 盘口模拟' : '高仿真模拟引擎'})`
              : '正在重连行情服务...'
          }
          className={`h-7 px-2 rounded-md text-[11px] flex items-center gap-1.5 border ${
            connected
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          <span className="hidden lg:inline">
            {connected ? (status?.dataMode === 'hybrid' ? '混合实时' : '模拟推送') : '重连中'}
          </span>
          {connected && <Activity className="w-3 h-3 animate-pulse" />}
        </div>

        {/* Update Available / Check Update Button */}
        <button
          onClick={onOpenUpdateModal}
          title={hasUpdate ? `发现新版本 v${latestVersion}，点击查看更新` : '检查新版本'}
          className={`h-7 px-2 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer border ${
            hasUpdate
              ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-300 animate-pulse'
              : 'bg-[#182032] hover:bg-[#222d45] border-slate-700/70 text-slate-400 hover:text-slate-200'
          }`}
        >
          <ArrowUpCircle className="w-3.5 h-3.5" />
          {hasUpdate && <span className="hidden md:inline">v{latestVersion}</span>}
        </button>

        {/* Floating Desktop Widget Mode Button */}
        <button
          onClick={onOpenWidgetMode}
          title="切换为桌面悬浮小组件（置顶 · 鼠标停留展示 · 移开隐藏）"
          className="h-7 px-2 rounded-md text-[11px] font-medium bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 flex items-center gap-1 transition-colors cursor-pointer"
        >
          <PictureInPicture2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">悬浮小组件</span>
        </button>

        {/* Desktop Always-on-Top */}
        {isDesktop && (
          <button
            onClick={handleTogglePin}
            title={pinned ? '取消窗口置顶' : '窗口置顶'}
            className={`h-7 w-7 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
              pinned
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                : 'bg-[#182032] border-slate-700/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            {pinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>
    </header>
  );
};
