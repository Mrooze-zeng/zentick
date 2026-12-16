export type MarketType = 'CN' | 'HK' | 'US';
export type QuoteSource = 'eastmoney' | 'yahoo' | 'simulated';
export type KlineInterval = 'intraday' | '1m' | '5m' | '15m' | '1h' | '1D' | '1W';
export type ColorScheme = 'cn' | 'us'; // cn = Red Up / Green Down, us = Green Up / Red Down

export interface Quote {
  symbol: string;
  code: string;
  name: string;
  enName: string;
  market: MarketType;
  currency: 'CNY' | 'HKD' | 'USD';
  isIndex?: boolean;
  pinned?: boolean;
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePct: number;
  volume: number;
  turnover: number;
  amplitude: number;
  turnoverRate: number;
  peRatio: number;
  marketCap: number;
  source: QuoteSource;
  updatedAt: number;
}

export interface KlineBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  vwap?: number;
}

export interface OrderBookLevel {
  price: number;
  volume: number;
  orders: number;
}

export interface OrderBook {
  symbol: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  bidRatio: number;
  bidDiff: number;
  updatedAt: number;
  source: 'live' | 'simulated';
}

export interface TradeTick {
  id: string;
  symbol: string;
  time: string;
  timestamp: number;
  price: number;
  volume: number;
  amount: number;
  side: 'buy' | 'sell' | 'neutral';
  isLarge: boolean;
}

export interface CapitalFlowBreakdown {
  superLargeIn: number;
  superLargeOut: number;
  superLargeNet: number;
  largeIn: number;
  largeOut: number;
  largeNet: number;
  mediumIn: number;
  mediumOut: number;
  mediumNet: number;
  smallIn: number;
  smallOut: number;
  smallNet: number;
  mainNet: number;
  retailNet: number;
  totalNet: number;
}

export interface CapitalFlowPoint {
  time: string;
  timestamp: number;
  mainNet: number;
  superLargeNet: number;
  largeNet: number;
  retailNet: number;
}

export interface CapitalFlow {
  symbol: string;
  currency: 'CNY' | 'HKD' | 'USD';
  breakdown: CapitalFlowBreakdown;
  intraday: CapitalFlowPoint[];
  updatedAt: number;
  source: 'eastmoney' | 'simulated';
}

export interface SearchResult {
  symbol: string;
  code: string;
  name: string;
  enName: string;
  market: MarketType;
  secid: string;
  yahooSymbol: string;
}

export interface MarketBreadthBucket {
  label: string;
  count: number;
  direction: 'up' | 'flat' | 'down';
}

export interface ChinaMarketOverview {
  upCount: number;
  flatCount: number;
  downCount: number;
  limitUpCount: number;
  limitDownCount: number;
  totalTurnover: number;
  buckets: MarketBreadthBucket[];
  source: 'eastmoney' | 'simulated';
  updatedAt: number;
}

export interface MarketStatus {
  cn?: {
    status: 'trading' | 'noon_break' | 'pre_market' | 'closed';
    label: string;
  };
  hk: {
    status: 'trading' | 'noon_break' | 'pre_market' | 'closed';
    label: string;
  };
  us: {
    status: 'trading' | 'pre_market' | 'after_hours' | 'closed';
    label: string;
  };
  serverTime: number;
  dataMode: 'live' | 'hybrid' | 'simulated';
}

declare global {
  interface Window {
    electronAPI?: {
      isElectron: boolean;
      toggleAlwaysOnTop: () => Promise<boolean>;
      getAlwaysOnTop: () => Promise<boolean>;
      openWidgetMode: () => Promise<boolean>;
      openFullMode: () => Promise<boolean>;
      hideToTray: () => Promise<boolean>;
      setWidgetExpanded: (expanded: boolean) => Promise<boolean>;
      setWidgetLocked: (locked: boolean) => Promise<boolean>;
      onWidgetExpandedChanged: (
        cb: (state: {
          expanded: boolean;
          phase: 'expanded' | 'collapsing' | 'collapsed';
          origin: string;
        }) => void
      ) => () => void;
    };
  }
}
