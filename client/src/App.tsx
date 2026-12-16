import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CapitalFlowPanel } from './components/CapitalFlowPanel';
import { ChartPanel } from './components/ChartPanel';
import { DesktopWidget } from './components/DesktopWidget';
import { MobileTerminal } from './components/MobileTerminal';
import { OrderBookPanel } from './components/OrderBookPanel';
import { StockHeader } from './components/StockHeader';
import { TopBar } from './components/TopBar';
import { UpdateModal } from './components/UpdateModal';
import { WatchlistPanel } from './components/WatchlistPanel';
import { useAppUpdater } from './hooks/useAppUpdater';
import { useMarketStream } from './hooks/useMarketStream';
import { desktopBridge } from './services/desktopBridge';
import { ColorScheme, SearchResult } from './types';

function isWidgetWindow(): boolean {
  const injected = (window as unknown as { __ZENTICK_MODE__?: string }).__ZENTICK_MODE__;
  if (injected === 'widget') return true;
  if (injected === 'full') return false;
  const tauriLabel = (
    window as unknown as {
      __TAURI__?: { window?: { getCurrentWindow?: () => { label?: string } } };
    }
  ).__TAURI__?.window?.getCurrentWindow?.()?.label;
  if (tauriLabel === 'widget') return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'widget';
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="h-screen w-screen bg-[#0b0e14] text-rose-300 p-4 text-xs overflow-auto">
          <div className="font-bold mb-1">ZenTick 界面加载异常</div>
          <pre className="whitespace-pre-wrap text-slate-300">{this.state.error.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function isMobileMode(): boolean {
  const injected = (window as unknown as { __ZENTICK_MODE__?: string }).__ZENTICK_MODE__;
  if (injected === 'mobile') return true;
  if (injected === 'widget') return false;
  return window.innerWidth < 768;
}

export const App: React.FC = () => {
  const [webWidgetPreview, setWebWidgetPreview] = useState(false);
  const [mobileLayout, setMobileLayout] = useState<boolean>(isMobileMode);

  useEffect(() => {
    const onResize = () => setMobileLayout(isMobileMode());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (isWidgetWindow()) {
    return (
      <AppErrorBoundary>
        <DesktopWidget />
      </AppErrorBoundary>
    );
  }

  if (mobileLayout) {
    return (
      <AppErrorBoundary>
        <MobileTerminal />
      </AppErrorBoundary>
    );
  }

  if (webWidgetPreview) {
    return (
      <div className="h-screen w-screen bg-[#0b0e14] flex items-center justify-center relative">
        <div className="text-center text-xs text-slate-500 space-y-1">
          <div>悬浮小组件预览模式（将鼠标停留在右上角胶囊上展开行情，移开自动隐藏）</div>
          <div>在 Electron 桌面端中该组件会作为独立透明置顶窗口悬浮在所有软件最前端</div>
        </div>
        <div className="fixed top-6 right-6 z-50">
          <div className="w-[372px] h-[500px] flex items-start justify-end">
            <DesktopWidget onExitWebPreview={() => setWebWidgetPreview(false)} />
          </div>
        </div>
      </div>
    );
  }

  return <FullTerminal onOpenWebWidgetPreview={() => setWebWidgetPreview(true)} />;
};

const FullTerminal: React.FC<{ onOpenWebWidgetPreview: () => void }> = ({
  onOpenWebWidgetPreview,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('00700.HK');
  const initializedSelectionRef = useRef(false);
  const [colorScheme, setColorScheme] = useState<ColorScheme>('cn');
  const [updateModalOpen, setUpdateModalOpen] = useState(false);

  const updater = useAppUpdater();

  const {
    connected,
    indices,
    watchlist,
    selectedQuote,
    priceDirections,
    status,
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

  useEffect(() => {
    if (initializedSelectionRef.current || watchlist.length === 0) return;
    initializedSelectionRef.current = true;
    if (watchlist[0]?.pinned) {
      setSelectedSymbol(watchlist[0].symbol);
    }
  }, [watchlist]);

  const watchlistSymbols = useMemo(
    () => new Set(watchlist.map((q) => q.symbol)),
    [watchlist]
  );

  const handleSelectSearchResult = async (item: SearchResult) => {
    if (!watchlistSymbols.has(item.symbol)) {
      await addStock(item);
    }
    setSelectedSymbol(item.symbol);
  };

  const handleRemoveStock = async (symbol: string) => {
    await removeStock(symbol);
    if (symbol === selectedSymbol) {
      const next = watchlist.find((q) => q.symbol !== symbol);
      if (next) setSelectedSymbol(next.symbol);
    }
  };

  const handleOpenWidgetMode = () => {
    if (desktopBridge.isDesktop()) {
      desktopBridge.openWidgetMode().catch(() => {});
    } else {
      onOpenWebWidgetPreview();
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0e14] text-slate-100 overflow-hidden">
      <TopBar
        indices={indices}
        status={status}
        connected={connected}
        colorScheme={colorScheme}
        onToggleColorScheme={() => setColorScheme((s) => (s === 'cn' ? 'us' : 'cn'))}
        onSearch={searchStocks}
        onSelectSearchResult={handleSelectSearchResult}
        watchlistSymbols={watchlistSymbols}
        onOpenWidgetMode={handleOpenWidgetMode}
        hasUpdate={updater.showBadge}
        latestVersion={updater.updateInfo?.latestVersion}
        onOpenUpdateModal={() => {
          setUpdateModalOpen(true);
          if (!updater.updateInfo) {
            void updater.checkForUpdate(true);
          }
        }}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left: HK & US Watchlist */}
        <WatchlistPanel
          watchlist={watchlist}
          selectedSymbol={selectedSymbol}
          priceDirections={priceDirections}
          colorScheme={colorScheme}
          onSelect={setSelectedSymbol}
          onRemove={handleRemoveStock}
          onTogglePin={togglePin}
          onSearch={searchStocks}
          onAddStock={handleSelectSearchResult}
        />

        {/* Center: Stock Header + Interactive Chart + Capital Flow */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <StockHeader quote={selectedQuote} colorScheme={colorScheme} />
          <ChartPanel
            symbol={selectedSymbol}
            quote={selectedQuote}
            colorScheme={colorScheme}
            fetchKlines={fetchKlines}
          />
          <CapitalFlowPanel
            capitalFlow={capitalFlow}
            cnOverview={cnOverview}
            colorScheme={colorScheme}
          />
        </main>

        {/* Right: Order Book (5/10 levels) + Live Trade Ticks */}
        <OrderBookPanel
          quote={selectedQuote}
          orderBook={orderBook}
          ticks={ticks}
          colorScheme={colorScheme}
        />
      </div>

      <UpdateModal
        open={updateModalOpen}
        info={updater.updateInfo}
        checking={updater.checking}
        updating={updater.updating}
        progress={updater.progress}
        error={updater.error}
        onClose={() => setUpdateModalOpen(false)}
        onStartUpdate={() => void updater.startUpdate()}
        onRecheck={() => void updater.checkForUpdate(true)}
        onDismiss={updater.dismissUpdate}
      />
    </div>
  );
};

export default App;
