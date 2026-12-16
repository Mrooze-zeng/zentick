import { IMarketProvider } from './MarketProvider.js';
import { isValidTradingMinute } from '../utils/tradingSession.js';
import {
  CapitalFlow,
  CapitalFlowBreakdown,
  CapitalFlowPoint,
  ChinaMarketOverview,
  KlineBar,
  KlineInterval,
  MarketBreadthBucket,
  MarketType,
  Quote,
  SearchResult,
  StockMeta,
} from '../types.js';

const REQUEST_TIMEOUT_MS = 4500;

async function fetchJson<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Referer: 'https://quote.eastmoney.com/',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseDateTimeToUnix(str: string): number {
  // Formats: "2026-12-16 09:30" or "2026-12-16"
  const normalized = str.includes(' ') ? str.replace(' ', 'T') + ':00+08:00' : str + 'T00:00:00Z';
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : Math.floor(Date.now() / 1000);
}

export class EastMoneyProvider implements IMarketProvider {
  readonly name = 'eastmoney';

  async fetchQuote(meta: StockMeta): Promise<Quote | null> {
    const url =
      `https://push2.eastmoney.com/api/qt/stock/get?secid=${encodeURIComponent(meta.secid)}` +
      `&fields=f43,f44,f45,f46,f47,f48,f57,f58,f59,f60,f116,f162,f168,f169,f170,f171`;

    const json = await fetchJson<{ data?: Record<string, number | string> }>(url);
    const d = json?.data;
    if (!d || typeof d.f43 !== 'number' || d.f43 <= 0) return null;

    const decimals = typeof d.f59 === 'number' && d.f59 >= 0 && d.f59 <= 4 ? d.f59 : 2;
    const scale = Math.pow(10, decimals);

    const price = d.f43 / scale;
    const prevClose = typeof d.f60 === 'number' && d.f60 > 0 ? d.f60 / scale : price;
    const open = typeof d.f46 === 'number' && d.f46 > 0 ? d.f46 / scale : prevClose;
    const high = typeof d.f44 === 'number' && d.f44 > 0 ? d.f44 / scale : price;
    const low = typeof d.f45 === 'number' && d.f45 > 0 ? d.f45 / scale : price;
    const change = typeof d.f169 === 'number' ? d.f169 / scale : price - prevClose;
    const changePct =
      typeof d.f170 === 'number' ? d.f170 / 100 : prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;
    const amplitude =
      typeof d.f171 === 'number' ? d.f171 / 100 : prevClose > 0 ? ((high - low) / prevClose) * 100 : 0;

    return {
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
      change,
      changePct,
      volume: typeof d.f47 === 'number' ? d.f47 : 0,
      turnover: typeof d.f48 === 'number' ? d.f48 : 0,
      amplitude,
      turnoverRate: typeof d.f168 === 'number' ? d.f168 / 100 : 0,
      peRatio: typeof d.f162 === 'number' && d.f162 > 0 ? d.f162 / 100 : 0,
      marketCap: typeof d.f116 === 'number' ? d.f116 : 0,
      source: 'eastmoney',
      updatedAt: Date.now(),
    };
  }

  async fetchKlines(meta: StockMeta, interval: KlineInterval): Promise<KlineBar[] | null> {
    if (interval === 'intraday') {
      const url =
        `https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=${encodeURIComponent(meta.secid)}` +
        `&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13` +
        `&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1`;

      const json = await fetchJson<{ data?: { trends?: string[] } }>(url);
      const trends = json?.data?.trends;
      if (!Array.isArray(trends) || trends.length === 0) return null;

      return trends
        .map((row) => {
          const [dt, open, close, high, low, volume, , vwap] = row.split(',');
          return {
            time: parseDateTimeToUnix(dt),
            open: Number(open),
            high: Number(high),
            low: Number(low),
            close: Number(close),
            volume: Number(volume) || 0,
            vwap: Number(vwap) || Number(close),
          };
        })
        .filter(
          (b) =>
            Number.isFinite(b.close) &&
            b.close > 0 &&
            isValidTradingMinute(b.time, meta.market)
        );
    }

    const kltMap: Record<Exclude<KlineInterval, 'intraday'>, number> = {
      '1m': 1,
      '5m': 5,
      '15m': 15,
      '1h': 60,
      '1D': 101,
      '1W': 102,
    };
    const klt = kltMap[interval];
    const url =
      `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(meta.secid)}` +
      `&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58` +
      `&klt=${klt}&fqt=1&end=20500101&lmt=140`;

    const json = await fetchJson<{ data?: { klines?: string[] } }>(url);
    const klines = json?.data?.klines;
    if (!Array.isArray(klines) || klines.length === 0) return null;

    return klines
      .map((row) => {
        const [dt, open, close, high, low, volume] = row.split(',');
        return {
          time: parseDateTimeToUnix(dt),
          open: Number(open),
          high: Number(high),
          low: Number(low),
          close: Number(close),
          volume: Number(volume) || 0,
        };
      })
      .filter((b) => Number.isFinite(b.close) && b.close > 0);
  }

