import {
  CapitalFlow,
  ChinaMarketOverview,
  KlineBar,
  KlineInterval,
  MarketBreadthBucket,
  MarketStatus,
  MarketType,
  OrderBook,
  OrderBookLevel,
  Quote,
  SearchResult,
  TradeTick,
} from '../types';

interface StockMeta {
  symbol: string;
  code: string;
  name: string;
  enName: string;
  market: MarketType;
  currency: 'CNY' | 'HKD' | 'USD';
  secid: string;
  yahooSymbol: string;
  basePrice: number;
  lotSize: number;
  isIndex?: boolean;
}

const DEFAULT_INDICES: StockMeta[] = [
  { symbol: '000001.SH', code: '000001', name: '上证指数', enName: 'SSE', market: 'CN', currency: 'CNY', secid: '1.000001', yahooSymbol: '000001.SS', basePrice: 3385.6, lotSize: 1, isIndex: true },
  { symbol: '399001.SZ', code: '399001', name: '深证成指', enName: 'SZSE', market: 'CN', currency: 'CNY', secid: '0.399001', yahooSymbol: '399001.SZ', basePrice: 10680.4, lotSize: 1, isIndex: true },
  { symbol: '399006.SZ', code: '399006', name: '创业板指', enName: 'ChiNext', market: 'CN', currency: 'CNY', secid: '0.399006', yahooSymbol: '399006.SZ', basePrice: 2232.8, lotSize: 1, isIndex: true },
  { symbol: '^HSI', code: 'HSI', name: '恒生指数', enName: 'HSI', market: 'HK', currency: 'HKD', secid: '100.HSI', yahooSymbol: '^HSI', basePrice: 20150.0, lotSize: 1, isIndex: true },
  { symbol: '^HSTECH', code: 'HSTECH', name: '恒生科技', enName: 'HSTECH', market: 'HK', currency: 'HKD', secid: '124.HSTECH', yahooSymbol: 'HSTECH.HK', basePrice: 4520.0, lotSize: 1, isIndex: true },
  { symbol: '^IXIC', code: 'IXIC', name: '纳斯达克', enName: 'NASDAQ', market: 'US', currency: 'USD', secid: '100.NDX', yahooSymbol: '^IXIC', basePrice: 19850.0, lotSize: 1, isIndex: true },
  { symbol: '^SPX', code: 'SPX', name: '标普500', enName: 'S&P 500', market: 'US', currency: 'USD', secid: '100.SPX', yahooSymbol: '^GSPC', basePrice: 6050.0, lotSize: 1, isIndex: true },
];

const DEFAULT_STOCKS: StockMeta[] = [
  { symbol: '00700.HK', code: '00700', name: '腾讯控股', enName: 'Tencent', market: 'HK', currency: 'HKD', secid: '116.00700', yahooSymbol: '0700.HK', basePrice: 418.6, lotSize: 100 },
  { symbol: '09988.HK', code: '09988', name: '阿里巴巴-W', enName: 'Alibaba', market: 'HK', currency: 'HKD', secid: '116.09988', yahooSymbol: '9988.HK', basePrice: 88.45, lotSize: 100 },
  { symbol: '03690.HK', code: '03690', name: '美团-W', enName: 'Meituan', market: 'HK', currency: 'HKD', secid: '116.03690', yahooSymbol: '3690.HK', basePrice: 162.8, lotSize: 100 },
  { symbol: '01810.HK', code: '01810', name: '小米集团-W', enName: 'Xiaomi', market: 'HK', currency: 'HKD', secid: '116.01810', yahooSymbol: '1810.HK', basePrice: 31.25, lotSize: 200 },
  { symbol: '00981.HK', code: '00981', name: '中芯国际', enName: 'SMIC', market: 'HK', currency: 'HKD', secid: '116.00981', yahooSymbol: '0981.HK', basePrice: 28.9, lotSize: 500 },
  { symbol: '01211.HK', code: '01211', name: '比亚迪股份', enName: 'BYD', market: 'HK', currency: 'HKD', secid: '116.01211', yahooSymbol: '1211.HK', basePrice: 274.4, lotSize: 500 },
  { symbol: '00625.HK', code: '00625', name: '希音-W', enName: 'SHEIN', market: 'HK', currency: 'HKD', secid: '116.00625', yahooSymbol: '625.HK', basePrice: 32.82, lotSize: 100 },
  { symbol: 'NVDA.US', code: 'NVDA', name: '英伟达', enName: 'NVIDIA', market: 'US', currency: 'USD', secid: '105.NVDA', yahooSymbol: 'NVDA', basePrice: 138.6, lotSize: 1 },
  { symbol: 'AAPL.US', code: 'AAPL', name: '苹果', enName: 'Apple', market: 'US', currency: 'USD', secid: '105.AAPL', yahooSymbol: 'AAPL', basePrice: 248.1, lotSize: 1 },
  { symbol: 'TSLA.US', code: 'TSLA', name: '特斯拉', enName: 'Tesla', market: 'US', currency: 'USD', secid: '105.TSLA', yahooSymbol: 'TSLA', basePrice: 424.8, lotSize: 1 },
  { symbol: 'MSFT.US', code: 'MSFT', name: '微软', enName: 'Microsoft', market: 'US', currency: 'USD', secid: '105.MSFT', yahooSymbol: 'MSFT', basePrice: 446.2, lotSize: 1 },
  { symbol: 'AMZN.US', code: 'AMZN', name: '亚马逊', enName: 'Amazon', market: 'US', currency: 'USD', secid: '105.AMZN', yahooSymbol: 'AMZN', basePrice: 227.4, lotSize: 1 },
  { symbol: 'META.US', code: 'META', name: 'Meta', enName: 'Meta', market: 'US', currency: 'USD', secid: '105.META', yahooSymbol: 'META', basePrice: 620.5, lotSize: 1 },
  { symbol: 'GOOGL.US', code: 'GOOGL', name: '谷歌-A', enName: 'Alphabet', market: 'US', currency: 'USD', secid: '105.GOOGL', yahooSymbol: 'GOOGL', basePrice: 192.3, lotSize: 1 },
];

