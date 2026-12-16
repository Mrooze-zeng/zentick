import {
  CapitalFlow,
  KlineBar,
  KlineInterval,
  OrderBook,
  Quote,
  SearchResult,
  StockMeta,
} from '../types.js';

/**
 * Standard Market Data Provider interface.
 * Implement this interface to plug in broker OpenAPIs (Futu OpenD, Longbridge OpenAPI)
 * or paid feeds (Polygon.io, Finnhub, Twelve Data).
 */
export interface IMarketProvider {
  readonly name: string;
  fetchQuote(meta: StockMeta): Promise<Quote | null>;
  fetchKlines(meta: StockMeta, interval: KlineInterval): Promise<KlineBar[] | null>;
  fetchCapitalFlow?(meta: StockMeta): Promise<CapitalFlow | null>;
  fetchOrderBook?(meta: StockMeta): Promise<OrderBook | null>;
  searchStocks?(query: string): Promise<SearchResult[]>;
}