  async fetchCapitalFlow(meta: StockMeta): Promise<CapitalFlow | null> {
    const url =
      `https://push2.eastmoney.com/api/qt/stock/fflow/kline/get?secid=${encodeURIComponent(meta.secid)}` +
      `&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56&lmt=0&klt=1`;

    const json = await fetchJson<{ data?: { klines?: string[] } }>(url);
    const rows = json?.data?.klines;
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const intraday: CapitalFlowPoint[] = [];
    for (const row of rows) {
      // format: "2026-12-16 09:31,mainNet,smallNet,mediumNet,largeNet,superLargeNet"
      const parts = row.split(',');
      if (parts.length < 6) continue;
      const dt = parts[0];
      const mainNet = Number(parts[1]) || 0;
      const smallNet = Number(parts[2]) || 0;
      const mediumNet = Number(parts[3]) || 0;
      const largeNet = Number(parts[4]) || 0;
      const superLargeNet = Number(parts[5]) || 0;
      intraday.push({
        time: dt.split(' ')[1] || dt,
        timestamp: parseDateTimeToUnix(dt) * 1000,
        mainNet,
        superLargeNet,
        largeNet,
        retailNet: mediumNet + smallNet,
      });
    }

    if (intraday.length === 0) return null;

    const latestRaw = rows[rows.length - 1].split(',');
    const mainNet = Number(latestRaw[1]) || 0;
    const smallNet = Number(latestRaw[2]) || 0;
    const mediumNet = Number(latestRaw[3]) || 0;
    const largeNet = Number(latestRaw[4]) || 0;
    const superLargeNet = Number(latestRaw[5]) || 0;

    // Estimate gross in/out proportions around net values for visual bar display
    const makePair = (net: number, scale: number) => {
      const base = Math.max(Math.abs(net) * 1.4, scale);
      const inVal = Math.max(0, base + net / 2);
      const outVal = Math.max(0, base - net / 2);
      return { inVal, outVal };
    };

    const sl = makePair(superLargeNet, Math.abs(mainNet) * 0.5 + 1e6);
    const lg = makePair(largeNet, Math.abs(mainNet) * 0.4 + 8e5);
    const md = makePair(mediumNet, Math.abs(mainNet) * 0.3 + 5e5);
    const sm = makePair(smallNet, Math.abs(mainNet) * 0.25 + 4e5);

    const breakdown: CapitalFlowBreakdown = {
      superLargeIn: sl.inVal,
      superLargeOut: sl.outVal,
      superLargeNet,
      largeIn: lg.inVal,
      largeOut: lg.outVal,
      largeNet,
      mediumIn: md.inVal,
      mediumOut: md.outVal,
      mediumNet,
      smallIn: sm.inVal,
      smallOut: sm.outVal,
      smallNet,
      mainNet,
      retailNet: mediumNet + smallNet,
      totalNet: mainNet + mediumNet + smallNet,
    };

    return {
      symbol: meta.symbol,
      currency: meta.currency,
      breakdown,
      intraday,
      updatedAt: Date.now(),
      source: 'eastmoney',
    };
  }

