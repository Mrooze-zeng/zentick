import { useCallback, useEffect, useRef, useState } from 'react';
import { isTauriApp, tauriInvoke, tauriListen } from '../services/desktopBridge';
import {
  CapitalFlow,
  ChinaMarketOverview,
  KlineBar,
  KlineInterval,
  MarketStatus,
  OrderBook,
  Quote,
  SearchResult,
  TradeTick,
} from '../types';

export function useMarketStream(selectedSymbol: string) {
  const tauriMode = isTauriApp();

  const [connected, setConnected] = useState(tauriMode);
  const [indices, setIndices] = useState<Quote[]>([]);
  const [watchlist, setWatchlist] = useState<Quote[]>([]);
  const [quotesMap, setQuotesMap] = useState<Record<string, Quote>>({});
  const [priceDirections, setPriceDirections] = useState<Record<string, 'up' | 'down' | null>>({});
  const [status, setStatus] = useState<MarketStatus | null>(null);

  const [orderBook, setOrderBook] = useState<OrderBook | null>(null);
  const [ticks, setTicks] = useState<TradeTick[]>([]);
  const [capitalFlow, setCapitalFlow] = useState<CapitalFlow | null>(null);
  const [cnOverview, setCnOverview] = useState<ChinaMarketOverview | null>(null);

  const selectedRef = useRef(selectedSymbol);
  selectedRef.current = selectedSymbol;

  // O(N) quote merge using Map lookup to avoid O(N^2) scans and redundant renders
  const mergeIncomingQuotes = useCallback((incoming: Quote[]) => {
    if (incoming.length === 0) return;
    const bySymbol = new Map<string, Quote>();
    for (const q of incoming) {
      bySymbol.set(q.symbol, q);
    }

    setQuotesMap((prev) => {
      let changed = false;
      const next = { ...prev };
      const dirs: Record<string, 'up' | 'down' | null> = {};
      for (const [sym, q] of bySymbol) {
        const old = prev[sym];
        if (!old || old.price !== q.price || old.volume !== q.volume || old.updatedAt !== q.updatedAt) {
          changed = true;
          if (old && old.price !== q.price) {
            dirs[sym] = q.price > old.price ? 'up' : 'down';
          }
          next[sym] = q;
        }
      }
      if (Object.keys(dirs).length > 0) {
        setPriceDirections((dPrev) => ({ ...dPrev, ...dirs }));
      }
      return changed ? next : prev;
    });

    setIndices((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        const u = bySymbol.get(item.symbol);
        if (u && (u.price !== item.price || u.changePct !== item.changePct)) {
          changed = true;
          return u;
        }
        return item;
      });
      return changed ? next : prev;
    });

    setWatchlist((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        const u = bySymbol.get(item.symbol);
        if (u && (u.price !== item.price || u.changePct !== item.changePct || u.volume !== item.volume)) {
          changed = true;
          return { ...u, pinned: item.pinned };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, []);

  // Load detail whenever selectedSymbol changes
  useEffect(() => {
    if (!tauriMode) return;
    let cancelled = false;
    async function loadDetail() {
      try {
        await tauriInvoke('set_active_symbol', { symbol: selectedSymbol });
        const data = await tauriInvoke<{
          quote: Quote;
          orderBook: OrderBook;
          ticks: TradeTick[];
          capitalFlow: CapitalFlow;
        } | null>('get_stock_detail', { symbol: selectedSymbol });
        if (!data || cancelled) return;
        setQuotesMap((prev) => ({ ...prev, [data.quote.symbol]: data.quote }));
        setOrderBook(data.orderBook);
        setTicks(data.ticks);
        setCapitalFlow(data.capitalFlow);
      } catch {
        // ignore transient errors
      }
    }
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedSymbol, tauriMode]);

  // Subscribe to native Rust Tauri market events
  useEffect(() => {
    if (!tauriMode) return;
    let disposed = false;
    const unsubs: Array<() => void> = [];

    async function boot() {
      try {
        const snap = await tauriInvoke<{
          indices: Quote[];
          watchlist: Quote[];
          cnOverview: ChinaMarketOverview;
          status: MarketStatus;
        }>('get_snapshot');
        if (disposed) return;

        setConnected(true);
        setIndices(snap.indices || []);
        setWatchlist(snap.watchlist || []);
        setCnOverview(snap.cnOverview || null);
        setStatus(snap.status || null);

        const map: Record<string, Quote> = {};
        for (const q of [...(snap.indices || []), ...(snap.watchlist || [])]) {
          map[q.symbol] = q;
        }
        setQuotesMap((prev) => ({ ...prev, ...map }));

        const listeners = await Promise.all([
          tauriListen<Quote[]>('market://quotes', (quotes) => mergeIncomingQuotes(quotes || [])),
          tauriListen<Quote[]>('market://watchlist', (wl) => setWatchlist(wl || [])),
          tauriListen<{
            symbol: string;
            orderBook: OrderBook;
            tick: TradeTick | null;
            capitalFlow: CapitalFlow;
          }>('market://detail', (d) => {
            if (d.symbol !== selectedRef.current) return;
            if (d.orderBook) setOrderBook(d.orderBook);
            if (d.capitalFlow) setCapitalFlow(d.capitalFlow);
            if (d.tick) {
              setTicks((prev) => [d.tick as TradeTick, ...prev].slice(0, 60));
            }
          }),
          tauriListen<ChinaMarketOverview>('market://cn-overview', (ov) => setCnOverview(ov)),
          tauriListen<MarketStatus>('market://status', (st) => setStatus(st)),
        ]);

        if (disposed) {
          for (const u of listeners) u();
        } else {
          unsubs.push(...listeners);
        }
      } catch {
        setConnected(false);
      }
    }

    void boot();
    return () => {
      disposed = true;
      for (const u of unsubs) u();
    };
  }, [tauriMode, mergeIncomingQuotes]);

  const addStock = useCallback(
    async (stock: SearchResult) => {
      if (!tauriMode) return null;
      const wl = await tauriInvoke<Quote[]>('add_watchlist', { stock });
      setWatchlist(wl);
      const added = wl.find((q) => q.symbol === stock.symbol) || null;
      if (added) setQuotesMap((prev) => ({ ...prev, [added.symbol]: added }));
      return added;
    },
    [tauriMode]
  );

  const removeStock = useCallback(
    async (symbol: string) => {
      if (!tauriMode) return;
      const wl = await tauriInvoke<Quote[]>('remove_watchlist', { symbol });
      setWatchlist(wl);
    },
    [tauriMode]
  );

  const togglePin = useCallback(
    async (symbol: string) => {
      if (!tauriMode) return;
      const wl = await tauriInvoke<Quote[]>('toggle_pin', { symbol });
      setWatchlist(wl);
    },
    [tauriMode]
  );

  const searchStocks = useCallback(
    async (query: string): Promise<SearchResult[]> => {
      if (!tauriMode || !query.trim()) return [];
      return tauriInvoke<SearchResult[]>('search_stocks', { query });
    },
    [tauriMode]
  );

  const fetchKlines = useCallback(
    async (symbol: string, interval: KlineInterval): Promise<{ bars: KlineBar[]; source: string }> => {
      if (!tauriMode) return { bars: [], source: 'simulated' };
      const res = await tauriInvoke<{ bars: KlineBar[]; source: string }>('get_klines', {
        symbol,
        interval,
      });
      return { bars: res.bars || [], source: res.source || 'simulated' };
    },
    [tauriMode]
  );

  const selectedQuote = quotesMap[selectedSymbol] || watchlist[0] || null;

  return {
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
  };
}