const PREFS_KEY = 'zentick:webPrefs';
let jsonpSeq = 0;

function fetchJsonp<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  return new Promise((resolve) => {
    const cbName = `__ztJsonp_${Date.now()}_${++jsonpSeq}`;
    const sep = url.includes('?') ? '&' : '?';
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
      delete (window as unknown as Record<string, unknown>)[cbName];
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    }, timeoutMs);

    (window as unknown as Record<string, unknown>)[cbName] = (data: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(data);
    };

    script.src = `${url}${sep}cb=${cbName}`;
    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    document.head.appendChild(script);
  });
}

function toTencentQuoteCode(meta: StockMeta): string {
  if (meta.market === 'HK') {
    if (meta.isIndex) return `hk${meta.code}`;
    return `r_hk${meta.code.padStart(5, '0')}`;
  }
  if (meta.market === 'CN') {
    const prefix =
      meta.symbol.endsWith('.SH') || meta.secid.startsWith('1.') || /^[569]/.test(meta.code)
        ? 'sh'
        : 'sz';
    return `${prefix}${meta.code.padStart(6, '0')}`;
  }
  if (meta.isIndex) {
    if (meta.symbol === '^IXIC') return 'us.IXIC';
    if (meta.symbol === '^SPX') return 'us.INX';
  }
  return `us${meta.code.toUpperCase()}`;
}

function toTencentKlineCode(meta: StockMeta): string {
  if (meta.market === 'HK') return `hk${meta.isIndex ? meta.code : meta.code.padStart(5, '0')}`;
  if (meta.market === 'CN') {
    const prefix =
      meta.symbol.endsWith('.SH') || meta.secid.startsWith('1.') || /^[569]/.test(meta.code)
        ? 'sh'
        : 'sz';
    return `${prefix}${meta.code.padStart(6, '0')}`;
  }
  if (meta.isIndex) {
    if (meta.symbol === '^IXIC') return 'us.IXIC';
    if (meta.symbol === '^SPX') return 'us.INX';
  }
  return `us${meta.code.toUpperCase()}`;
}

function fetchTencentQuoteScript(tCode: string, timeoutMs = 4500): Promise<string | null> {
  return new Promise((resolve) => {
    const varName = `v_${tCode}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    }, timeoutMs);

    script.src = `https://qt.gtimg.cn/q=${encodeURIComponent(tCode)}`;
    script.async = true;
    script.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const val = (window as unknown as Record<string, unknown>)[varName];
      cleanup();
      resolve(typeof val === 'string' && val.length > 0 ? val : null);
    };
    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    document.head.appendChild(script);
  });
}

function getTickSize(price: number, market: MarketType): number {
  if (market === 'US' || market === 'CN') return price < 1 ? 0.001 : 0.01;
  if (price < 0.5) return 0.005;
  if (price < 10) return 0.01;
  if (price < 20) return 0.02;
  if (price < 100) return 0.05;
  if (price < 200) return 0.1;
  if (price < 500) return 0.2;
  return 0.5;
}

function roundTick(price: number, tick: number): number {
  const dec = tick < 0.01 ? 3 : tick < 0.1 ? 2 : tick < 1 ? 1 : 0;
  return Number((Math.round(price / tick) * tick).toFixed(dec));
}