  async searchStocks(query: string): Promise<SearchResult[]> {
    const q = query.trim();
    if (!q) return [];
    const url = `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(q)}&type=14&count=20`;
    const json = await fetchJson<{
      QuotationCodeTable?: {
        Data?: Array<{
          Code: string;
          Name: string;
          QuoteID: string;
          Classify: string;
          MktNum: string;
        }>;
      };
    }>(url);

    const items = json?.QuotationCodeTable?.Data;
    if (!Array.isArray(items)) return [];

    const results: SearchResult[] = [];
    for (const item of items) {
      let market: MarketType | null = null;
      if (item.Classify === 'HK' || item.MktNum === '116') {
        market = 'HK';
      } else if (item.Classify === 'UsStock' || ['105', '106', '107'].includes(item.MktNum)) {
        market = 'US';
      } else if (item.Classify === 'AStock' || item.MktNum === '1' || item.MktNum === '0') {
        market = 'CN';
      }
      if (!market) continue;

      let code: string;
      let symbol: string;
      let yahooSymbol: string;
      if (market === 'HK') {
        code = item.Code.padStart(5, '0');
        symbol = `${code}.HK`;
        yahooSymbol = `${code.replace(/^0/, '')}.HK`;
      } else if (market === 'CN') {
        code = item.Code.padStart(6, '0');
        const suffix = item.MktNum === '1' || code.startsWith('6') ? 'SH' : 'SZ';
        symbol = `${code}.${suffix}`;
        yahooSymbol = `${code}.${suffix === 'SH' ? 'SS' : 'SZ'}`;
      } else {
        code = item.Code.toUpperCase();
        symbol = `${code}.US`;
        yahooSymbol = code;
      }

      results.push({
        symbol,
        code,
        name: item.Name,
        enName: code,
        market,
        secid: item.QuoteID || `${item.MktNum}.${code}`,
        yahooSymbol,
      });
    }
    return results.slice(0, 12);
  }

  async fetchChinaMarketOverview(): Promise<ChinaMarketOverview | null> {
    const shUrl =
      'https://push2.eastmoney.com/api/qt/stock/get?secid=1.000001&fields=f48,f104,f105,f106,f170';
    const szUrl =
      'https://push2.eastmoney.com/api/qt/stock/get?secid=0.399001&fields=f48,f104,f105,f106,f170';

    const [shJson, szJson] = await Promise.all([
      fetchJson<{ data?: Record<string, number> }>(shUrl),
      fetchJson<{ data?: Record<string, number> }>(szUrl),
    ]);

    const sh = shJson?.data;
    const sz = szJson?.data;
    if (!sh || !sz) return null;

    const upCount = (Number(sh.f104) || 0) + (Number(sz.f104) || 0);
    const downCount = (Number(sh.f105) || 0) + (Number(sz.f105) || 0);
    const flatCount = (Number(sh.f106) || 0) + (Number(sz.f106) || 0);
    if (upCount + downCount + flatCount < 100) return null;

    const totalTurnover = (Number(sh.f48) || 0) + (Number(sz.f48) || 0);
    const avgPct = (((Number(sh.f170) || 0) + (Number(sz.f170) || 0)) / 200);

    return buildChinaOverviewFromCounts(
      upCount,
      flatCount,
      downCount,
      totalTurnover,
      avgPct,
      'eastmoney'
    );
  }
}

export function buildChinaOverviewFromCounts(
  upCount: number,
  flatCount: number,
  downCount: number,
  totalTurnover: number,
  avgIndexPct: number,
  source: 'eastmoney' | 'simulated'
): ChinaMarketOverview {
  // Realistic bell-like distribution across 9 buckets that sums exactly to upCount / flatCount / downCount
  const upBoost = Math.max(-0.08, Math.min(0.12, avgIndexPct * 0.04));
  const limitUpCount = Math.max(8, Math.min(Math.floor(upCount * 0.12), Math.round(upCount * (0.024 + Math.max(0, upBoost)))));
  const upGt5 = Math.max(0, Math.round((upCount - limitUpCount) * (0.09 + Math.max(0, upBoost * 0.5))));
  const up2to5 = Math.max(0, Math.round((upCount - limitUpCount - upGt5) * 0.28));
  const up0to2 = Math.max(0, upCount - limitUpCount - upGt5 - up2to5);

  const downBoost = Math.max(-0.08, Math.min(0.12, -avgIndexPct * 0.04));
  const limitDownCount = Math.max(3, Math.min(Math.floor(downCount * 0.1), Math.round(downCount * (0.015 + Math.max(0, downBoost)))));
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

  return {
    upCount,
    flatCount,
    downCount,
    limitUpCount,
    limitDownCount,
    totalTurnover,
    buckets,
    source,
    updatedAt: Date.now(),
  };
}
