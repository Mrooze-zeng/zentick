import { isValidTradingMinute } from '../utils/tradingSession.js';
const REQUEST_TIMEOUT_MS = 4500;
async function fetchJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            },
        });
        if (!res.ok)
            return null;
        return (await res.json());
    }
    catch {
        return null;
    }
    finally {
        clearTimeout(timer);
    }
}
export class YahooProvider {
    name = 'yahoo';
    async fetchQuote(meta) {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(meta.yahooSymbol)}?interval=1m&range=1d`;
        const json = await fetchJson(url);
        const result = json?.chart?.result?.[0];
        const m = result?.meta;
        if (!m || typeof m.regularMarketPrice !== 'number' || m.regularMarketPrice <= 0)
            return null;
        const price = m.regularMarketPrice;
        const prevClose = m.chartPreviousClose || m.previousClose || price;
        const open = m.regularMarketOpen || prevClose;
        const high = m.regularMarketDayHigh || Math.max(price, open);
        const low = m.regularMarketDayLow || Math.min(price, open);
        const volume = m.regularMarketVolume || 0;
        const change = price - prevClose;
        const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;
        const amplitude = prevClose > 0 ? ((high - low) / prevClose) * 100 : 0;
        return {
            symbol: meta.symbol,
            code: meta.code,
            name: meta.name,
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
            volume,
            turnover: volume * price,
            amplitude,
            turnoverRate: 0,
            peRatio: 0,
            marketCap: 0,
            source: 'yahoo',
            updatedAt: Date.now(),
        };
    }
    async fetchKlines(meta, interval) {
        const configMap = {
            intraday: { interval: '1m', range: '1d' },
            '1m': { interval: '1m', range: '1d' },
            '5m': { interval: '5m', range: '5d' },
            '15m': { interval: '15m', range: '5d' },
            '1h': { interval: '60m', range: '1mo' },
            '1D': { interval: '1d', range: '6mo' },
            '1W': { interval: '1wk', range: '2y' },
        };
        const cfg = configMap[interval];
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(meta.yahooSymbol)}?interval=${cfg.interval}&range=${cfg.range}`;
        const json = await fetchJson(url);
        const result = json?.chart?.result?.[0];
        const timestamps = result?.timestamp;
        const quote = result?.indicators?.quote?.[0];
        if (!timestamps || !quote || timestamps.length === 0)
            return null;
        const bars = [];
        let cumPv = 0;
        let cumVol = 0;
        for (let i = 0; i < timestamps.length; i++) {
            const open = quote.open?.[i];
            const high = quote.high?.[i];
            const low = quote.low?.[i];
            const close = quote.close?.[i];
            const volume = quote.volume?.[i] ?? 0;
            if (typeof open !== 'number' ||
                typeof high !== 'number' ||
                typeof low !== 'number' ||
                typeof close !== 'number') {
                continue;
            }
            if (interval === 'intraday' && !isValidTradingMinute(timestamps[i], meta.market)) {
                continue;
            }
            cumPv += close * Math.max(volume, 1);
            cumVol += Math.max(volume, 1);
            bars.push({
                time: timestamps[i],
                open,
                high,
                low,
                close,
                volume,
                vwap: interval === 'intraday' ? cumPv / cumVol : undefined,
            });
        }
        return bars.length > 0 ? bars : null;
    }
}
