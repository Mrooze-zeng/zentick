import { getValidIntradayTimestamps } from '../utils/tradingSession.js';
function getTickSize(price, market) {
    if (market === 'US' || market === 'CN') {
        return price < 1 ? 0.001 : 0.01;
    }
    // HKEX spread table approximation
    if (price < 0.25)
        return 0.001;
    if (price < 0.5)
        return 0.005;
    if (price < 10)
        return 0.01;
    if (price < 20)
        return 0.02;
    if (price < 100)
        return 0.05;
    if (price < 200)
        return 0.1;
    if (price < 500)
        return 0.2;
    if (price < 1000)
        return 0.5;
    return 1.0;
}
function roundToTick(price, tickSize) {
    const decimals = tickSize < 0.01 ? 3 : tickSize < 0.1 ? 2 : tickSize < 1 ? 1 : 0;
    return Number((Math.round(price / tickSize) * tickSize).toFixed(decimals));
}
function formatTimeHHMMSS(date) {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
}
function formatTimeHHMM(date) {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
}
function seededRand(seed) {
    let s = seed % 2147483647;
    if (s <= 0)
        s += 2147483646;
    return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };
}
function hashSymbol(symbol) {
    let h = 2166136261;
    for (let i = 0; i < symbol.length; i++) {
        h ^= symbol.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
}
export class SimulatorEngine {
    states = new Map();
    tickCounter = 0;
    ensureStock(meta, anchorQuote) {
        const existing = this.states.get(meta.symbol);
        if (existing) {
            if (anchorQuote && anchorQuote.source !== 'simulated') {
                this.syncAnchorQuote(meta, existing, anchorQuote);
            }
            return existing;
        }
        const rng = seededRand(hashSymbol(meta.symbol));
        const base = anchorQuote?.price || meta.basePrice || 100;
        const prevClose = anchorQuote?.prevClose || Number((base * (1 + (rng() - 0.5) * 0.025)).toFixed(2));
        const open = anchorQuote?.open || Number((prevClose * (1 + (rng() - 0.5) * 0.012)).toFixed(2));
        const high = anchorQuote?.high || Math.max(base, open) * (1 + rng() * 0.012);
        const low = anchorQuote?.low || Math.min(base, open) * (1 - rng() * 0.012);
        const change = base - prevClose;
        const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;
        const volume = anchorQuote?.volume || Math.floor((meta.market === 'HK' ? 6e6 : 1.8e7) * (0.4 + rng()));
        const turnover = anchorQuote?.turnover || volume * base;
        const quote = anchorQuote
            ? { ...anchorQuote }
            : {
                symbol: meta.symbol,
                code: meta.code,
                name: meta.name,
                enName: meta.enName,
                market: meta.market,
                currency: meta.currency,
                isIndex: meta.isIndex,
                price: base,
                prevClose,
                open,
                high,
                low,
                change,
                changePct,
                volume,
                turnover,
                amplitude: prevClose > 0 ? ((high - low) / prevClose) * 100 : 0,
                turnoverRate: Number((0.4 + rng() * 2.4).toFixed(2)),
                peRatio: Number((12 + rng() * 32).toFixed(2)),
                marketCap: Math.floor(base * (meta.market === 'HK' ? 3e9 : 6e9) * (0.3 + rng())),
                source: 'simulated',
                updatedAt: Date.now(),
            };
        const orderBook = this.buildOrderBook(meta, quote.price);
        const ticks = this.generateInitialTicks(meta, quote.price);
        const capitalFlow = this.generateInitialCapitalFlow(meta, quote);
        const state = {
            quote,
            orderBook,
            ticks,
            capitalFlow,
            drift: (rng() - 0.48) * 0.0002,
            volatility: meta.isIndex ? 0.0005 : 0.0011,
        };
        this.states.set(meta.symbol, state);
        return state;
    }
    syncAnchorQuote(meta, state, live) {
        state.quote = { ...live };
        state.orderBook = this.buildOrderBook(meta, live.price);
    }
    buildOrderBook(meta, price) {
        const tick = getTickSize(price, meta.market);
        const mid = roundToTick(price, tick);
        const bids = [];
        const asks = [];
        let totalBid = 0;
        let totalAsk = 0;
        for (let i = 0; i < 10; i++) {
            const bidPrice = Math.max(tick, roundToTick(mid - i * tick, tick));
            const askPrice = roundToTick(mid + (i + 1) * tick, tick);
            const lotScale = meta.market === 'HK' ? meta.lotSize : 100;
            const bidLots = Math.floor((8 + Math.random() * 65) * (1 + i * 0.18));
            const askLots = Math.floor((8 + Math.random() * 65) * (1 + i * 0.18));
            const bidVol = bidLots * lotScale;
            const askVol = askLots * lotScale;
            totalBid += bidVol;
            totalAsk += askVol;
            bids.push({
                price: bidPrice,
                volume: bidVol,
                orders: Math.max(1, Math.floor(bidLots / (3 + Math.random() * 6))),
            });
            asks.push({
                price: askPrice,
                volume: askVol,
                orders: Math.max(1, Math.floor(askLots / (3 + Math.random() * 6))),
            });
        }
        const denom = totalBid + totalAsk;
        const bidRatio = denom > 0 ? Number((((totalBid - totalAsk) / denom) * 100).toFixed(2)) : 0;
        return {
            symbol: meta.symbol,
            bids,
            asks,
            bidRatio,
            bidDiff: totalBid - totalAsk,
            updatedAt: Date.now(),
            source: 'simulated',
        };
    }
    generateInitialTicks(meta, price) {
        const ticks = [];
        const now = Date.now();
        const tickSize = getTickSize(price, meta.market);
        let p = price;
        for (let i = 28; i >= 0; i--) {
            const ts = now - i * (1500 + Math.floor(Math.random() * 2500));
            const step = (Math.random() - 0.5) * 2;
            p = Math.max(tickSize, roundToTick(p + Math.round(step) * tickSize, tickSize));
            const isLarge = Math.random() > 0.84;
            const mult = isLarge ? 18 + Math.floor(Math.random() * 60) : 1 + Math.floor(Math.random() * 14);
            const volume = mult * (meta.market === 'HK' ? meta.lotSize : 10);
            const sideRoll = Math.random();
            const side = sideRoll < 0.47 ? 'buy' : sideRoll < 0.92 ? 'sell' : 'neutral';
            ticks.push({
                id: `${meta.symbol}-${++this.tickCounter}`,
                symbol: meta.symbol,
                time: formatTimeHHMMSS(new Date(ts)),
                timestamp: ts,
                price: p,
                volume,
                amount: Number((p * volume).toFixed(2)),
                side,
                isLarge,
            });
        }
        return ticks.reverse();
    }
    generateInitialCapitalFlow(meta, quote) {
        const rng = seededRand(hashSymbol(meta.symbol) + 99);
        const scale = meta.market === 'HK' ? 1.8e7 : 4.5e7;
        const bias = quote.changePct >= 0 ? 0.22 : -0.22;
        const intraday = [];
        const now = Date.now();
        const points = 60;
        let superLargeNet = 0;
        let largeNet = 0;
        let retailNet = 0;
        for (let i = points; i >= 0; i--) {
            const ts = now - i * 60_000;
            superLargeNet += (rng() - 0.5 + bias * 0.4) * scale * 0.08;
            largeNet += (rng() - 0.5 + bias * 0.3) * scale * 0.06;
            retailNet += (rng() - 0.5 - bias * 0.25) * scale * 0.05;
            intraday.push({
                time: formatTimeHHMM(new Date(ts)),
                timestamp: ts,
                mainNet: Math.round(superLargeNet + largeNet),
                superLargeNet: Math.round(superLargeNet),
                largeNet: Math.round(largeNet),
                retailNet: Math.round(retailNet),
            });
        }
        const mediumNet = Math.round(retailNet * 0.55);
        const smallNet = Math.round(retailNet * 0.45);
        const slNet = Math.round(superLargeNet);
        const lgNet = Math.round(largeNet);
        const makePair = (net, floor) => {
            const base = Math.max(Math.abs(net) * 1.45, floor);
            return {
                inVal: Math.round(base + net / 2),
                outVal: Math.round(base - net / 2),
            };
        };
        const sl = makePair(slNet, scale * 0.35);
        const lg = makePair(lgNet, scale * 0.3);
        const md = makePair(mediumNet, scale * 0.22);
        const sm = makePair(smallNet, scale * 0.18);
        const breakdown = {
            superLargeIn: sl.inVal,
            superLargeOut: sl.outVal,
            superLargeNet: slNet,
            largeIn: lg.inVal,
            largeOut: lg.outVal,
            largeNet: lgNet,
            mediumIn: md.inVal,
            mediumOut: md.outVal,
            mediumNet,
            smallIn: sm.inVal,
            smallOut: sm.outVal,
            smallNet,
            mainNet: slNet + lgNet,
            retailNet: mediumNet + smallNet,
            totalNet: slNet + lgNet + mediumNet + smallNet,
        };
        return {
            symbol: meta.symbol,
            currency: meta.currency,
            breakdown,
            intraday,
            updatedAt: Date.now(),
            source: 'simulated',
        };
    }
    /**
     * Advances simulation by one tick for a stock.
     * If `allowPriceMove` is false (e.g. live quote just anchored), only refreshes orderbook micro-depth & ticks.
     */
    step(meta, allowPriceMove) {
        const state = this.ensureStock(meta);
        const q = state.quote;
        const tickSize = getTickSize(q.price, meta.market);
        if (allowPriceMove) {
            const noise = (Math.random() + Math.random() - 1) * state.volatility;
            const meanRevert = ((q.prevClose - q.price) / q.prevClose) * 0.002;
            const rawNext = q.price * (1 + state.drift + noise + meanRevert);
            const nextPrice = Math.max(tickSize, roundToTick(rawNext, tickSize));
            q.price = nextPrice;
            q.high = Math.max(q.high, nextPrice);
            q.low = Math.min(q.low, nextPrice);
            q.change = Number((q.price - q.prevClose).toFixed(4));
            q.changePct = q.prevClose > 0 ? Number(((q.change / q.prevClose) * 100).toFixed(2)) : 0;
            q.amplitude = q.prevClose > 0 ? Number((((q.high - q.low) / q.prevClose) * 100).toFixed(2)) : 0;
            q.updatedAt = Date.now();
        }
        // Generate a realistic trade tick
        let newTick = null;
        if (!meta.isIndex) {
            const isLarge = Math.random() > 0.86;
            const lotMult = isLarge ? 16 + Math.floor(Math.random() * 55) : 1 + Math.floor(Math.random() * 12);
            const volume = lotMult * (meta.market === 'HK' ? meta.lotSize : 10);
            const amount = Number((q.price * volume).toFixed(2));
            const sideBias = q.change >= 0 ? 0.53 : 0.47;
            const r = Math.random();
            const side = r < sideBias ? 'buy' : r < 0.94 ? 'sell' : 'neutral';
            q.volume += volume;
            q.turnover += amount;
            const now = Date.now();
            newTick = {
                id: `${meta.symbol}-${++this.tickCounter}`,
                symbol: meta.symbol,
                time: formatTimeHHMMSS(new Date(now)),
                timestamp: now,
                price: q.price,
                volume,
                amount,
                side,
                isLarge,
            };
            state.ticks.unshift(newTick);
            if (state.ticks.length > 60) {
                state.ticks.length = 60;
            }
            // Update capital flow from this tick
            if (side !== 'neutral') {
                const signed = side === 'buy' ? amount : -amount;
                const b = state.capitalFlow.breakdown;
                const thresholdSuper = meta.market === 'HK' ? 500_000 : 120_000;
                const thresholdLarge = meta.market === 'HK' ? 150_000 : 40_000;
                const thresholdMedium = meta.market === 'HK' ? 40_000 : 10_000;
                if (amount >= thresholdSuper) {
                    if (side === 'buy')
                        b.superLargeIn += amount;
                    else
                        b.superLargeOut += amount;
                    b.superLargeNet += signed;
                }
                else if (amount >= thresholdLarge) {
                    if (side === 'buy')
                        b.largeIn += amount;
                    else
                        b.largeOut += amount;
                    b.largeNet += signed;
                }
                else if (amount >= thresholdMedium) {
                    if (side === 'buy')
                        b.mediumIn += amount;
                    else
                        b.mediumOut += amount;
                    b.mediumNet += signed;
                }
                else {
                    if (side === 'buy')
                        b.smallIn += amount;
                    else
                        b.smallOut += amount;
                    b.smallNet += signed;
                }
                b.mainNet = Math.round(b.superLargeNet + b.largeNet);
                b.retailNet = Math.round(b.mediumNet + b.smallNet);
                b.totalNet = Math.round(b.mainNet + b.retailNet);
                const lastPt = state.capitalFlow.intraday[state.capitalFlow.intraday.length - 1];
                const hhmm = formatTimeHHMM(new Date(now));
                if (lastPt && lastPt.time === hhmm) {
                    lastPt.mainNet = b.mainNet;
                    lastPt.superLargeNet = Math.round(b.superLargeNet);
                    lastPt.largeNet = Math.round(b.largeNet);
                    lastPt.retailNet = b.retailNet;
                    lastPt.timestamp = now;
                }
                else {
                    state.capitalFlow.intraday.push({
                        time: hhmm,
                        timestamp: now,
                        mainNet: b.mainNet,
                        superLargeNet: Math.round(b.superLargeNet),
                        largeNet: Math.round(b.largeNet),
                        retailNet: b.retailNet,
                    });
                    if (state.capitalFlow.intraday.length > 180) {
                        state.capitalFlow.intraday.shift();
                    }
                }
                state.capitalFlow.updatedAt = now;
            }
            // Refresh order book around current price
            state.orderBook = this.buildOrderBook(meta, q.price);
        }
        return {
            quote: state.quote,
            orderBook: state.orderBook,
            tick: newTick,
            capitalFlow: state.capitalFlow,
        };
    }
    generateKlines(meta, interval, anchorPrice) {
        const state = this.ensureStock(meta);
        const endPrice = anchorPrice || state.quote.price;
        const rng = seededRand(hashSymbol(meta.symbol + interval));
        const tickSize = getTickSize(endPrice, meta.market);
        const stepSecMap = {
            intraday: 60,
            '1m': 60,
            '5m': 300,
            '15m': 900,
            '1h': 3600,
            '1D': 86400,
            '1W': 604800,
        };
        const countMap = {
            intraday: 180,
            '1m': 120,
            '5m': 120,
            '15m': 120,
            '1h': 120,
            '1D': 120,
            '1W': 80,
        };
        const volMap = {
            intraday: 0.0018,
            '1m': 0.0018,
            '5m': 0.0038,
            '15m': 0.0065,
            '1h': 0.011,
            '1D': 0.022,
            '1W': 0.045,
        };
        const stepSec = stepSecMap[interval];
        const vol = volMap[interval];
        // For intraday, use strictly valid market trading session timestamps
        const timestamps = interval === 'intraday'
            ? getValidIntradayTimestamps(meta.market)
            : (() => {
                const c = countMap[interval];
                const nowSec = Math.floor(Date.now() / 1000);
                const alignedNow = nowSec - (nowSec % stepSec);
                const arr = [];
                for (let i = 0; i < c; i++) {
                    arr.push(alignedNow - (c - 1 - i) * stepSec);
                }
                return arr;
            })();
        const count = timestamps.length;
        // Generate path backwards from endPrice so the latest bar matches current price
        const closes = new Array(count);
        closes[count - 1] = endPrice;
        for (let i = count - 2; i >= 0; i--) {
            const delta = (rng() - 0.5) * 2 * vol;
            closes[i] = Math.max(tickSize, closes[i + 1] / (1 + delta));
        }
        const bars = [];
        let cumPv = 0;
        let cumVol = 0;
        for (let i = 0; i < count; i++) {
            const time = timestamps[i];
            const open = i === 0 ? closes[0] * (1 + (rng() - 0.5) * vol * 0.5) : closes[i - 1];
            const close = closes[i];
            const wickUp = rng() * vol * 0.65;
            const wickDown = rng() * vol * 0.65;
            const high = Math.max(open, close) * (1 + wickUp);
            const low = Math.max(tickSize, Math.min(open, close) * (1 - wickDown));
            const baseVol = meta.market === 'HK' ? 85_000 : 240_000;
            const volume = Math.floor(baseVol * (0.3 + rng() * 1.8) * (stepSec / 60));
            cumPv += close * volume;
            cumVol += volume;
            bars.push({
                time,
                open: roundToTick(open, tickSize),
                high: roundToTick(high, tickSize),
                low: roundToTick(low, tickSize),
                close: roundToTick(close, tickSize),
                volume,
                vwap: interval === 'intraday' ? roundToTick(cumPv / cumVol, tickSize) : undefined,
            });
        }
        return bars;
    }
    getTicks(symbol) {
        return this.states.get(symbol)?.ticks ?? [];
    }
    getOrderBook(symbol) {
        return this.states.get(symbol)?.orderBook ?? null;
    }
    getCapitalFlow(symbol) {
        return this.states.get(symbol)?.capitalFlow ?? null;
    }
}
