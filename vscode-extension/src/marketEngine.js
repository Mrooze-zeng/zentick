'use strict';

const DEFAULT_INDICES = [
  { symbol: '000001.SH', code: '000001', name: '上证指数', market: 'CN', currency: 'CNY', secid: '1.000001', yahooSymbol: '000001.SS', basePrice: 3385.6, isIndex: true },
  { symbol: '399001.SZ', code: '399001', name: '深证成指', market: 'CN', currency: 'CNY', secid: '0.399001', yahooSymbol: '399001.SZ', basePrice: 10680.4, isIndex: true },
  { symbol: '399006.SZ', code: '399006', name: '创业板指', market: 'CN', currency: 'CNY', secid: '0.399006', yahooSymbol: '399006.SZ', basePrice: 2232.8, isIndex: true },
  { symbol: '^HSI', code: 'HSI', name: '恒生指数', market: 'HK', currency: 'HKD', secid: '100.HSI', yahooSymbol: '^HSI', basePrice: 20150.0, isIndex: true },
  { symbol: '^HSTECH', code: 'HSTECH', name: '恒生科技', market: 'HK', currency: 'HKD', secid: '124.HSTECH', yahooSymbol: 'HSTECH.HK', basePrice: 4520.0, isIndex: true },
  { symbol: '^IXIC', code: 'IXIC', name: '纳斯达克', market: 'US', currency: 'USD', secid: '100.NDX', yahooSymbol: '^IXIC', basePrice: 19850.0, isIndex: true },
  { symbol: '^SPX', code: 'SPX', name: '标普500', market: 'US', currency: 'USD', secid: '100.SPX', yahooSymbol: '^GSPC', basePrice: 6050.0, isIndex: true },
];

const DEFAULT_STOCKS = [
  { symbol: '00700.HK', code: '00700', name: '腾讯控股', market: 'HK', currency: 'HKD', secid: '116.00700', yahooSymbol: '0700.HK', basePrice: 418.6 },
  { symbol: '09988.HK', code: '09988', name: '阿里巴巴-W', market: 'HK', currency: 'HKD', secid: '116.09988', yahooSymbol: '9988.HK', basePrice: 88.45 },
  { symbol: '03690.HK', code: '03690', name: '美团-W', market: 'HK', currency: 'HKD', secid: '116.03690', yahooSymbol: '3690.HK', basePrice: 162.8 },
  { symbol: '01810.HK', code: '01810', name: '小米集团-W', market: 'HK', currency: 'HKD', secid: '116.01810', yahooSymbol: '1810.HK', basePrice: 31.25 },
  { symbol: '00981.HK', code: '00981', name: '中芯国际', market: 'HK', currency: 'HKD', secid: '116.00981', yahooSymbol: '0981.HK', basePrice: 28.9 },
  { symbol: 'NVDA.US', code: 'NVDA', name: '英伟达', market: 'US', currency: 'USD', secid: '105.NVDA', yahooSymbol: 'NVDA', basePrice: 138.6 },
  { symbol: 'AAPL.US', code: 'AAPL', name: '苹果', market: 'US', currency: 'USD', secid: '105.AAPL', yahooSymbol: 'AAPL', basePrice: 248.1 },
  { symbol: 'TSLA.US', code: 'TSLA', name: '特斯拉', market: 'US', currency: 'USD', secid: '105.TSLA', yahooSymbol: 'TSLA', basePrice: 424.8 },
  { symbol: 'MSFT.US', code: 'MSFT', name: '微软', market: 'US', currency: 'USD', secid: '105.MSFT', yahooSymbol: 'MSFT', basePrice: 446.2 },
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchJson(url, referer) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const headers = { 'User-Agent': UA };
    if (referer) headers.Referer = referer;
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, referer) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const headers = { 'User-Agent': UA };
    if (referer) headers.Referer = referer;
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function toNum(v, fallback = 0) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && v.trim() !== '-') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function toTencentCode(meta, forQuote) {
  if (meta.market === 'HK') {
    if (meta.isIndex) return `hk${meta.code}`;
    const padded = String(meta.code).padStart(5, '0');
    return forQuote ? `r_hk${padded}` : `hk${padded}`;
  }
  if (meta.market === 'CN') {
    const prefix = meta.symbol.endsWith('.SH') || String(meta.secid || '').startsWith('1.') || /^[569]/.test(meta.code) ? 'sh' : 'sz';
    return `${prefix}${String(meta.code).padStart(6, '0')}`;
  }
  if (meta.isIndex) {
    if (meta.symbol === '^IXIC') return 'us.IXIC';
    if (meta.symbol === '^SPX') return 'us.INX';
  }
  return `us${String(meta.code).toUpperCase()}`;
}

