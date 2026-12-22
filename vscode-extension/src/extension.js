'use strict';

const vscode = require('vscode');
const { MarketEngine, getSessionTotalSlots } = require('./marketEngine');
const { getWebviewHtml } = require('./webviewHtml');

const PREFS_KEY = 'zentick.prefs';
const SCHEME_KEY = 'zentick.colorScheme';

function fmtPrice(p, market) {
  if (!Number.isFinite(p)) return '--';
  return market === 'HK' && p < 10 ? p.toFixed(3) : p.toFixed(2);
}

function fmtPct(v) {
  if (!Number.isFinite(v)) return '0.00%';
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
}

function activate(context) {
  const savedPrefs = context.globalState.get(PREFS_KEY);
  const engine = new MarketEngine(savedPrefs);
  let colorScheme = context.globalState.get(SCHEME_KEY) || 'cn';
  let selectedSymbol = engine.getWatchlist()[0]?.symbol || '00700.HK';
  let selectedInterval = 'intraday';
  let tickerIdx = 0;
  let webviewView = null;
  const sparklines = {};

  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'zentick.openPanel';
  context.subscriptions.push(statusBarItem);

  const savePrefs = () => context.globalState.update(PREFS_KEY, engine.exportPrefs());

  const postSnapshot = () => {
    if (!webviewView) return;
    webviewView.webview.postMessage({
      type: 'snapshot',
      indices: engine.getIndices(),
      watchlist: engine.getWatchlist(),
      cnOverview: engine.getChinaOverview(),
      colorScheme,
      sparklines,
    });
  };

  const updateStatusBar = () => {
    const cfg = vscode.workspace.getConfiguration('zentick');
    if (!cfg.get('showStatusBar', true)) {
      statusBarItem.hide();
      return;
    }
    const wl = engine.getWatchlist();
    const pinned = wl.filter((q) => q.pinned);
    const pool = pinned.length > 0 ? pinned : wl;
    if (pool.length === 0) {
      statusBarItem.text = '$(graph-line) ZenTick';
      statusBarItem.show();
      return;
    }
    const cur = pool[tickerIdx % pool.length];
    const arrow = cur.changePct > 0 ? '▲' : cur.changePct < 0 ? '▼' : '•';
    statusBarItem.text = `$(graph-line) ${cur.name} ${fmtPrice(cur.price, cur.market)} ${arrow}${fmtPct(cur.changePct)}`;

    const md = new vscode.MarkdownString('', true);
    md.isTrusted = true;
    const cnIdx = engine.getIndices().filter((i) => i.market === 'CN');
    md.appendMarkdown(`**ZenTick 实时行情** · ${colorScheme === 'cn' ? '红涨绿跌' : '绿涨红跌'}\n\n`);
    if (cnIdx.length > 0) {
      md.appendMarkdown(
        cnIdx
          .map((i) => `**${i.name}** \`${fmtPrice(i.price, i.market)}\` (${fmtPct(i.changePct)})`)
          .join('  |  ') + '\n\n'
      );
    }
    md.appendMarkdown('| 股票 | 最新价 | 涨跌幅 |\n| :--- | ---: | ---: |\n');
    for (const q of wl.slice(0, 12)) {
      const star = q.pinned ? '★ ' : '';
      md.appendMarkdown(`| ${star}${q.name} (${q.code}) | \`${fmtPrice(q.price, q.market)}\` | \`${fmtPct(q.changePct)}\` |\n`);
    }
    md.appendMarkdown('\n点击打开 ZenTick 侧边栏走势与盘口');
    statusBarItem.tooltip = md;
    statusBarItem.show();
  };

  const refreshChart = async (symbol, interval) => {
    selectedSymbol = symbol;
    selectedInterval = interval;
    const res = await engine.fetchKlines(symbol, interval);
    if (webviewView) {
      webviewView.webview.postMessage({
        type: 'chart',
        symbol,
        interval,
        bars: res.bars,
        source: res.source,
      });
    }
  };

  const downsampleMinMax = (rawBars, buckets = 16) => {
    const byTime = new Map();
    for (const b of rawBars) {
      if (Number.isFinite(b.time) && Number.isFinite(b.close) && b.close > 0) {
        byTime.set(b.time, b);
      }
    }
    const bars = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
    if (bars.length <= buckets * 2) return bars.map((b) => b.close);
    const out = [bars[0].close];
    const inner = bars.length - 2;
    const size = inner / buckets;
    for (let b = 0; b < buckets; b++) {
      const start = 1 + Math.floor(b * size);
      const end = Math.min(bars.length - 1, 1 + Math.floor((b + 1) * size));
      if (start >= end) continue;
      let minIdx = start;
      let maxIdx = start;
      for (let i = start + 1; i < end; i++) {
        if (bars[i].close < bars[minIdx].close) minIdx = i;
        if (bars[i].close > bars[maxIdx].close) maxIdx = i;
      }
      if (minIdx === maxIdx) out.push(bars[minIdx].close);
      else if (minIdx < maxIdx) out.push(bars[minIdx].close, bars[maxIdx].close);
      else out.push(bars[maxIdx].close, bars[minIdx].close);
    }
    out.push(bars[bars.length - 1].close);
    return out;
  };

  const refreshSparklines = async () => {
    const wl = engine.getWatchlist();
    for (let i = 0; i < wl.length; i += 3) {
      const batch = wl.slice(i, i + 3);
      await Promise.all(
        batch.map(async (q) => {
          const res = await engine.fetchKlines(q.symbol, 'intraday');
          if (res.source !== 'simulated' && res.bars && res.bars.length >= 2) {
            const totalSlots = getSessionTotalSlots(q.market);
            sparklines[q.symbol] = {
              prices: downsampleMinMax(res.bars, 16),
              progress: Math.max(0.08, Math.min(1, res.bars.length / totalSlots)),
            };
          }
        })
      );
    }
    postSnapshot();
  };

  let syncing = false;
  const syncQuotes = async () => {
    if (syncing) return;
    syncing = true;
    try {
      await engine.syncAll();
      updateStatusBar();
      postSnapshot();
      if (webviewView && webviewView.visible) {
        void refreshChart(selectedSymbol, selectedInterval);
      }
    } finally {
      syncing = false;
    }
  };

  // Sidebar Webview Provider
  const provider = {
    resolveWebviewView(view) {
      webviewView = view;
      view.webview.options = { enableScripts: true };
      view.webview.html = getWebviewHtml();

      view.onDidDispose(() => {
        webviewView = null;
      });

      view.webview.onDidReceiveMessage(async (msg) => {
        if (msg.type === 'ready') {
          postSnapshot();
          void refreshChart(selectedSymbol, selectedInterval);
          void refreshSparklines();
        } else if (msg.type === 'refresh') {
          await syncQuotes();
          await refreshChart(selectedSymbol, selectedInterval);
        } else if (msg.type === 'toggleColorScheme') {
          colorScheme = colorScheme === 'cn' ? 'us' : 'cn';
          await context.globalState.update(SCHEME_KEY, colorScheme);
          updateStatusBar();
          postSnapshot();
        } else if (msg.type === 'selectChart') {
          await refreshChart(msg.symbol, msg.interval || 'intraday');
        } else if (msg.type === 'search') {
          const results = await engine.searchStocks(msg.query);
          view.webview.postMessage({ type: 'searchResults', results });
        } else if (msg.type === 'addStock' && msg.stock) {
          await engine.addStock(msg.stock);
          await savePrefs();
          updateStatusBar();
          postSnapshot();
          await refreshChart(msg.stock.symbol, selectedInterval);
          void refreshSparklines();
        } else if (msg.type === 'removeStock' && msg.symbol) {
          engine.removeStock(msg.symbol);
          await savePrefs();
          updateStatusBar();
          postSnapshot();
        } else if (msg.type === 'togglePin' && msg.symbol) {
          engine.togglePin(msg.symbol);
          await savePrefs();
          updateStatusBar();
          postSnapshot();
        }
      });
    },
  };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('zentick.marketView', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('zentick.openPanel', async () => {
      await vscode.commands.executeCommand('workbench.view.extension.zentick-sidebar');
    }),
    vscode.commands.registerCommand('zentick.toggleColorScheme', async () => {
      colorScheme = colorScheme === 'cn' ? 'us' : 'cn';
      await context.globalState.update(SCHEME_KEY, colorScheme);
      updateStatusBar();
      postSnapshot();
    }),
    vscode.commands.registerCommand('zentick.toggleStatusBar', async () => {
      const cfg = vscode.workspace.getConfiguration('zentick');
      const cur = cfg.get('showStatusBar', true);
      await cfg.update('showStatusBar', !cur, vscode.ConfigurationTarget.Global);
      updateStatusBar();
    }),
    vscode.commands.registerCommand('zentick.refreshNow', async () => {
      await syncQuotes();
      await refreshChart(selectedSymbol, selectedInterval);
    }),
    vscode.commands.registerCommand('zentick.addStock', async () => {
      const qp = vscode.window.createQuickPick();
      qp.placeholder = '输入港股 / 美股 / A 股代码或名称 (如 NVDA / 00625 / 600519)';
      let timer = null;
      qp.onDidChangeValue((val) => {
        clearTimeout(timer);
        if (!val.trim()) {
          qp.items = [];
          return;
        }
        qp.busy = true;
        timer = setTimeout(async () => {
          const results = await engine.searchStocks(val);
          qp.items = results.map((r) => ({
            label: `${r.name} (${r.code})`,
            description: r.market === 'CN' ? 'A股' : r.market === 'HK' ? '港股' : '美股',
            detail: r.symbol,
            stock: r,
          }));
          qp.busy = false;
        }, 250);
      });
      qp.onDidAccept(async () => {
        const picked = qp.selectedItems[0];
        qp.hide();
        if (picked && picked.stock) {
          await engine.addStock(picked.stock);
          await savePrefs();
          updateStatusBar();
          postSnapshot();
          vscode.window.showInformationMessage(`ZenTick: 已添加 ${picked.stock.name} (${picked.stock.symbol}) 到自选`);
        }
      });
      qp.onDidHide(() => qp.dispose());
      qp.show();
    })
  );

  // Timers
  const cfg = vscode.workspace.getConfiguration('zentick');
  const refreshMs = Math.max(3, cfg.get('refreshIntervalSec', 8)) * 1000;
  const rotateMs = Math.max(2, cfg.get('tickerRotateSec', 3)) * 1000;

  updateStatusBar();
  void syncQuotes();

  const syncTimer = setInterval(() => void syncQuotes(), refreshMs);
  const rotateTimer = setInterval(() => {
    tickerIdx++;
    updateStatusBar();
  }, rotateMs);
  const sparkTimer = setInterval(() => {
    if (webviewView && webviewView.visible) void refreshSparklines();
  }, 60_000);

  context.subscriptions.push({
    dispose: () => {
      clearInterval(syncTimer);
      clearInterval(rotateTimer);
      clearInterval(sparkTimer);
    },
  });
}

function deactivate() {}

module.exports = { activate, deactivate };