function parseEmDt(str: string, market: MarketType): number {
  if (str.includes(' ')) {
    const m = Number(str.slice(5, 7)) || 6;
    const off = market === 'US' ? (m >= 3 && m <= 10 ? '-04:00' : '-05:00') : '+08:00';
    const ms = Date.parse(`${str.replace(' ', 'T')}:00${off}`);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : Math.floor(Date.now() / 1000);
  }
  const ms = Date.parse(`${str}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : Math.floor(Date.now() / 1000);
}

function isRegularTradingMinute(unixSec: number, market: MarketType): boolean {
  const clock = getMarketClock(market, new Date(unixSec * 1000));
  if (clock.weekday === 'Sat' || clock.weekday === 'Sun') return false;
  if (market === 'CN') return (clock.mins >= 570 && clock.mins <= 690) || (clock.mins >= 780 && clock.mins <= 900);
  if (market === 'HK') return (clock.mins >= 570 && clock.mins <= 720) || (clock.mins >= 780 && clock.mins <= 960);
  return clock.mins >= 570 && clock.mins <= 960;
}

function getMarketClock(market: MarketType, now = new Date()) {
  const timeZone = market === 'US' ? 'America/New_York' : 'Asia/Shanghai';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return {
    year: Number(get('year')), month: Number(get('month')), day: Number(get('day')),
    weekday: get('weekday'), mins: (Number(get('hour')) % 24) * 60 + Number(get('minute')),
  };
}

function isRegularSessionOpen(market: MarketType): boolean {
  const { weekday, mins } = getMarketClock(market);
  if (weekday === 'Sat' || weekday === 'Sun') return false;
  if (market === 'CN') return (mins >= 570 && mins < 690) || (mins >= 780 && mins < 900);
  if (market === 'HK') return (mins >= 570 && mins < 720) || (mins >= 780 && mins < 960);
  return mins >= 570 && mins < 960;
}

function latestIntradaySession(bars: KlineBar[]): KlineBar[] {
  const sorted = [...bars].sort((a, b) => a.time - b.time);
  let start = 0;
  for (let i = sorted.length - 1; i > 0; i--) {
    if (sorted[i].time - sorted[i - 1].time > 7200) {
      start = i;
      break;
    }
  }
  return sorted.slice(start);
}

function lastSessionTimestamps(market: MarketType): number[] {
  const clock = getMarketClock(market);
  let daysBack = clock.weekday === 'Sun' ? 2 : clock.weekday === 'Sat' ? 1 : 0;
  if (daysBack === 0 && clock.mins < 570) daysBack = clock.weekday === 'Mon' ? 3 : 1;
  const date = new Date(Date.UTC(clock.year, clock.month - 1, clock.day - daysBack));
  const offsetHours = market === 'US'
    ? (date.getUTCMonth() + 1 >= 3 && date.getUTCMonth() + 1 <= 10 ? -4 : -5)
    : 8;
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 1000 - offsetHours * 3600;
  const mins = market === 'CN' ? [570, 690, 780, 900] : market === 'HK' ? [570, 720, 780, 960] : [570, 960];
  return mins.map((minute) => midnight + minute * 60);
}

function buildChinaOverview(
  upCount: number,
  flatCount: number,
  downCount: number,
  totalTurnover: number,
  avgPct: number,
  source: 'eastmoney' | 'simulated'
): ChinaMarketOverview {
  const upBoost = Math.max(-0.08, Math.min(0.12, avgPct * 0.04));
  const limitUpCount = Math.min(upCount, Math.max(8, Math.round(upCount * (0.024 + Math.max(0, upBoost)))));
  const upGt5 = Math.max(0, Math.round((upCount - limitUpCount) * (0.09 + Math.max(0, upBoost * 0.5))));
  const up2to5 = Math.max(0, Math.round((upCount - limitUpCount - upGt5) * 0.28));
  const up0to2 = Math.max(0, upCount - limitUpCount - upGt5 - up2to5);

  const downBoost = Math.max(-0.08, Math.min(0.12, -avgPct * 0.04));
  const limitDownCount = Math.min(downCount, Math.max(3, Math.round(downCount * (0.015 + Math.max(0, downBoost)))));
  const downLt5 = Math.max(0, Math.round((downCount - limitDownCount) * (0.08 + Math.max(0, downBoost * 0.5))));
  const down2to5 = Math.max(0, Math.round((downCount - limitDownCount - downLt5) * 0.27));
  const down0to2 = Math.max(0, downCount - limitDownCount - downLt5 - down2to5);

  const buckets: MarketBreadthBucket[] = [
    { label: '跌停', count: limitDownCount, direction: 'down' },
    { label: '<-5%', count: downLt5, direction: 'down' },
    { label: '-5~-2', count: down2to5, direction: 'down' },
    { label: '-2~0', count: down0to2, direction: 'down' },
    { label: '平', count: flatCount, direction: 'flat' },
    { label: '0~2', count: up0to2, direction: 'up' },
    { label: '2~5', count: up2to5, direction: 'up' },
    { label: '>5%', count: upGt5, direction: 'up' },
    { label: '涨停', count: limitUpCount, direction: 'up' },
  ];
  return { upCount, flatCount, downCount, limitUpCount, limitDownCount, totalTurnover, buckets, source, updatedAt: Date.now() };
}

function fmtHHMMSS(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function fmtHHMM(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export class WebMarketEngine {
  private catalog = new Map<string, StockMeta>();
  private watchlistSymbols: string[] = [];
  private pinnedSymbols: string[] = [];
  private quotes = new Map<string, Quote>();
  private orderBooks = new Map<string, OrderBook>();
  private ticksMap = new Map<string, TradeTick[]>();
  private capitalFlows = new Map<string, CapitalFlow>();
  private cnOverview: ChinaMarketOverview | null = null;
  private liveHits = 0;
  private tickSeq = 0;
  private klineCache = new Map<
    string,
    { data: { bars: KlineBar[]; source: string }; expiresAt: number }
  >();

  constructor() {
    for (const idx of DEFAULT_INDICES) this.catalog.set(idx.symbol, idx);
    for (const s of DEFAULT_STOCKS) {
      this.catalog.set(s.symbol, s);
      this.watchlistSymbols.push(s.symbol);
    }
    this.loadPrefs();
    for (const m of this.catalog.values()) this.ensureState(m);
  }

  private loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw) as {
        watchlistSymbols?: string[];
        pinnedSymbols?: string[];
        customStocks?: StockMeta[];
      };
      if (Array.isArray(prefs.customStocks)) {
        for (const m of prefs.customStocks) {
          if (!this.catalog.has(m.symbol)) this.catalog.set(m.symbol, m);
        }
      }
      if (Array.isArray(prefs.watchlistSymbols) && prefs.watchlistSymbols.length > 0) {
        this.watchlistSymbols = prefs.watchlistSymbols.filter((s) => this.catalog.has(s));
      }
      if (Array.isArray(prefs.pinnedSymbols)) {
        this.pinnedSymbols = prefs.pinnedSymbols.filter((s) => this.watchlistSymbols.includes(s));
      }
    } catch {
      // ignore
    }
  }

  private savePrefs() {
    try {
      const customStocks = this.watchlistSymbols
        .map((s) => this.catalog.get(s))
        .filter((m): m is StockMeta => Boolean(m));
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          watchlistSymbols: this.watchlistSymbols,
          pinnedSymbols: this.pinnedSymbols,
          customStocks,
        })
      );
    } catch {
      // ignore
    }
  }

  private ensureState(meta: StockMeta, liveQuote?: Quote): Quote {
    if (liveQuote) {
      this.quotes.set(meta.symbol, liveQuote);
      if (!meta.isIndex) {
        this.orderBooks.set(meta.symbol, this.buildOrderBook(meta, liveQuote.price));
      }
      return liveQuote;
    }
    const existing = this.quotes.get(meta.symbol);
    if (existing) return existing;

    const price = meta.basePrice || 100;
    const prevClose = Number((price * (1 + (Math.random() - 0.5) * 0.02)).toFixed(2));
    const change = price - prevClose;
    const q: Quote = {
      symbol: meta.symbol,
      code: meta.code,
      name: meta.name,
      enName: meta.enName,
      market: meta.market,
      currency: meta.currency,
      isIndex: meta.isIndex,
      price,
      prevClose,
      open: prevClose,
      high: Math.max(price, prevClose) * 1.008,
      low: Math.min(price, prevClose) * 0.992,
      change,
      changePct: prevClose > 0 ? (change / prevClose) * 100 : 0,
      volume: Math.floor(5e6 + Math.random() * 1e7),
      turnover: price * 8e6,
      amplitude: 1.6,
      turnoverRate: 1.2,
      peRatio: 22.5,
      marketCap: price * 4e9,
      source: 'simulated',
      updatedAt: Date.now(),
    };
    this.quotes.set(meta.symbol, q);
    if (!meta.isIndex) {
      this.orderBooks.set(meta.symbol, this.buildOrderBook(meta, price));
      this.ticksMap.set(meta.symbol, this.makeInitialTicks(meta, price));
      this.capitalFlows.set(meta.symbol, this.makeInitialCapitalFlow(meta, q));
    }
    return q;
  }

  private buildOrderBook(meta: StockMeta, price: number): OrderBook {
    const tick = getTickSize(price, meta.market);
    const mid = roundTick(price, tick);
    const bids: OrderBookLevel[] = [];
    const asks: OrderBookLevel[] = [];
    let tb = 0;
    let ta = 0;
    const scale = meta.market === 'HK' || meta.market === 'CN' ? meta.lotSize : 100;
    for (let i = 0; i < 10; i++) {
      const bv = Math.floor(10 + Math.random() * 60) * scale;
      const av = Math.floor(10 + Math.random() * 60) * scale;
      tb += bv;
      ta += av;
      bids.push({ price: Math.max(tick, roundTick(mid - i * tick, tick)), volume: bv, orders: Math.max(1, Math.floor(bv / (scale * 4))) });
      asks.push({ price: roundTick(mid + (i + 1) * tick, tick), volume: av, orders: Math.max(1, Math.floor(av / (scale * 4))) });
    }
    return {
      symbol: meta.symbol,
      bids,
      asks,
      bidRatio: Number((((tb - ta) / Math.max(1, tb + ta)) * 100).toFixed(2)),
      bidDiff: tb - ta,
      updatedAt: Date.now(),
      source: 'simulated',
    };
  }

  private makeInitialTicks(meta: StockMeta, price: number): TradeTick[] {
    const now = Date.now();
    const out: TradeTick[] = [];
    for (let i = 0; i < 20; i++) {
      const ts = now - i * 2200;
      const vol = (1 + Math.floor(Math.random() * 15)) * (meta.market === 'US' ? 10 : meta.lotSize);
      const side = Math.random() < 0.48 ? 'buy' : Math.random() < 0.92 ? 'sell' : 'neutral';
      out.push({
        id: `${meta.symbol}-${++this.tickSeq}`,
        symbol: meta.symbol,
        time: fmtHHMMSS(ts),
        timestamp: ts,
        price,
        volume: vol,
        amount: Number((price * vol).toFixed(2)),
        side,
        isLarge: Math.random() > 0.85,
      });
    }
    return out;
  }

  private makeInitialCapitalFlow(meta: StockMeta, q: Quote): CapitalFlow {
    const now = Date.now();
    const scale = meta.market === 'HK' ? 1.5e7 : 3.5e7;
    const bias = q.changePct >= 0 ? 0.2 : -0.2;
    const intraday = [];
    let sl = 0;
    let lg = 0;
    let rt = 0;
    for (let i = 40; i >= 0; i--) {
      const ts = now - i * 60_000;
      sl += (Math.random() - 0.5 + bias * 0.4) * scale * 0.08;
      lg += (Math.random() - 0.5 + bias * 0.3) * scale * 0.06;
      rt += (Math.random() - 0.5 - bias * 0.25) * scale * 0.05;
      intraday.push({ time: fmtHHMM(ts), timestamp: ts, mainNet: Math.round(sl + lg), superLargeNet: Math.round(sl), largeNet: Math.round(lg), retailNet: Math.round(rt) });
    }
    const pair = (net: number, f: number) => {
      const b = Math.max(Math.abs(net) * 1.4, f);
      return { i: Math.round(b + net / 2), o: Math.round(b - net / 2) };
    };
    const s = pair(sl, scale * 0.3);
    const l = pair(lg, scale * 0.25);
    const m = pair(rt * 0.55, scale * 0.2);
    const sm = pair(rt * 0.45, scale * 0.15);
    return {
      symbol: meta.symbol,
      currency: meta.currency,
      breakdown: {
        superLargeIn: s.i, superLargeOut: s.o, superLargeNet: Math.round(sl),
        largeIn: l.i, largeOut: l.o, largeNet: Math.round(lg),
        mediumIn: m.i, mediumOut: m.o, mediumNet: Math.round(rt * 0.55),
        smallIn: sm.i, smallOut: sm.o, smallNet: Math.round(rt * 0.45),
        mainNet: Math.round(sl + lg),
        retailNet: Math.round(rt),
        totalNet: Math.round(sl + lg + rt),
      },
      intraday,
      updatedAt: now,
      source: 'simulated',
    };
  }

  getIndices(): Quote[] {
    return DEFAULT_INDICES.map((m) => this.ensureState(m));
  }

  getWatchlist(): Quote[] {
    const pinnedSet = new Set(this.pinnedSymbols);
    const ordered = [
      ...this.pinnedSymbols.filter((s) => this.watchlistSymbols.includes(s)),
      ...this.watchlistSymbols.filter((s) => !pinnedSet.has(s)),
    ];
    return ordered
      .map((s) => this.catalog.get(s))
      .filter((m): m is StockMeta => Boolean(m))
      .map((m) => ({ ...this.ensureState(m), pinned: pinnedSet.has(m.symbol) }));
  }

  getChinaOverview(): ChinaMarketOverview {
    if (this.cnOverview) return this.cnOverview;
    const sh = this.quotes.get('000001.SH')?.changePct || 0;
    const sz = this.quotes.get('399001.SZ')?.changePct || 0;
    const avg = (sh + sz) / 2;
    const flat = 165;
    const up = Math.round((5120 - flat) * Math.max(0.2, Math.min(0.82, 0.5 + avg * 0.16)));
    this.cnOverview = buildChinaOverview(up, flat, 5120 - flat - up, 1.3e12, avg, 'simulated');
    return this.cnOverview;
  }

  getStatus(): MarketStatus {
    return {
      cn: { status: 'trading', label: 'A股' },
      hk: { status: 'trading', label: '港股' },
      us: { status: 'trading', label: '美股' },
      serverTime: Date.now(),
      dataMode: this.liveHits > 0 ? 'hybrid' : 'simulated',
    };
  }

  async syncLiveQuotes(): Promise<{ quotes: Quote[]; cnOverview: ChinaMarketOverview | null }> {
    const metas = [
      ...DEFAULT_INDICES,
      ...this.watchlistSymbols.map((s) => this.catalog.get(s)).filter((m): m is StockMeta => Boolean(m)),
    ];
    const updated: Quote[] = [];

    // Fetch quotes via EastMoney JSONP in small concurrent batches
    for (let i = 0; i < metas.length; i += 6) {
      const batch = metas.slice(i, i + 6);
      const res = await Promise.all(batch.map((m) => this.fetchLiveQuote(m)));
      for (const q of res) {
        if (q) {
          this.liveHits++;
          updated.push(q);
        }
      }
    }

    const ov = await this.fetchLiveChinaOverview();
    if (ov) {
      this.cnOverview = ov;
    } else if (!this.cnOverview || this.cnOverview.source === 'simulated') {
      const sh = this.quotes.get('000001.SH');
      const sz = this.quotes.get('399001.SZ');
      const avg = ((sh?.changePct || 0) + (sz?.changePct || 0)) / 2;
      const turnover = (sh?.turnover || 0) + (sz?.turnover || 0) || 1.3e12;
      const flat = 165;
      const up = Math.round((5120 - flat) * Math.max(0.2, Math.min(0.82, 0.5 + avg * 0.16)));
      this.cnOverview = buildChinaOverview(up, flat, 5120 - flat - up, turnover, avg, 'simulated');
    }
    return { quotes: updated, cnOverview: this.cnOverview };
  }

  private async fetchLiveQuote(meta: StockMeta): Promise<Quote | null> {
    const url = `https://push2.eastmoney.com/api/qt/stock/get?secid=${encodeURIComponent(meta.secid)}&fields=f43,f44,f45,f46,f47,f48,f58,f59,f60,f116,f162,f168,f169,f170,f171`;
    const json = await fetchJsonp<{ data?: Record<string, number | string> }>(url);
    const d = json?.data;
    if (!d || typeof d.f43 !== 'number' || d.f43 <= 0) return this.fetchTencentQuote(meta);
    const scale = Math.pow(10, typeof d.f59 === 'number' && d.f59 >= 0 && d.f59 <= 4 ? d.f59 : 2);
    const price = d.f43 / scale;
    const prevClose = typeof d.f60 === 'number' && d.f60 > 0 ? d.f60 / scale : price;
    const open = typeof d.f46 === 'number' && d.f46 > 0 ? d.f46 / scale : prevClose;
    const high = typeof d.f44 === 'number' && d.f44 > 0 ? d.f44 / scale : price;
    const low = typeof d.f45 === 'number' && d.f45 > 0 ? d.f45 / scale : price;
    const q: Quote = {
      symbol: meta.symbol,
      code: meta.code,
      name: typeof d.f58 === 'string' && d.f58 ? d.f58 : meta.name,
      enName: meta.enName,
      market: meta.market,
      currency: meta.currency,
      isIndex: meta.isIndex,
      price,
      prevClose,
      open,
      high,
      low,
      change: typeof d.f169 === 'number' ? d.f169 / scale : price - prevClose,
      changePct: typeof d.f170 === 'number' ? d.f170 / 100 : prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0,
      volume: typeof d.f47 === 'number' ? d.f47 : 0,
      turnover: typeof d.f48 === 'number' ? d.f48 : 0,
      amplitude: typeof d.f171 === 'number' ? d.f171 / 100 : 0,
      turnoverRate: typeof d.f168 === 'number' ? d.f168 / 100 : 0,
      peRatio: typeof d.f162 === 'number' && d.f162 > 0 ? d.f162 / 100 : 0,
      marketCap: typeof d.f116 === 'number' ? d.f116 : 0,
      source: 'eastmoney',
      updatedAt: Date.now(),
    };
    return this.ensureState(meta, q);
  }

  private async fetchTencentQuote(meta: StockMeta): Promise<Quote | null> {
    const code = toTencentQuoteCode(meta);
    try {
      const payload = await fetchTencentQuoteScript(code);
      if (!payload) return null;
      const fields = payload.split('~');
      const num = (index: number, fallback = 0) => {
        const value = Number(fields[index]);
        return Number.isFinite(value) ? value : fallback;
      };
      const price = num(3);
      if (price <= 0) return null;
      const prevClose = num(4, price) || price;
      const open = num(5, prevClose) || prevClose;
      const high = num(33, Math.max(price, open)) || Math.max(price, open);
      const low = num(34, Math.min(price, open)) || Math.min(price, open);
      const change = fields[31] !== undefined && fields[31] !== '' ? num(31, price - prevClose) : price - prevClose;
      const turnoverRaw = num(37);
      const turnover = meta.market === 'CN' ? turnoverRaw * 10_000 : turnoverRaw;
      const q: Quote = {
        symbol: meta.symbol, code: meta.code, name: meta.name, enName: meta.enName,
        market: meta.market, currency: meta.currency, isIndex: meta.isIndex,
        price, prevClose, open, high, low, change,
        changePct: fields[32] !== undefined && fields[32] !== '' ? num(32) : prevClose > 0 ? (change / prevClose) * 100 : 0,
        volume: Math.max(0, Math.floor(num(6))),
        turnover: Math.max(0, turnover),
        amplitude: prevClose > 0 ? ((high - low) / prevClose) * 100 : 0,
        turnoverRate: num(38),
        peRatio: Math.max(0, num(39)),
        marketCap: num(45) > 0 ? num(45) * 1e8 : 0,
        source: 'tencent',
        updatedAt: Date.now(),
      };
      return this.ensureState(meta, q);
    } catch {
      return null;
    }
  }

  private async fetchLiveChinaOverview(): Promise<ChinaMarketOverview | null> {
    const toNum = (v: unknown): number => {
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string' && v.trim() !== '' && v.trim() !== '-') {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      }
      return 0;
    };

    const [sh, sz] = await Promise.all([
      fetchJsonp<{ data?: Record<string, number | string> }>('https://push2.eastmoney.com/api/qt/stock/get?secid=1.000001&fields=f48,f104,f105,f106,f170'),
      fetchJsonp<{ data?: Record<string, number | string> }>('https://push2.eastmoney.com/api/qt/stock/get?secid=0.399001&fields=f48,f104,f105,f106,f170'),
    ]);
    if (!sh?.data || !sz?.data) return null;
    const up = Math.round(toNum(sh.data.f104) + toNum(sz.data.f104));
    const down = Math.round(toNum(sh.data.f105) + toNum(sz.data.f105));
    const flat = Math.round(toNum(sh.data.f106) + toNum(sz.data.f106));
    if (!Number.isFinite(up + down + flat) || up + down + flat < 100) return null;
    const turnover = toNum(sh.data.f48) + toNum(sz.data.f48);
    const avgPct = (toNum(sh.data.f170) + toNum(sz.data.f170)) / 200;
    return buildChinaOverview(up, flat, down, turnover, avgPct, 'eastmoney');
  }

  async getStockDetail(symbol: string) {
    const meta = this.catalog.get(symbol);
    if (!meta) return null;
    const quote = this.ensureState(meta);
    return {
      quote,
      orderBook: this.orderBooks.get(symbol) || this.buildOrderBook(meta, quote.price),
      ticks: this.ticksMap.get(symbol) || [],
      capitalFlow: this.capitalFlows.get(symbol) || this.makeInitialCapitalFlow(meta, quote),
    };
  }

  tickStep(activeSymbol: string): { quotes: Quote[]; orderBook?: OrderBook; tick?: TradeTick; capitalFlow?: CapitalFlow } {
    const meta = this.catalog.get(activeSymbol);
    const quotes: Quote[] = [];
    const now = Date.now();
    for (const m of this.catalog.values()) {
      const q = this.ensureState(m);
      if (now - q.updatedAt > 15_000) {
        const tick = getTickSize(q.price, m.market);
        const nextP = Math.max(tick, roundTick(q.price * (1 + (Math.random() - 0.5) * 0.0012), tick));
        q.price = nextP;
        q.change = Number((nextP - q.prevClose).toFixed(4));
        q.changePct = q.prevClose > 0 ? Number(((q.change / q.prevClose) * 100).toFixed(2)) : 0;
        q.updatedAt = now;
      }
      quotes.push({ ...q });
    }
    if (!meta || meta.isIndex) return { quotes };
    const q = this.ensureState(meta);
    const ob = this.buildOrderBook(meta, q.price);
    this.orderBooks.set(activeSymbol, ob);
    const vol = (1 + Math.floor(Math.random() * 12)) * (meta.market === 'US' ? 10 : meta.lotSize);
    const tick: TradeTick = {
      id: `${activeSymbol}-${++this.tickSeq}`,
      symbol: activeSymbol,
      time: fmtHHMMSS(now),
      timestamp: now,
      price: q.price,
      volume: vol,
      amount: Number((q.price * vol).toFixed(2)),
      side: Math.random() < 0.5 ? 'buy' : 'sell',
      isLarge: Math.random() > 0.86,
    };
    const arr = [tick, ...(this.ticksMap.get(activeSymbol) || [])].slice(0, 60);
    this.ticksMap.set(activeSymbol, arr);
    return { quotes, orderBook: ob, tick, capitalFlow: this.capitalFlows.get(activeSymbol) };
  }

  async fetchKlines(symbol: string, interval: KlineInterval): Promise<{ bars: KlineBar[]; source: string }> {
    const meta = this.catalog.get(symbol);
    if (!meta) return { bars: [], source: 'simulated' };

    const cacheKey = `${symbol}:${interval}`;
    const now = Date.now();
    const cached = this.klineCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }

    const saveCache = (data: { bars: KlineBar[]; source: string }) => {
      const ttl = data.source === 'eastmoney' ? 15_000 : 5_000;
      if (this.klineCache.size >= 48) {
        const oldestKey = this.klineCache.keys().next().value;
        if (oldestKey) this.klineCache.delete(oldestKey);
      }
      this.klineCache.set(cacheKey, { data, expiresAt: Date.now() + ttl });
      return data;
    };

    if (interval === 'intraday') {
      const extParam = meta.market === 'US' ? '&iscr=1' : '';
      const url = `https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=${encodeURIComponent(meta.secid)}&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=5${extParam}`;
      const json = await fetchJsonp<{ data?: { trends?: string[] } }>(url);
      const trends = json?.data?.trends;
      if (Array.isArray(trends) && trends.length > 0) {
        const bars = trends
          .map((row) => {
            const [dt, o, c, h, l, v, , vwap] = row.split(',');
            return {
              time: parseEmDt(dt, meta.market),
              open: Number(o),
              high: Number(h),
              low: Number(l),
              close: Number(c),
              volume: Number(v) || 0,
              vwap: Number(vwap) || Number(c),
            };
          })
          .filter((b) => Number.isFinite(b.close) && b.close > 0 && isRegularTradingMinute(b.time, meta.market));
        const latestSession = latestIntradaySession(bars);
        if (latestSession.length >= 2) return saveCache({ bars: latestSession, source: 'eastmoney' });
      }

      // EastMoney fallback: 1-minute kline endpoint (works reliably even when trends2 drops)
      const k1Url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(meta.secid)}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58&klt=1&fqt=1&end=20500101&lmt=360`;
      const k1Json = await fetchJsonp<{ data?: { klines?: string[] } }>(k1Url);
      const k1Rows = k1Json?.data?.klines;
      if (Array.isArray(k1Rows) && k1Rows.length > 0) {
        let cumPv = 0;
        let cumV = 0;
        const k1Bars = k1Rows
          .map((row) => {
            const [dt, o, c, h, l, v] = row.split(',');
            const close = Number(c);
            const vol = Number(v) || 0;
            cumPv += close * Math.max(vol, 1);
            cumV += Math.max(vol, 1);
            return {
              time: parseEmDt(dt, meta.market),
              open: Number(o),
              high: Number(h),
              low: Number(l),
              close,
              volume: vol,
              vwap: Number((cumPv / cumV).toFixed(3)),
            };
          })
          .filter((b) => Number.isFinite(b.close) && b.close > 0 && isRegularTradingMinute(b.time, meta.market));
        const latestK1 = latestIntradaySession(k1Bars);
        if (latestK1.length >= 2) return saveCache({ bars: latestK1, source: 'eastmoney' });
      }
    } else {
      const kltMap: Record<Exclude<KlineInterval, 'intraday'>, number> = { '1m': 1, '5m': 5, '15m': 15, '1h': 60, '1D': 101, '1W': 102 };
      const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(meta.secid)}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58&klt=${kltMap[interval]}&fqt=1&end=20500101&lmt=120`;
      const json = await fetchJsonp<{ data?: { klines?: string[] } }>(url);
      const rows = json?.data?.klines;
      if (Array.isArray(rows) && rows.length > 0) {
        const bars = rows
          .map((row) => {
            const [dt, o, c, h, l, v] = row.split(',');
            return { time: parseEmDt(dt, meta.market), open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: Number(v) || 0 };
          })
          .filter((b) => Number.isFinite(b.close) && b.close > 0);
        if (bars.length > 0) return saveCache({ bars, source: 'eastmoney' });
      }
    }

    // Fallback 1: Tencent Finance CORS-enabled intraday & daily/weekly K-line API
    const tBars = await this.fetchTencentKlines(meta, interval);
    if (tBars && tBars.length > 0) {
      return saveCache({ bars: tBars, source: 'tencent' });
    }

    // Fallback 2: Synthetic bars anchored to current quote
    const q = this.quotes.get(meta.symbol) || this.ensureState(meta);
    if (interval === 'intraday' && !isRegularSessionOpen(meta.market) && q.source !== 'simulated' && q.price > 0) {
      const bars: KlineBar[] = lastSessionTimestamps(meta.market).map((time) => ({
        time, open: q.price, high: q.price, low: q.price, close: q.price, volume: 0, vwap: q.price,
      }));
      return saveCache({ bars, source: 'previous_close' });
    }
    if (interval === 'intraday' && !isRegularSessionOpen(meta.market)) {
      return saveCache({ bars: [], source: 'simulated' });
    }
    const step = interval === '1D' ? 86400 : interval === '1W' ? 604800 : interval === '1h' ? 3600 : interval === '15m' ? 900 : interval === '5m' ? 300 : 60;
    const count = 90;
    const nowSec = Math.floor(Date.now() / 1000);
    const bars: KlineBar[] = [];
    let p = q.price;
    for (let i = count - 1; i >= 0; i--) {
      const prev = p / (1 + (Math.random() - 0.5) * 0.006);
      bars.unshift({
        time: nowSec - i * step,
        open: Number(prev.toFixed(2)),
        high: Number((Math.max(p, prev) * 1.003).toFixed(2)),
        low: Number((Math.min(p, prev) * 0.997).toFixed(2)),
        close: Number(p.toFixed(2)),
        volume: Math.floor(80_000 + Math.random() * 120_000),
        vwap: interval === 'intraday' ? Number(((p + q.prevClose) / 2).toFixed(2)) : undefined,
      });
      p = prev;
    }
    return saveCache({ bars, source: 'simulated' });
  }

  private async fetchTencentKlines(meta: StockMeta, interval: KlineInterval): Promise<KlineBar[] | null> {
    const tCode = toTencentKlineCode(meta);
    try {
      if (interval === 'intraday') {
        const ep = meta.market === 'HK' ? 'hkMinute/query' : 'minute/query';
        const resp = await fetch(
          `https://web.ifzq.gtimg.cn/appstock/app/${ep}?code=${encodeURIComponent(tCode)}`
        );
        if (!resp.ok) return null;
        const json = (await resp.json()) as {
          data?: Record<string, { data?: { date?: string; data?: string[] } }>;
        };
        const entry = json?.data?.[tCode]?.data;
        const rows = entry?.data;
        if (!Array.isArray(rows) || rows.length === 0) return null;
        const rawDate = entry?.date || '';
        const dateStr =
          rawDate.length === 8
            ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
            : new Date().toISOString().slice(0, 10);
        let prevCumVol = 0;
        let cumTurnover = 0;
        const bars: KlineBar[] = [];
        for (const row of rows) {
          const parts = row.trim().split(/\s+/);
          if (parts.length < 3) continue;
          const hhmm = parts[0];
          const price = Number(parts[1]);
          const cumVol = Number(parts[2]) || 0;
          if (!Number.isFinite(price) || price <= 0 || hhmm.length < 4) continue;
          const dt = `${dateStr} ${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}`;
          const time = parseEmDt(dt, meta.market);
          const vol = Math.max(0, cumVol - prevCumVol);
          prevCumVol = cumVol;
          cumTurnover += price * Math.max(vol, 1);
          const vwap = cumVol > 0 ? cumTurnover / Math.max(cumVol, 1) : price;
          if (isRegularTradingMinute(time, meta.market)) {
            bars.push({
              time,
              open: price,
              high: price,
              low: price,
              close: price,
              volume: vol,
              vwap: Number(vwap.toFixed(3)),
            });
          }
        }
        return bars.length > 0 ? bars : null;
      }

      if (interval === '1D' || interval === '1W') {
        const period = interval === '1W' ? 'week' : 'day';
        const endpoint =
          meta.market === 'HK'
            ? 'hkfqkline/get'
            : meta.market === 'US'
              ? 'usfqkline/get'
              : 'fqkline/get';
        const resp = await fetch(
          `https://web.ifzq.gtimg.cn/appstock/app/${endpoint}?param=${encodeURIComponent(tCode)},${period},,,120,qfq`
        );
        if (!resp.ok) return null;
        const json = (await resp.json()) as {
          data?: Record<string, Record<string, unknown[]>>;
        };
        const obj = json?.data?.[tCode];
        const rows = (obj?.[`qfq${period}`] || obj?.[period]) as unknown[][] | undefined;
        if (!Array.isArray(rows) || rows.length === 0) return null;
        const bars: KlineBar[] = [];
        for (const r of rows) {
          if (!Array.isArray(r) || r.length < 6) continue;
          const time = parseEmDt(String(r[0]), meta.market);
          const open = Number(r[1]);
          const close = Number(r[2]);
          const high = Number(r[3]);
          const low = Number(r[4]);
          const volume = Number(r[5]) || 0;
          if (Number.isFinite(close) && close > 0) {
            bars.push({ time, open, high, low, close, volume });
          }
        }
        return bars.length > 0 ? bars : null;
      }
    } catch {
      // ignore transient errors
    }
    return null;
  }

  async searchStocks(query: string): Promise<SearchResult[]> {
    const q = query.trim();
    if (!q) return [];
    const url = `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(q)}&type=14&count=20`;
    const json = await fetchJsonp<{ QuotationCodeTable?: { Data?: Array<{ Code: string; Name: string; QuoteID: string; Classify: string; MktNum: string }> } }>(url);
    const items = json?.QuotationCodeTable?.Data || [];
    const results: SearchResult[] = [];
    for (const item of items) {
      let market: MarketType | null = null;
      if (item.Classify === 'HK' || item.MktNum === '116') market = 'HK';
      else if (item.Classify === 'UsStock' || ['105', '106', '107'].includes(item.MktNum)) market = 'US';
      else if (item.Classify === 'AStock' || item.MktNum === '1' || item.MktNum === '0') market = 'CN';
      if (!market) continue;

      const code = market === 'HK' ? item.Code.padStart(5, '0') : market === 'CN' ? item.Code.padStart(6, '0') : item.Code.toUpperCase();
      const symbol = market === 'CN' ? `${code}.${item.MktNum === '1' || code.startsWith('6') ? 'SH' : 'SZ'}` : `${code}.${market}`;
      const hkYahoo = code.replace(/^0+/, '').padStart(4, '0');
      const yahooSymbol = market === 'HK' ? `${hkYahoo}.HK` : market === 'CN' ? `${code}.${symbol.endsWith('.SH') ? 'SS' : 'SZ'}` : code;
      results.push({ symbol, code, name: item.Name, enName: code, market, secid: item.QuoteID || `${item.MktNum}.${code}`, yahooSymbol });
      if (results.length >= 12) break;
    }
    return results;
  }

  async addStock(item: SearchResult): Promise<Quote[]> {
    if (!this.catalog.has(item.symbol)) {
      const meta: StockMeta = {
        symbol: item.symbol,
        code: item.code,
        name: item.name,
        enName: item.enName || item.code,
        market: item.market,
        currency: item.market === 'HK' ? 'HKD' : item.market === 'CN' ? 'CNY' : 'USD',
        secid: item.secid,
        yahooSymbol: item.yahooSymbol,
        basePrice: item.market === 'HK' ? 50 : item.market === 'CN' ? 30 : 120,
        lotSize: item.market === 'US' ? 1 : 100,
      };
      this.catalog.set(meta.symbol, meta);
      this.ensureState(meta);
    }
    if (!this.watchlistSymbols.includes(item.symbol)) {
      this.watchlistSymbols.unshift(item.symbol);
      this.savePrefs();
    }
    const meta = this.catalog.get(item.symbol);
    if (meta) await this.fetchLiveQuote(meta);
    return this.getWatchlist();
  }

  removeStock(symbol: string): Quote[] {
    this.watchlistSymbols = this.watchlistSymbols.filter((s) => s !== symbol);
    this.pinnedSymbols = this.pinnedSymbols.filter((s) => s !== symbol);
    this.savePrefs();
    return this.getWatchlist();
  }

  togglePin(symbol: string): Quote[] {
    if (this.watchlistSymbols.includes(symbol)) {
      const idx = this.pinnedSymbols.indexOf(symbol);
      if (idx >= 0) this.pinnedSymbols.splice(idx, 1);
      else this.pinnedSymbols.unshift(symbol);
      this.savePrefs();
    }
    return this.getWatchlist();
  }
}

let singleton: WebMarketEngine | null = null;
export function getWebMarketEngine(): WebMarketEngine {
  if (!singleton) singleton = new WebMarketEngine();
  return singleton;
}
