import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { useColorScheme } from '../hooks/useColorScheme';
import { useMarketStream } from '../hooks/useMarketStream';
import { useSparklines } from '../hooks/useSparklines';
import { desktopBridge } from '../services/desktopBridge';
import { SearchResult } from '../types';
import { CapitalFlowPanel } from './CapitalFlowPanel';
import { ChartPanel } from './ChartPanel';
import { OrderBookPanel } from './OrderBookPanel';
import { StockHeader } from './StockHeader';
import { TopBar } from './TopBar';
import { UpdateModal } from './UpdateModal';
import { WatchlistPanel } from './WatchlistPanel';

export const FullTerminal: React.FC<{ onOpenWebWidgetPreview: () => void }> = ({
  onOpenWebWidgetPreview,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('00700.HK');
  const initializedSelectionRef = useRef(false);
  const [colorScheme, toggleColorScheme] = useColorScheme();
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

  const sparklines = useSparklines(watchlist, fetchKlines, true);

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
        onToggleColorScheme={toggleColorScheme}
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
        <WatchlistPanel
          watchlist={watchlist}
          selectedSymbol={selectedSymbol}
          priceDirections={priceDirections}
          sparklines={sparklines}
          colorScheme={colorScheme}
          onSelect={setSelectedSymbol}
          onRemove={handleRemoveStock}
          onTogglePin={togglePin}
          onSearch={searchStocks}
          onAddStock={handleSelectSearchResult}
        />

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

export default FullTerminal;
