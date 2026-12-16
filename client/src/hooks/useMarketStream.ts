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

const API_BASE = import.meta.env.VITE_API_BASE || '';

function getWsUrl(): string {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (window.location.protocol === 'file:' || window.electronAPI?.isElectron) {
    return 'ws://127.0.0.1:3001/ws';
  }
  return `${proto}//${window.location.host}/ws`;
}

function getApiUrl(path: string): string {
  if (API_BASE) return `${API_BASE}${path}`;
  if (window.location.protocol === 'file:' || window.electronAPI?.isElectron) {
    return `http://127.0.0.1:3001${path}`;
  }
  return path;
}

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

  const wsRef = useRef<WebSocket | null>(null);
  const selectedRef = useRef(selectedSymbol);
  selectedRef.current = selectedSymbol;

  const mergeIncomingQuotes = useCallback((incoming: Quote[]) => {
    setQuotesMap((prev) => {
      const next = { ...prev };
      const dirs: Record<string, 'up' | 'down' | null> = {};
      for (const q of incoming) {
        const old = prev[q.symbol];
        if (old && old.price !== q.price) {
          dirs[q.symbol] = q.price > old.price ? 'up' : 'down';
        }
        next[q.symbol] = q;
      }
      if (Object.keys(dirs).length > 0) {
        setPriceDirections((dPrev) => ({ ...dPrev, ...dirs }));
      }
      return next;
    });

    setIndices((prev) =>
      prev.map((item) => incoming.find((q) => q.symbol === item.symbol) || item)
    );
    setWatchlist((prev) =>
      prev.map((item) => {
        const updated = incoming.find((q) => q.symbol === item.symbol);
        return updated ? { ...updated, pinned: item.pinned } : item;
      })
    );
  }, []);

  // Fetch initial detail whenever selectedSymbol changes
  useEffect(() => {
    let cancelled = false;
    async function loadDetail() {
      try {
        if (tauriMode) {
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
          return;
        }

        const res = await fetch(getApiUrl(`/api/stock/${encodeURIComponent(selectedSymbol)}/detail`));
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          quote: Quote;
          orderBook: OrderBook;
          ticks: TradeTick[];
          capitalFlow: CapitalFlow;
        };
        if (cancelled) return;
        setQuotesMap((prev) => ({ ...prev, [data.quote.symbol]: data.quote }));
        setOrderBook(data.orderBook);
        setTicks(data.ticks);
        setCapitalFlow(data.capitalFlow);
      } catch {
        // ignore transient errors
      }
    }
    void loadDetail();

    if (!tauriMode && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'subscribe', symbol: selectedSymbol }));
    }

    return () => {
      cancelled = true;
    };
  }, [selectedSymbol, tauriMode]);

  // Tauri Event stream (native Rust backend) OR WebSocket stream (Web/Electron mode)
  useEffect(() => {
    if (tauriMode) {
      let disposed = false;
      const unsubs: Array<() => void> = [];

      async function bootTauri() {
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

          const u1 = await tauriListen<Quote[]>('market://quotes', (quotes) => {
            mergeIncomingQuotes(quotes || []);
          });
          const u2 = await tauriListen<Quote[]>('market://watchlist', (wl) => {
            setWatchlist(wl || []);
          });
          const u3 = await tauriListen<{
            symbol: string;
            orderBook: OrderBook;
            tick: TradeTick | null;
            capitalFlow: CapitalFlow;
          }>('market://detail', (d) => {
            if (d.symbol === selectedRef.current) {
              if (d.orderBook) setOrderBook(d.orderBook);
              if (d.capitalFlow) setCapitalFlow(d.capitalFlow);
              if (d.tick) {
                setTicks((prev) => [d.tick as TradeTick, ...prev].slice(0, 60));
              }
            }
          });
          const u4 = await tauriListen<ChinaMarketOverview>('market://cn-overview', (ov) => {
            setCnOverview(ov);
          });
          const u5 = await tauriListen<MarketStatus>('market://status', (st) => {
            setStatus(st);
          });

          if (disposed) {
            u1(); u2(); u3(); u4(); u5();
          } else {
            unsubs.push(u1, u2, u3, u4, u5);
          }
        } catch {
          setConnected(false);
        }
      }

      void bootTauri();

      return () => {
        disposed = true;
        for (const u of unsubs) u();
      };
    }

    // Fallback: WebSocket mode for Web browser / legacy Electron
    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      const ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(JSON.stringify({ type: 'subscribe', symbol: selectedRef.current }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string);
          if (msg.type === 'snapshot') {
            setIndices(msg.indices || []);
            setWatchlist(msg.watchlist || []);
            setStatus(msg.status || null);
            if (msg.cnOverview) setCnOverview(msg.cnOverview);
            const map: Record<string, Quote> = {};
            for (const q of [...(msg.indices || []), ...(msg.watchlist || [])]) {
              map[q.symbol] = q;
            }
            setQuotesMap((prev) => ({ ...prev, ...map }));
          } else if (msg.type === 'quotes') {
            mergeIncomingQuotes(msg.data || []);
          } else if (msg.type === 'watchlist') {
            setWatchlist(msg.data || []);
          } else if (msg.type === 'detail') {
            if (msg.symbol === selectedRef.current) {
              if (msg.orderBook) setOrderBook(msg.orderBook);
              if (msg.capitalFlow) setCapitalFlow(msg.capitalFlow);
              if (msg.tick) {
                setTicks((prev) => [msg.tick as TradeTick, ...prev].slice(0, 60));
              }
            }
          } else if (msg.type === 'cnOverview') {
            setCnOverview(msg.data);
          } else if (msg.type === 'status') {
            setStatus(msg.data);
          }
        } catch {
          // ignore parse error
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedByUser) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [tauriMode, mergeIncomingQuotes]);

  const addStock = useCallback(
    async (stock: SearchResult) => {
      if (tauriMode) {
        const wl = await tauriInvoke<Quote[]>('add_watchlist', { stock });
        setWatchlist(wl);
        const added = wl.find((q) => q.symbol === stock.symbol) || null;
        if (added) setQuotesMap((prev) => ({ ...prev, [added.symbol]: added }));
        return added;
      }
      const res = await fetch(getApiUrl('/api/watchlist'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stock),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { quote: Quote; watchlist: Quote[] };
      setWatchlist(data.watchlist);
      setQuotesMap((prev) => ({ ...prev, [data.quote.symbol]: data.quote }));
      return data.quote;
    },
    [tauriMode]
  );

  const removeStock = useCallback(
    async (symbol: string) => {
      if (tauriMode) {
        const wl = await tauriInvoke<Quote[]>('remove_watchlist', { symbol });
        setWatchlist(wl);
        return;
      }
      const res = await fetch(getApiUrl(`/api/watchlist/${encodeURIComponent(symbol)}`), {
        method: 'DELETE',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { watchlist: Quote[] };
      setWatchlist(data.watchlist);
    },
    [tauriMode]
  );

  const togglePin = useCallback(
    async (symbol: string) => {
      if (tauriMode) {
        const wl = await tauriInvoke<Quote[]>('toggle_pin', { symbol });
        setWatchlist(wl);
        return;
      }
      const res = await fetch(getApiUrl(`/api/watchlist/${encodeURIComponent(symbol)}/pin`), {
        method: 'POST',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { pinned: boolean; watchlist: Quote[] };
      setWatchlist(data.watchlist);
    },
    [tauriMode]
  );

  const searchStocks = useCallback(
    async (query: string): Promise<SearchResult[]> => {
      if (!query.trim()) return [];
      if (tauriMode) {
        return tauriInvoke<SearchResult[]>('search_stocks', { query });
      }
      const res = await fetch(getApiUrl(`/api/search?q=${encodeURIComponent(query)}`));
      if (!res.ok) return [];
      const data = (await res.json()) as { results: SearchResult[] };
      return data.results || [];
    },
    [tauriMode]
  );

  const fetchKlines = useCallback(
    async (symbol: string, interval: KlineInterval): Promise<{ bars: KlineBar[]; source: string }> => {
      if (tauriMode) {
        const res = await tauriInvoke<{ bars: KlineBar[]; source: string }>('get_klines', {
          symbol,
          interval,
        });
        return { bars: res.bars || [], source: res.source || 'simulated' };
      }
      const res = await fetch(
        getApiUrl(`/api/stock/${encodeURIComponent(symbol)}/klines?interval=${interval}`)
      );
      if (!res.ok) return { bars: [], source: 'simulated' };
      const data = (await res.json()) as { bars?: KlineBar[]; source?: string };
      return { bars: data.bars || [], source: data.source || 'simulated' };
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
    getApiUrl,
  };
}
