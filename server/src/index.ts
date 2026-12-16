import cors from 'cors';
import express from 'express';
import http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { HybridMarketService } from './providers/HybridMarketService.js';
import { KlineInterval, SearchResult } from './types.js';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';

const app = express();
app.use(cors());
app.use(express.json());

const market = new HybridMarketService();
market.start();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, status: market.getMarketStatus() });
});

app.get('/api/indices', (_req, res) => {
  res.json({ indices: market.getIndices() });
});

app.get('/api/cn/overview', (_req, res) => {
  res.json({ overview: market.getChinaOverview() });
});

app.get('/api/watchlist', (_req, res) => {
  res.json({ watchlist: market.getWatchlist() });
});

app.post('/api/watchlist', (req, res) => {
  const body = req.body as Partial<SearchResult>;
  if (!body.symbol || !body.code || !body.name || !body.market) {
    res.status(400).json({ error: 'Invalid stock payload' });
    return;
  }
  const quote = market.addToWatchlist({
    symbol: body.symbol,
    code: body.code,
    name: body.name,
    enName: body.enName || body.code,
    market: body.market,
    secid: body.secid || (body.market === 'HK' ? `116.${body.code}` : `105.${body.code}`),
    yahooSymbol:
      body.yahooSymbol ||
      (body.market === 'HK' ? `${body.code.replace(/^0/, '')}.HK` : body.code),
  });
  res.json({ quote, watchlist: market.getWatchlist() });
});

app.delete('/api/watchlist/:symbol', (req, res) => {
  const ok = market.removeFromWatchlist(decodeURIComponent(req.params.symbol));
  res.json({ ok, watchlist: market.getWatchlist() });
});

app.post('/api/watchlist/:symbol/pin', (req, res) => {
  const symbol = decodeURIComponent(req.params.symbol);
  const result = market.togglePin(symbol);
  res.json(result);
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '');
  const results = await market.searchStocks(q);
  res.json({ results });
});

app.get('/api/stock/:symbol/detail', async (req, res) => {
  const symbol = decodeURIComponent(req.params.symbol);
  const detail = await market.getStockDetail(symbol);
  if (!detail) {
    res.status(404).json({ error: 'Stock not found' });
    return;
  }
  res.json(detail);
});

app.get('/api/stock/:symbol/klines', async (req, res) => {
  const symbol = decodeURIComponent(req.params.symbol);
  const interval = (String(req.query.interval || 'intraday') as KlineInterval);
  const allowed: KlineInterval[] = ['intraday', '1m', '5m', '15m', '1h', '1D', '1W'];
  const validInterval = allowed.includes(interval) ? interval : 'intraday';
  const result = await market.getKlines(symbol, validInterval);
  res.json({ symbol, interval: validInterval, ...result });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface ClientState {
  ws: WebSocket;
  selectedSymbol: string;
}

const clients = new Set<ClientState>();

function recomputeActiveSymbols() {
  const syms = Array.from(clients).map((c) => c.selectedSymbol).filter(Boolean);
  market.setActiveSymbols(syms);
}

market.subscribe((event) => {
  const payload = JSON.stringify(event);
  for (const client of clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (event.type === 'detail' && event.symbol !== client.selectedSymbol) continue;
    client.ws.send(payload);
  }
});

wss.on('connection', (ws) => {
  const client: ClientState = { ws, selectedSymbol: '00700.HK' };
  clients.add(client);
  recomputeActiveSymbols();

  // Send initial snapshot
  ws.send(
    JSON.stringify({
      type: 'snapshot',
      indices: market.getIndices(),
      watchlist: market.getWatchlist(),
      cnOverview: market.getChinaOverview(),
      status: market.getMarketStatus(),
    })
  );

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as { type?: string; symbol?: string };
      if (msg.type === 'subscribe' && msg.symbol) {
        client.selectedSymbol = msg.symbol;
        recomputeActiveSymbols();
      }
    } catch {
      // ignore malformed messages
    }
  });

  ws.on('close', () => {
    clients.delete(client);
    recomputeActiveSymbols();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[StockApp Server] Listening on http://${HOST}:${PORT} (WS: ws://${HOST}:${PORT}/ws)`);
});
