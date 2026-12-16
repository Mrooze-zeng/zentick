import fs from 'fs';
import path from 'path';
import { DEFAULT_INDICES, DEFAULT_STOCKS, EXTRA_SEARCHABLE_STOCKS } from '../data/defaultStocks.js';
import { EastMoneyProvider, buildChinaOverviewFromCounts } from './EastMoneyProvider.js';
import { SimulatorEngine } from './SimulatorEngine.js';
import { YahooProvider } from './YahooProvider.js';
const PREFS_DIR = process.env.USER_DATA_DIR || process.cwd();
const PREFS_FILE = path.resolve(PREFS_DIR, '.user-prefs.json');
export class HybridMarketService {
    eastMoney = new EastMoneyProvider();
    yahoo = new YahooProvider();
    simulator = new SimulatorEngine();
    catalog = new Map();
    watchlistSymbols = [];
    pinnedSymbols = [];
    liveQuotes = new Map();
    liveCapitalFlows = new Map();
    cnOverview = null;
    activeDetailSymbols = new Set();
    liveSuccessCount = 0;
    liveAttemptCount = 0;
    listeners = new Set();
    pollTimer = null;
    simTimer = null;
    constructor() {
        for (const idx of DEFAULT_INDICES) {
            this.catalog.set(idx.symbol, idx);
        }
        for (const stock of DEFAULT_STOCKS) {
            this.catalog.set(stock.symbol, stock);
            this.watchlistSymbols.push(stock.symbol);
        }
        for (const extra of EXTRA_SEARCHABLE_STOCKS) {
            this.catalog.set(extra.symbol, extra);
        }
        this.loadPrefs();
        // Seed initial simulator states so UI has immediate data on boot
        for (const meta of this.catalog.values()) {
            this.simulator.ensureStock(meta);
        }
    }
    loadPrefs() {
        try {
            if (!fs.existsSync(PREFS_FILE))
                return;
            const raw = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf-8'));
            if (Array.isArray(raw.watchlistSymbols) && raw.watchlistSymbols.length > 0) {
                const valid = raw.watchlistSymbols.filter((s) => this.catalog.has(s));
                if (valid.length > 0)
                    this.watchlistSymbols = valid;
            }
            if (Array.isArray(raw.pinnedSymbols)) {
                this.pinnedSymbols = raw.pinnedSymbols.filter((s) => this.watchlistSymbols.includes(s));
            }
        }
        catch {
            // ignore corrupted prefs file
        }
    }
    savePrefs() {
        try {
            const payload = {
                pinnedSymbols: this.pinnedSymbols,
                watchlistSymbols: this.watchlistSymbols,
            };
            fs.writeFileSync(PREFS_FILE, JSON.stringify(payload, null, 2), 'utf-8');
        }
        catch {
            // ignore write error
        }
    }
    start() {
        // Immediately attempt a live sync
        void this.syncLiveQuotes();
        // Poll public quotes every 8 seconds
        this.pollTimer = setInterval(() => {
            void this.syncLiveQuotes();
        }, 8000);
        // Push real-time micro-updates / orderbook / ticks / capital flow every 1.2s
        this.simTimer = setInterval(() => {
            this.tickBroadcast();
        }, 1200);
    }
    stop() {
        if (this.pollTimer)
            clearInterval(this.pollTimer);
        if (this.simTimer)
            clearInterval(this.simTimer);
    }
    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    setActiveSymbols(symbols) {
        this.activeDetailSymbols = new Set(symbols);
        for (const sym of symbols) {
            const meta = this.catalog.get(sym);
            if (meta) {
                void this.syncLiveCapitalFlow(meta);
            }
        }
    }
    emit(event) {
        for (const listener of this.listeners) {
            listener(event);
        }
    }
    getTrackedMetas() {
        const syms = new Set([
            ...DEFAULT_INDICES.map((i) => i.symbol),
            ...this.watchlistSymbols,
            ...this.activeDetailSymbols,
        ]);
        const list = [];
        for (const s of syms) {
            const m = this.catalog.get(s);
            if (m)
                list.push(m);
        }
        return list;
    }
    async syncLiveQuotes() {
        const metas = this.getTrackedMetas();
        const updated = [];
        // Fetch in small batches to avoid hammering public APIs
        const batchSize = 5;
        for (let i = 0; i < metas.length; i += batchSize) {
            const batch = metas.slice(i, i + batchSize);
            const results = await Promise.all(batch.map(async (meta) => {
                this.liveAttemptCount++;
                let quote = await this.eastMoney.fetchQuote(meta);
                if (!quote) {
                    quote = await this.yahoo.fetchQuote(meta);
                }
                if (quote) {
                    this.liveSuccessCount++;
                    this.liveQuotes.set(meta.symbol, quote);
                    this.simulator.ensureStock(meta, quote);
                    return quote;
                }
                return null;
            }));
            for (const q of results) {
                if (q)
                    updated.push(q);
            }
        }
        if (updated.length > 0) {
            this.emit({ type: 'quotes', data: updated });
        }
        const liveOverview = await this.eastMoney.fetchChinaMarketOverview();
        if (liveOverview) {
            this.cnOverview = liveOverview;
            this.emit({ type: 'cnOverview', data: liveOverview });
        }
        this.emit({ type: 'status', data: this.getMarketStatus() });
    }
    async syncLiveCapitalFlow(meta) {
        const cf = await this.eastMoney.fetchCapitalFlow(meta);
        if (cf) {
            this.liveCapitalFlows.set(meta.symbol, cf);
        }
    }
    tickBroadcast() {
        const metas = this.getTrackedMetas();
        const updatedQuotes = [];
        const now = Date.now();
        for (const meta of metas) {
            const live = this.liveQuotes.get(meta.symbol);
            const isLiveFresh = Boolean(live && now - live.updatedAt < 15_000);
            // When live data is fresh and market is open/synced, keep price anchored near live
            // Otherwise let simulator smoothly drive prices so after-hours/offline still feels alive
            const allowPriceMove = !isLiveFresh;
            const stepRes = this.simulator.step(meta, allowPriceMove);
            updatedQuotes.push(stepRes.quote);
            if (this.activeDetailSymbols.has(meta.symbol) && !meta.isIndex) {
                const liveCf = this.liveCapitalFlows.get(meta.symbol);
                const cfToSend = liveCf && now - liveCf.updatedAt < 60_000 ? liveCf : stepRes.capitalFlow;
                this.emit({
                    type: 'detail',
                    symbol: meta.symbol,
                    orderBook: stepRes.orderBook,
                    tick: stepRes.tick,
                    capitalFlow: cfToSend,
                });
            }
        }
        if (updatedQuotes.length > 0) {
            this.emit({ type: 'quotes', data: updatedQuotes });
        }
        // Refresh simulated China overview smoothly if no fresh live overview
        if (!this.cnOverview || now - this.cnOverview.updatedAt > 20_000) {
            this.cnOverview = this.buildSimulatedChinaOverview();
            this.emit({ type: 'cnOverview', data: this.cnOverview });
        }
    }
    buildSimulatedChinaOverview() {
        const sh = this.getQuote('000001.SH');
        const sz = this.getQuote('399001.SZ');
        const avgPct = ((sh?.changePct || 0) + (sz?.changePct || 0)) / 2;
        const totalStocks = 5120;
        const flatCount = 140 + Math.floor(Math.random() * 60);
        const upRatio = Math.max(0.18, Math.min(0.84, 0.5 + avgPct * 0.16 + (Math.random() - 0.5) * 0.02));
        const upCount = Math.round((totalStocks - flatCount) * upRatio);
        const downCount = Math.max(0, totalStocks - flatCount - upCount);
        const totalTurnover = (1.18 + Math.random() * 0.35) * 1e12;
        return buildChinaOverviewFromCounts(upCount, flatCount, downCount, totalTurnover, avgPct, 'simulated');
    }
    getChinaOverview() {
        if (!this.cnOverview) {
            this.cnOverview = this.buildSimulatedChinaOverview();
        }
        return this.cnOverview;
    }
    getIndices() {
        return DEFAULT_INDICES.map((m) => this.simulator.ensureStock(m, this.liveQuotes.get(m.symbol)).quote);
    }
    getWatchlist() {
        const pinnedSet = new Set(this.pinnedSymbols);
        const orderedSymbols = [
            ...this.pinnedSymbols.filter((s) => this.watchlistSymbols.includes(s)),
            ...this.watchlistSymbols.filter((s) => !pinnedSet.has(s)),
        ];
        return orderedSymbols
            .map((sym) => this.catalog.get(sym))
            .filter((m) => Boolean(m))
            .map((m) => ({
            ...this.simulator.ensureStock(m, this.liveQuotes.get(m.symbol)).quote,
            pinned: pinnedSet.has(m.symbol),
        }));
    }
    togglePin(symbol) {
        if (!this.watchlistSymbols.includes(symbol)) {
            return { pinned: false, watchlist: this.getWatchlist() };
        }
        const idx = this.pinnedSymbols.indexOf(symbol);
        let pinned;
        if (idx >= 0) {
            this.pinnedSymbols.splice(idx, 1);
            pinned = false;
        }
        else {
            // Newly pinned stock jumps to #1 priority
            this.pinnedSymbols.unshift(symbol);
            pinned = true;
        }
        this.savePrefs();
        const watchlist = this.getWatchlist();
        this.emit({ type: 'watchlist', data: watchlist });
        return { pinned, watchlist };
    }
    getQuote(symbol) {
        const meta = this.catalog.get(symbol);
        if (!meta)
            return null;
        return this.simulator.ensureStock(meta, this.liveQuotes.get(symbol)).quote;
    }
    addToWatchlist(stock) {
        let meta = this.catalog.get(stock.symbol);
        if (!meta) {
            meta = {
                symbol: stock.symbol,
                code: stock.code,
                name: stock.name,
                enName: stock.enName || stock.code,
                market: stock.market,
                currency: stock.market === 'HK' ? 'HKD' : stock.market === 'CN' ? 'CNY' : 'USD',
                secid: stock.secid,
                yahooSymbol: stock.yahooSymbol,
                basePrice: stock.market === 'HK' ? 50 : 120,
                lotSize: stock.market === 'HK' ? 100 : 1,
            };
            this.catalog.set(meta.symbol, meta);
        }
        if (!this.watchlistSymbols.includes(meta.symbol)) {
            this.watchlistSymbols.unshift(meta.symbol);
            this.savePrefs();
        }
        const state = this.simulator.ensureStock(meta);
        void this.syncLiveQuotes();
        this.emit({ type: 'watchlist', data: this.getWatchlist() });
        return state.quote;
    }
    removeFromWatchlist(symbol) {
        const idx = this.watchlistSymbols.indexOf(symbol);
        if (idx === -1)
            return false;
        this.watchlistSymbols.splice(idx, 1);
        const pinIdx = this.pinnedSymbols.indexOf(symbol);
        if (pinIdx >= 0)
            this.pinnedSymbols.splice(pinIdx, 1);
        this.savePrefs();
        this.emit({ type: 'watchlist', data: this.getWatchlist() });
        return true;
    }
    async getKlines(symbol, interval) {
        const meta = this.catalog.get(symbol);
        if (!meta)
            return { bars: [], source: 'simulated' };
        let bars = await this.eastMoney.fetchKlines(meta, interval);
        if (bars && bars.length > 0) {
            return { bars, source: 'eastmoney' };
        }
        bars = await this.yahoo.fetchKlines(meta, interval);
        if (bars && bars.length > 0) {
            return { bars, source: 'yahoo' };
        }
        const quote = this.getQuote(symbol);
        return {
            bars: this.simulator.generateKlines(meta, interval, quote?.price),
            source: 'simulated',
        };
    }
    async getStockDetail(symbol) {
        const meta = this.catalog.get(symbol);
        if (!meta)
            return null;
        const state = this.simulator.ensureStock(meta, this.liveQuotes.get(symbol));
        let cf = this.liveCapitalFlows.get(symbol);
        if (!cf) {
            const fetched = await this.eastMoney.fetchCapitalFlow(meta);
            if (fetched) {
                this.liveCapitalFlows.set(symbol, fetched);
                cf = fetched;
            }
        }
        return {
            quote: state.quote,
            orderBook: state.orderBook,
            ticks: state.ticks,
            capitalFlow: cf || state.capitalFlow,
        };
    }
    async searchStocks(query) {
        const q = query.trim().toLowerCase();
        if (!q)
            return [];
        // Local matches first
        const localMatches = [];
        for (const m of this.catalog.values()) {
            if (m.isIndex)
                continue;
            if (m.symbol.toLowerCase().includes(q) ||
                m.code.toLowerCase().includes(q) ||
                m.name.toLowerCase().includes(q) ||
                m.enName.toLowerCase().includes(q)) {
                localMatches.push({
                    symbol: m.symbol,
                    code: m.code,
                    name: m.name,
                    enName: m.enName,
                    market: m.market,
                    secid: m.secid,
                    yahooSymbol: m.yahooSymbol,
                });
            }
        }
        // Remote EastMoney suggest
        const remote = await this.eastMoney.searchStocks(query);
        const seen = new Set(localMatches.map((r) => r.symbol));
        for (const r of remote) {
            if (!seen.has(r.symbol)) {
                seen.add(r.symbol);
                localMatches.push(r);
            }
        }
        return localMatches.slice(0, 15);
    }
    getMarketStatus() {
        const now = new Date();
        // Convert to HK time (UTC+8)
        const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
        const hkDate = new Date(utcMs + 8 * 3600_000);
        const hkDay = hkDate.getDay();
        const hkMins = hkDate.getHours() * 60 + hkDate.getMinutes();
        // China A-Share time (UTC+8): 09:30-11:30, 13:00-15:00
        let cn = { status: 'closed', label: '已休市' };
        if (hkDay >= 1 && hkDay <= 5) {
            if (hkMins >= 555 && hkMins < 570) {
                cn = { status: 'pre_market', label: '集合竞价' };
            }
            else if ((hkMins >= 570 && hkMins < 690) || (hkMins >= 780 && hkMins < 900)) {
                cn = { status: 'trading', label: '交易中' };
            }
            else if (hkMins >= 690 && hkMins < 780) {
                cn = { status: 'noon_break', label: '午间休市' };
            }
        }
        let hk = { status: 'closed', label: '已休市' };
        if (hkDay >= 1 && hkDay <= 5) {
            if (hkMins >= 540 && hkMins < 570) {
                hk = { status: 'pre_market', label: '竞价时段' };
            }
            else if ((hkMins >= 570 && hkMins < 720) || (hkMins >= 780 && hkMins < 960)) {
                hk = { status: 'trading', label: '交易中' };
            }
            else if (hkMins >= 720 && hkMins < 780) {
                hk = { status: 'noon_break', label: '午间休市' };
            }
        }
        // Approximate US Eastern Time (UTC-5 in winter / UTC-4 in summer)
        const month = now.getUTCMonth() + 1;
        const usOffset = month >= 3 && month <= 10 ? -4 : -5;
        const usDate = new Date(utcMs + usOffset * 3600_000);
        const usDay = usDate.getDay();
        const usMins = usDate.getHours() * 60 + usDate.getMinutes();
        let us = { status: 'closed', label: '已休市' };
        if (usDay >= 1 && usDay <= 5) {
            if (usMins >= 240 && usMins < 570) {
                us = { status: 'pre_market', label: '盘前交易' };
            }
            else if (usMins >= 570 && usMins < 960) {
                us = { status: 'trading', label: '交易中' };
            }
            else if (usMins >= 960 && usMins < 1200) {
                us = { status: 'after_hours', label: '盘后交易' };
            }
        }
        const dataMode = this.liveSuccessCount > 0 ? 'hybrid' : 'simulated';
        return {
            cn,
            hk,
            us,
            serverTime: Date.now(),
            dataMode,
        };
    }
}