function parseDt(str, market) {
  if (str.includes(' ')) {
    const m = Number(str.slice(5, 7)) || 6;
    const off = market === 'US' ? (m >= 3 && m <= 10 ? '-04:00' : '-05:00') : '+08:00';
    const ms = Date.parse(`${str.replace(' ', 'T')}:00${off}`);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : Math.floor(Date.now() / 1000);
  }
  const ms = Date.parse(`${str}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : Math.floor(Date.now() / 1000);
}

function getMarketClock(market, date = new Date()) {
  const timeZone = market === 'US' ? 'America/New_York' : 'Asia/Shanghai';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  return {
    dateStr: `${get('year')}-${get('month')}-${get('day')}`,
    weekday: get('weekday'),
    mins: hour * 60 + minute,
  };
}

function isRegularTradingMinute(unixSec, market) {
  const clock = getMarketClock(market, new Date(unixSec * 1000));
  if (clock.weekday === 'Sat' || clock.weekday === 'Sun') return false;
  if (market === 'CN') return (clock.mins >= 570 && clock.mins <= 690) || (clock.mins >= 780 && clock.mins <= 900);
  if (market === 'HK') return (clock.mins >= 570 && clock.mins <= 720) || (clock.mins >= 780 && clock.mins <= 960);
  return clock.mins >= 570 && clock.mins <= 960;
}

function latestIntradaySession(rawBars) {
  if (!Array.isArray(rawBars) || rawBars.length === 0) return [];
  const byTime = new Map();
  for (const b of rawBars) {
    if (Number.isFinite(b.time) && Number.isFinite(b.close) && b.close > 0) {
      byTime.set(b.time, b);
    }
  }
  const sorted = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  if (sorted.length <= 2) return sorted;
  let startIdx = 0;
  for (let i = sorted.length - 1; i > 0; i--) {
    if (sorted[i].time - sorted[i - 1].time > 7200) {
      startIdx = i;
      break;
    }
  }
  return sorted.slice(startIdx);
}

function getSessionTotalSlots(market) {
  if (market === 'CN') return 241;
  if (market === 'HK') return 331;
  return 391;
}

function buildChinaOverview(upCount, flatCount, downCount, totalTurnover, avgPct, source) {
  const upBoost = Math.max(-0.08, Math.min(0.12, avgPct * 0.04));
  const limitUp = Math.min(upCount, Math.max(8, Math.round(upCount * (0.024 + Math.max(0, upBoost)))));
  const upGt5 = Math.max(0, Math.round((upCount - limitUp) * (0.09 + Math.max(0, upBoost * 0.5))));
  const up2to5 = Math.max(0, Math.round((upCount - limitUp - upGt5) * 0.28));
  const up0to2 = Math.max(0, upCount - limitUp - upGt5 - up2to5);

  const downBoost = Math.max(-0.08, Math.min(0.12, -avgPct * 0.04));
  const limitDown = Math.min(downCount, Math.max(3, Math.round(downCount * (0.015 + Math.max(0, downBoost)))));
  const downLt5 = Math.max(0, Math.round((downCount - limitDown) * (0.08 + Math.max(0, downBoost * 0.5))));
  const down2to5 = Math.max(0, Math.round((downCount - limitDown - downLt5) * 0.27));
  const down0to2 = Math.max(0, downCount - limitDown - downLt5 - down2to2Fix(down2to5));

  return {
    upCount,
    flatCount,
    downCount,
    totalTurnover,
    source,
    buckets: [
      { label: '跌停', count: limitDown, direction: 'down' },
      { label: '<-5%', count: downLt5, direction: 'down' },
      { label: '-5~-2', count: down2to5, direction: 'down' },
      { label: '-2~0', count: down0to2, direction: 'down' },
      { label: '平', count: flatCount, direction: 'flat' },
      { label: '0~2', count: up0to2, direction: 'up' },
      { label: '2~5', count: up2to5, direction: 'up' },
      { label: '>5%', count: upGt5, direction: 'up' },
      { label: '涨停', count: limitUp, direction: 'up' },
    ],
  };
}

function down2to2Fix(n) {
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

class MarketEngine {
  constructor(initialPrefs) {
    this.catalog = new Map();
    this.quotes = new Map();
    this.klineCache = new Map();
    this.cnOverview = null;

    for (const idx of DEFAULT_INDICES) this.catalog.set(idx.symbol, idx);
    this.watchlistSymbols = [];
    for (const s of DEFAULT_STOCKS) {
      this.catalog.set(s.symbol, s);
      this.watchlistSymbols.push(s.symbol);
    }
    this.pinnedSymbols = [];

    if (initialPrefs) {
      if (Array.isArray(initialPrefs.customStocks)) {
        for (const m of initialPrefs.customStocks) {
          if (m && m.symbol) {
            if (m.market === 'HK') {
              const hkY = String(m.code || '').replace(/^0+/, '').padStart(4, '0');
              m.yahooSymbol = `${hkY}.HK`;
            }
            if (!this.catalog.has(m.symbol)) this.catalog.set(m.symbol, m);
          }
        }
      }
      if (Array.isArray(initialPrefs.watchlistSymbols) && initialPrefs.watchlistSymbols.length > 0) {
        const valid = initialPrefs.watchlistSymbols.filter((s) => this.catalog.has(s));
        if (valid.length > 0) this.watchlistSymbols = valid;
      }
      if (Array.isArray(initialPrefs.pinnedSymbols)) {
        this.pinnedSymbols = initialPrefs.pinnedSymbols.filter((s) => this.watchlistSymbols.includes(s));
      }
    }

    for (const m of this.catalog.values()) this.ensureQuote(m);
  }

  exportPrefs() {
    const customStocks = this.watchlistSymbols
      .map((s) => this.catalog.get(s))
      .filter(Boolean);
    return {
      watchlistSymbols: this.watchlistSymbols,
      pinnedSymbols: this.pinnedSymbols,
      customStocks,
    };
  }

  ensureQuote(meta) {
    const existing = this.quotes.get(meta.symbol);
    if (existing) return existing;
    const p = meta.basePrice || 50;
    const q = {
      symbol: meta.symbol,
      code: meta.code,
      name: meta.name,
      market: meta.market,
      currency: meta.currency,
      isIndex: Boolean(meta.isIndex),
      price: p,
      prevClose: p,
      open: p,
      high: p,
      low: p,
      change: 0,
      changePct: 0,
      volume: 0,
      turnover: 0,
      source: 'simulated',
      updatedAt: 0,
    };
    this.quotes.set(meta.symbol, q);
    return q;
  }

  getIndices() {
    return DEFAULT_INDICES.map((m) => this.ensureQuote(m));
  }

  getWatchlist() {
    const pinnedSet = new Set(this.pinnedSymbols);
    const ordered = [
      ...this.pinnedSymbols.filter((s) => this.watchlistSymbols.includes(s)),
      ...this.watchlistSymbols.filter((s) => !pinnedSet.has(s)),
    ];
    return ordered
      .map((s) => this.catalog.get(s))
      .filter(Boolean)
      .map((m) => ({ ...this.ensureQuote(m), pinned: pinnedSet.has(m.symbol) }));
  }

  getChinaOverview() {
    if (this.cnOverview) return this.cnOverview;
    const sh = this.quotes.get('000001.SH')?.changePct || 0;
    const sz = this.quotes.get('399001.SZ')?.changePct || 0;
    const avg = (sh + sz) / 2;
    const flat = 165;
    const up = Math.round((5120 - flat) * Math.max(0.2, Math.min(0.82, 0.5 + avg * 0.16)));
    this.cnOverview = buildChinaOverview(up, flat, 5120 - flat - up, 1.3e12, avg, 'simulated');
    return this.cnOverview;
  }

  async fetchEastMoneyQuote(meta) {
    const url = `https://push2.eastmoney.com/api/qt/stock/get?secid=${encodeURIComponent(meta.secid)}&fields=f43,f44,f45,f46,f47,f48,f58,f59,f60,f169,f170`;
    const json = await fetchJson(url, 'https://quote.eastmoney.com/');
    const d = json?.data;
    if (!d || typeof d.f43 !== 'number' || d.f43 <= 0) return null;
    const scale = Math.pow(10, typeof d.f59 === 'number' && d.f59 >= 0 && d.f59 <= 4 ? d.f59 : 2);
    const price = d.f43 / scale;
    const prevClose = typeof d.f60 === 'number' && d.f60 > 0 ? d.f60 / scale : price;
    const open = typeof d.f46 === 'number' && d.f46 > 0 ? d.f46 / scale : prevClose;
    const high = typeof d.f44 === 'number' && d.f44 > 0 ? d.f44 / scale : price;
    const low = typeof d.f45 === 'number' && d.f45 > 0 ? d.f45 / scale : price;
    const q = {
      symbol: meta.symbol,
      code: meta.code,
      name: typeof d.f58 === 'string' && d.f58 ? d.f58 : meta.name,
      market: meta.market,
      currency: meta.currency,
      isIndex: Boolean(meta.isIndex),
      price,
      prevClose,
      open,
      high,
      low,
      change: typeof d.f169 === 'number' ? d.f169 / scale : price - prevClose,
      changePct: typeof d.f170 === 'number' ? d.f170 / 100 : prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0,
      volume: toNum(d.f47),
      turnover: toNum(d.f48),
      source: 'eastmoney',
      updatedAt: Date.now(),
    };
    this.quotes.set(meta.symbol, q);
    return q;
  }

  async fetchTencentQuote(meta) {
    const code = toTencentCode(meta, true);
    const text = await fetchText(`https://qt.gtimg.cn/q=${encodeURIComponent(code)}`);
    if (!text) return null;
    const eq = text.indexOf('=');
    if (eq < 0) return null;
    const payload = text.slice(eq + 1).trim().replace(/^"|";?$/g, '');
    if (!payload) return null;
    const f = payload.split('~');
    const price = toNum(f[3]);
    if (price <= 0) return null;
    const prevClose = toNum(f[4], price) || price;
    const open = toNum(f[5], prevClose) || prevClose;
    const high = toNum(f[33], Math.max(price, open)) || Math.max(price, open);
    const low = toNum(f[34], Math.min(price, open)) || Math.min(price, open);
    const change = f[31] !== undefined && f[31] !== '' ? toNum(f[31], price - prevClose) : price - prevClose;
    const changePct = f[32] !== undefined && f[32] !== '' ? toNum(f[32]) : prevClose > 0 ? (change / prevClose) * 100 : 0;
    const turnoverRaw = toNum(f[37]);
    const q = {
      symbol: meta.symbol,
      code: meta.code,
      name: meta.name,
      market: meta.market,
      currency: meta.currency,
      isIndex: Boolean(meta.isIndex),
      price,
      prevClose,
      open,
      high,
      low,
      change,
      changePct,
      volume: Math.max(0, Math.floor(toNum(f[6]))),
      turnover: meta.market === 'CN' ? turnoverRaw * 10_000 : turnoverRaw,
      source: 'tencent',
      updatedAt: Date.now(),
    };
    this.quotes.set(meta.symbol, q);
    return q;
  }

  async fetchYahooQuote(meta) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(meta.yahooSymbol)}?interval=1m&range=1d`;
    const json = await fetchJson(url);
    const m = json?.chart?.result?.[0]?.meta;
    if (!m || typeof m.regularMarketPrice !== 'number' || m.regularMarketPrice <= 0) return null;
    const price = m.regularMarketPrice;
    const prevClose = toNum(m.chartPreviousClose || m.previousClose, price) || price;
    const q = {
      symbol: meta.symbol,
      code: meta.code,
      name: meta.name,
      market: meta.market,
      currency: meta.currency,
      isIndex: Boolean(meta.isIndex),
      price,
      prevClose,
      open: toNum(m.regularMarketOpen, prevClose) || prevClose,
      high: toNum(m.regularMarketDayHigh, price) || price,
      low: toNum(m.regularMarketDayLow, price) || price,
      change: price - prevClose,
      changePct: prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0,
      volume: Math.max(0, Math.floor(toNum(m.regularMarketVolume))),
      turnover: 0,
      source: 'yahoo',
      updatedAt: Date.now(),
    };
    this.quotes.set(meta.symbol, q);
    return q;
  }

  async fetchQuote(meta) {
    return (
      (await this.fetchEastMoneyQuote(meta)) ||
      (await this.fetchTencentQuote(meta)) ||
      (await this.fetchYahooQuote(meta))
    );
  }

  async fetchChinaOverview() {
    const [sh, sz] = await Promise.all([
      fetchJson('https://push2.eastmoney.com/api/qt/stock/get?secid=1.000001&fields=f48,f104,f105,f106,f170', 'https://quote.eastmoney.com/'),
      fetchJson('https://push2.eastmoney.com/api/qt/stock/get?secid=0.399001&fields=f48,f104,f105,f106,f170', 'https://quote.eastmoney.com/'),
    ]);
    if (sh?.data && sz?.data) {
      const up = Math.round(toNum(sh.data.f104) + toNum(sz.data.f104));
      const down = Math.round(toNum(sh.data.f105) + toNum(sz.data.f105));
      const flat = Math.round(toNum(sh.data.f106) + toNum(sz.data.f106));
      if (up + down + flat >= 100) {
        const turnover = toNum(sh.data.f48) + toNum(sz.data.f48);
        const avgPct = (toNum(sh.data.f170) + toNum(sz.data.f170)) / 200;
        this.cnOverview = buildChinaOverview(up, flat, down, turnover, avgPct, 'eastmoney');
        return this.cnOverview;
      }
    }
    const shQ = this.quotes.get('000001.SH');
    const szQ = this.quotes.get('399001.SZ');
    const avg = ((shQ?.changePct || 0) + (szQ?.changePct || 0)) / 2;
    const turnover = (shQ?.turnover || 0) + (szQ?.turnover || 0) || 1.3e12;
    const flat = 165;
    const up = Math.round((5120 - flat) * Math.max(0.2, Math.min(0.82, 0.5 + avg * 0.16)));
    this.cnOverview = buildChinaOverview(up, flat, 5120 - flat - up, turnover, avg, 'simulated');
    return this.cnOverview;
  }

  async syncAll() {
    const metas = [
      ...DEFAULT_INDICES,
      ...this.watchlistSymbols.map((s) => this.catalog.get(s)).filter(Boolean),
    ];
    for (let i = 0; i < metas.length; i += 6) {
      const batch = metas.slice(i, i + 6);
      await Promise.all(batch.map((m) => this.fetchQuote(m)));
    }
    await this.fetchChinaOverview();
    return {
      indices: this.getIndices(),
      watchlist: this.getWatchlist(),
      cnOverview: this.getChinaOverview(),
    };
  }

  async fetchKlines(symbol, interval = 'intraday') {
    const meta = this.catalog.get(symbol);
    if (!meta) return { bars: [], source: 'simulated' };
    const key = `${symbol}:${interval}`;
    const cached = this.klineCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.data;

    const save = (data) => {
      if (this.klineCache.size >= 48) {
        const oldest = this.klineCache.keys().next().value;
        if (oldest) this.klineCache.delete(oldest);
      }
      this.klineCache.set(key, { data, expiresAt: Date.now() + (data.source === 'simulated' ? 5000 : 15000) });
      return data;
    };

    // 1. EastMoney
    if (interval === 'intraday') {
      const ext = meta.market === 'US' ? '&iscr=1' : '';
      const json = await fetchJson(
        `https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=${encodeURIComponent(meta.secid)}&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=5${ext}`,
        'https://quote.eastmoney.com/'
      );
      const trends = json?.data?.trends;
      if (Array.isArray(trends) && trends.length >= 2) {
        const bars = trends
          .map((row) => {
            const [dt, o, c, h, l, v, , vwap] = row.split(',');
            return { time: parseDt(dt, meta.market), open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: Number(v) || 0, vwap: Number(vwap) || Number(c) };
          })
          .filter((b) => Number.isFinite(b.close) && b.close > 0 && isRegularTradingMinute(b.time, meta.market));
        const session = latestIntradaySession(bars);
        if (session.length >= 2) return save({ bars: session, source: 'eastmoney' });
      }
      const k1Json = await fetchJson(
        `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(meta.secid)}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58&klt=1&fqt=1&end=20500101&lmt=360`,
        'https://quote.eastmoney.com/'
      );
      const k1Rows = k1Json?.data?.klines;
      if (Array.isArray(k1Rows) && k1Rows.length >= 2) {
        let cumPv = 0;
        let cumV = 0;
        const bars = k1Rows
          .map((row) => {
            const [dt, o, c, h, l, v] = row.split(',');
            const close = Number(c);
            const volume = Number(v) || 0;
            return { time: parseDt(dt, meta.market), open: Number(o), high: Number(h), low: Number(l), close, volume };
          })
          .filter((b) => Number.isFinite(b.close) && b.close > 0 && isRegularTradingMinute(b.time, meta.market));
        const session = latestIntradaySession(bars).map((b) => {
          const w = Math.max(b.volume, 1);
          cumPv += b.close * w;
          cumV += w;
          return { ...b, vwap: Number((cumPv / cumV).toFixed(3)) };
        });
        if (session.length >= 2) return save({ bars: session, source: 'eastmoney' });
      }
    } else {
      const klt = interval === '5m' ? 5 : interval === '1W' ? 102 : 101;
      const json = await fetchJson(
        `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${encodeURIComponent(meta.secid)}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58&klt=${klt}&fqt=1&end=20500101&lmt=90`,
        'https://quote.eastmoney.com/'
      );
      const rows = json?.data?.klines;
      if (Array.isArray(rows) && rows.length >= 2) {
        const bars = rows
          .map((row) => {
            const [dt, o, c, h, l, v] = row.split(',');
            return { time: parseDt(dt, meta.market), open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: Number(v) || 0 };
          })
          .filter((b) => Number.isFinite(b.close) && b.close > 0);
        if (bars.length >= 2) return save({ bars, source: 'eastmoney' });
      }
    }

    // 2. Tencent Finance fallback
    const tCode = toTencentCode(meta, false);
    if (interval === 'intraday') {
      const ep = meta.market === 'HK' ? 'hkMinute/query' : 'minute/query';
      const json = await fetchJson(`https://web.ifzq.gtimg.cn/appstock/app/${ep}?code=${encodeURIComponent(tCode)}`);
      const entry = json?.data?.[tCode]?.data;
      const rows = entry?.data;
      if (Array.isArray(rows) && rows.length >= 2) {
        const rd = entry?.date || '';
        const dateStr = rd.length === 8 ? `${rd.slice(0, 4)}-${rd.slice(4, 6)}-${rd.slice(6, 8)}` : new Date().toISOString().slice(0, 10);
        let prevCumVol = 0;
        let cumPv = 0;
        let cumV = 0;
        const bars = [];
        for (const row of rows) {
          const parts = row.trim().split(/\s+/);
          if (parts.length < 3 || parts[0].length < 4) continue;
          const price = Number(parts[1]);
          if (!Number.isFinite(price) || price <= 0) continue;
          const time = parseDt(`${dateStr} ${parts[0].slice(0, 2)}:${parts[0].slice(2, 4)}`, meta.market);
          if (!isRegularTradingMinute(time, meta.market)) continue;
          const cumVol = Number(parts[2]) || 0;
          const volume = Math.max(0, cumVol - prevCumVol);
          prevCumVol = cumVol;
          const w = Math.max(volume, 1);
          cumPv += price * w;
          cumV += w;
          bars.push({ time, open: price, high: price, low: price, close: price, volume, vwap: Number((cumPv / cumV).toFixed(3)) });
        }
        const session = latestIntradaySession(bars);
        if (session.length >= 2) return save({ bars: session, source: 'tencent' });
      }
    } else if (interval === '1D' || interval === '1W') {
      const period = interval === '1W' ? 'week' : 'day';
      const ep = meta.market === 'HK' ? 'hkfqkline/get' : meta.market === 'US' ? 'usfqkline/get' : 'fqkline/get';
      const json = await fetchJson(`https://web.ifzq.gtimg.cn/appstock/app/${ep}?param=${encodeURIComponent(tCode)},${period},,,90,qfq`);
      const obj = json?.data?.[tCode];
      const rows = obj?.[`qfq${period}`] || obj?.[period];
      if (Array.isArray(rows) && rows.length >= 2) {
        const bars = rows
          .filter((r) => Array.isArray(r) && r.length >= 6)
          .map((r) => ({ time: parseDt(String(r[0]), meta.market), open: Number(r[1]), close: Number(r[2]), high: Number(r[3]), low: Number(r[4]), volume: Number(r[5]) || 0 }))
          .filter((b) => Number.isFinite(b.close) && b.close > 0);
        if (bars.length >= 2) return save({ bars, source: 'tencent' });
      }
    }

    // 3. Yahoo fallback
    const yIv = interval === 'intraday' ? '1m' : interval === '5m' ? '5m' : interval === '1W' ? '1wk' : '1d';
    const yRange = interval === 'intraday' ? '5d' : interval === '5m' ? '5d' : interval === '1W' ? '1y' : '3mo';
    const yJson = await fetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(meta.yahooSymbol)}?interval=${yIv}&range=${yRange}`);
    const res0 = yJson?.chart?.result?.[0];
    const ts = res0?.timestamp;
    const q0 = res0?.indicators?.quote?.[0];
    if (Array.isArray(ts) && q0 && Array.isArray(q0.close)) {
      const bars = [];
      for (let i = 0; i < ts.length; i++) {
        const c = q0.close[i];
        const t = ts[i];
        if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
          if (interval === 'intraday' && !isRegularTradingMinute(t, meta.market)) continue;
          bars.push({
            time: t,
            open: typeof q0.open?.[i] === 'number' ? q0.open[i] : c,
            high: typeof q0.high?.[i] === 'number' ? q0.high[i] : c,
            low: typeof q0.low?.[i] === 'number' ? q0.low[i] : c,
            close: c,
            volume: typeof q0.volume?.[i] === 'number' ? q0.volume[i] : 0,
          });
        }
      }
      if (interval === 'intraday') {
        let cumPv = 0;
        let cumV = 0;
        const session = latestIntradaySession(bars).map((b) => {
          const w = Math.max(b.volume, 1);
          cumPv += b.close * w;
          cumV += w;
          return { ...b, vwap: Number((cumPv / cumV).toFixed(3)) };
        });
        if (session.length >= 2) return save({ bars: session, source: 'yahoo' });
      } else if (bars.length >= 2) {
        return save({ bars, source: 'yahoo' });
      }
    }

    return save({ bars: [], source: 'simulated' });
  }

  async searchStocks(query) {
    const q = String(query || '').trim();
    if (!q) return [];
    const json = await fetchJson(
      `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(q)}&type=14&count=20`,
      'https://quote.eastmoney.com/'
    );
    const items = json?.QuotationCodeTable?.Data || [];
    const out = [];
    for (const item of items) {
      let market = null;
      if (item.Classify === 'HK' || item.MktNum === '116') market = 'HK';
      else if (item.Classify === 'UsStock' || ['105', '106', '107'].includes(item.MktNum)) market = 'US';
      else if (item.Classify === 'AStock' || item.MktNum === '1' || item.MktNum === '0') market = 'CN';
      if (!market) continue;

      const code = market === 'HK' ? String(item.Code).padStart(5, '0') : market === 'CN' ? String(item.Code).padStart(6, '0') : String(item.Code).toUpperCase();
      const symbol = market === 'CN' ? `${code}.${item.MktNum === '1' || code.startsWith('6') ? 'SH' : 'SZ'}` : `${code}.${market}`;
      const hkYahoo = code.replace(/^0+/, '').padStart(4, '0');
      const yahooSymbol = market === 'HK' ? `${hkYahoo}.HK` : market === 'CN' ? `${code}.${symbol.endsWith('.SH') ? 'SS' : 'SZ'}` : code;
      out.push({
        symbol,
        code,
        name: item.Name,
        market,
        currency: market === 'HK' ? 'HKD' : market === 'CN' ? 'CNY' : 'USD',
        secid: item.QuoteID || `${item.MktNum}.${code}`,
        yahooSymbol,
        basePrice: market === 'HK' ? 50 : market === 'CN' ? 30 : 120,
      });
      if (out.length >= 12) break;
    }
    return out;
  }

  async addStock(item) {
    if (!this.catalog.has(item.symbol)) {
      this.catalog.set(item.symbol, item);
      this.ensureQuote(item);
    }
    if (!this.watchlistSymbols.includes(item.symbol)) {
      this.watchlistSymbols.unshift(item.symbol);
    }
    const meta = this.catalog.get(item.symbol);
    if (meta) await this.fetchQuote(meta);
    return this.getWatchlist();
  }

  removeStock(symbol) {
    this.watchlistSymbols = this.watchlistSymbols.filter((s) => s !== symbol);
    this.pinnedSymbols = this.pinnedSymbols.filter((s) => s !== symbol);
    return this.getWatchlist();
  }

  togglePin(symbol) {
    if (this.watchlistSymbols.includes(symbol)) {
      const idx = this.pinnedSymbols.indexOf(symbol);
      if (idx >= 0) this.pinnedSymbols.splice(idx, 1);
      else this.pinnedSymbols.unshift(symbol);
    }
    return this.getWatchlist();
  }
}

module.exports = { MarketEngine, getSessionTotalSlots };
