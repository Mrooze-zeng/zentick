export type MarketType = 'CN' | 'HK' | 'US';

export type QuoteSource = 'eastmoney' | 'yahoo' | 'simulated';

export type KlineInterval = 'intraday' | '1m' | '5m' | '15m' | '1h' | '1D' | '1W';

export interface StockMeta {
  symbol: string;       // e.g. '00700.HK', 'AAPL.US'
  code: string;         // e.g. '00700', 'AAPL'
  name: string;         // e.g. '腾讯控股', '苹果'
  enName: string;       // e.g. 'Tencent', 'Apple'
  market: MarketType;
  currency: 'CNY' | 'HKD' | 'USD';
  secid: string;        // EastMoney secid e.g. '116.00700', '105.AAPL'
  yahooSymbol: string;  // Yahoo Finance symbol e.g. '0700.HK', 'AAPL'
  basePrice: number;    // Reference price for simulator fallback
  lotSize: number;      // Standard lot size (HK: 100/200/500, US: 1)
  isIndex?: boolean;
}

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
  time: number;     // Unix timestamp in seconds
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
  bids: OrderBookLevel[]; // Highest bid first (买一 -> 买五/买十)
  asks: OrderBookLevel[]; // Lowest ask first (卖一 -> 卖五/卖十)
  bidRatio: number;       // 委比 (-100 to +100)
  bidDiff: number;        // 委差 (total bid vol - total ask vol)
  updatedAt: number;
  source: 'live' | 'simulated';
}

export interface TradeTick {
  id: string;
  symbol: string;
  time: string;       // HH:mm:ss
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
  cn: {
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
