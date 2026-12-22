'use strict';

function getWebviewHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>ZenTick</title>
<style>
  :root {
    --bg: #0b0e14;
    --panel: #101520;
    --card: #121928;
    --border: rgba(51, 65, 85, 0.55);
    --text: #e2e8f0;
    --muted: #94a3b8;
    --dim: #64748b;
    --sky: #38bdf8;
    --amber: #f59e0b;
    --up: #f43f5e;
    --down: #10b981;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    height: 100%;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    font-size: 12px;
    overflow: hidden;
    user-select: none;
  }
  .app { display: flex; flex-direction: column; height: 100vh; }
  .num { font-variant-numeric: tabular-nums; }
  .topbar {
    display: flex; align-items: center; justify-content: space-between;
    padding: 8px 10px; background: var(--panel); border-bottom: 1px solid var(--border); gap: 6px;
  }
  .brand { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 12px; }
  .dot { width: 7px; height: 7px; border-radius: 99px; background: #34d399; }
  .actions { display: flex; align-items: center; gap: 4px; }
  .btn {
    border: 1px solid var(--border); background: var(--card); color: var(--text);
    border-radius: 5px; padding: 3px 7px; font-size: 10px; cursor: pointer;
  }
  .btn:hover { background: #1e293b; border-color: rgba(56, 189, 248, 0.5); }
  .btn.active { background: rgba(56, 189, 248, 0.18); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.45); font-weight: 600; }

  .indices {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px;
    padding: 7px 10px; background: #0d121c; border-bottom: 1px solid var(--border);
  }
  .idx-card {
    background: var(--panel); border: 1px solid var(--border); border-radius: 6px;
    padding: 5px 6px; cursor: pointer;
  }
  .idx-card:hover { border-color: rgba(56, 189, 248, 0.45); }
  .idx-name { font-size: 10px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .idx-price { font-size: 11px; font-weight: 700; margin-top: 2px; }
  .idx-pct { font-size: 10px; font-weight: 600; }

  .breadth {
    padding: 6px 10px 7px; background: #0d121c; border-bottom: 1px solid var(--border);
  }
  .breadth-head { display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 4px; }
  .breadth-bar { display: flex; height: 5px; border-radius: 99px; overflow: hidden; background: #1e293b; margin-bottom: 6px; }
  .buckets { display: grid; grid-template-columns: repeat(9, 1fr); gap: 2px; align-items: end; height: 58px; }
  .bucket { display: flex; flex-direction: column; align-items: center; justify-content: end; height: 100%; }
  .bucket-cnt { font-size: 8px; margin-bottom: 2px; }
  .bucket-col { width: 100%; max-width: 18px; border-radius: 2px 2px 0 0; min-height: 3px; }
  .bucket-lbl { font-size: 8px; color: var(--dim); margin-top: 2px; white-space: nowrap; }

  .focus {
    padding: 8px 10px; background: var(--panel); border-bottom: 1px solid var(--border);
  }
  .focus-head { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
  .focus-title { font-weight: 700; font-size: 13px; }
  .focus-code { font-size: 10px; color: var(--muted); margin-left: 4px; }
  .focus-price { font-weight: 700; font-size: 15px; }
  .focus-pct { font-weight: 600; font-size: 11px; margin-left: 4px; }
  .chart-box {
    margin-top: 6px; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; padding: 6px 7px 4px;
  }
  .chart-bar { display: flex; justify-content: space-between; align-items: center; gap: 4px; margin-bottom: 4px; }
  .chart-hl { display: flex; gap: 8px; font-size: 10px; color: var(--muted); }
  .chart-svg { width: 100%; height: 84px; display: block; overflow: visible; }

  .wl-tools {
    display: flex; align-items: center; justify-content: space-between;
    padding: 6px 10px; border-bottom: 1px solid var(--border); background: #0d121c; gap: 4px;
  }
  .tabs { display: flex; gap: 3px; }
  .search-box { padding: 6px 10px; background: var(--bg); border-bottom: 1px solid var(--border); }
  .search-input {
    width: 100%; background: var(--panel); border: 1px solid rgba(56, 189, 248, 0.45);
    color: var(--text); border-radius: 5px; padding: 5px 8px; font-size: 11px; outline: none;
  }
  .search-res { max-height: 140px; overflow-y: auto; margin-top: 5px; border: 1px solid var(--border); border-radius: 5px; }
  .search-item {
    display: flex; justify-content: space-between; align-items: center;
    padding: 5px 8px; cursor: pointer; border-bottom: 1px solid rgba(51, 65, 85, 0.3);
  }
  .search-item:hover { background: #1e293b; }

  .wl-list { flex: 1; overflow-y: auto; }
  .wl-row {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    padding: 7px 10px; border-bottom: 1px solid rgba(51, 65, 85, 0.35); cursor: pointer;
  }
  .wl-row:hover { background: rgba(30, 41, 59, 0.55); }
  .wl-row.active { background: rgba(56, 189, 248, 0.12); border-left: 2px solid var(--sky); padding-left: 8px; }
  .wl-left { display: flex; align-items: center; gap: 5px; min-width: 0; flex: 1; }
  .pin-btn, .del-btn {
    background: none; border: none; color: var(--dim); cursor: pointer; font-size: 11px; padding: 1px 2px;
  }
  .pin-btn.pinned { color: var(--amber); }
  .del-btn:hover { color: #f43f5e; }
  .mkt-tag { font-size: 9px; padding: 1px 4px; border-radius: 3px; font-weight: 600; flex-shrink: 0; }
  .mkt-HK { background: rgba(6, 182, 212, 0.16); color: #67e8f9; }
  .mkt-US { background: rgba(99, 102, 241, 0.18); color: #a5b4fc; }
  .mkt-CN { background: rgba(245, 158, 11, 0.18); color: #fcd34d; }
  .wl-name { font-size: 11.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .wl-code { font-size: 10px; color: var(--dim); }
  .wl-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .wl-price { font-size: 11.5px; font-weight: 700; text-align: right; min-width: 48px; }
  .wl-pct { font-size: 10.5px; font-weight: 600; padding: 2px 5px; border-radius: 4px; min-width: 54px; text-align: right; }
</style>
</head>
<body>
<div class="app" id="app"></div>
<script>
const vscode = acquireVsCodeApi();
let state = {
  indices: [],
  watchlist: [],
  cnOverview: null,
  selectedSymbol: '00700.HK',
  interval: 'intraday',
  chartBars: [],
  sparklines: {},
  colorScheme: 'cn',
  marketTab: 'ALL',
  searchOpen: false,
  searchQuery: '',
  searchResults: [],
};

function getColors() {
  return state.colorScheme === 'cn'
    ? { up: '#f43f5e', down: '#10b981', upBg: 'rgba(244,63,94,0.16)', downBg: 'rgba(16,185,129,0.16)' }
    : { up: '#10b981', down: '#f43f5e', upBg: 'rgba(16,185,129,0.16)', downBg: 'rgba(244,63,94,0.16)' };
}

function fmtPrice(p, mkt) {
  if (!Number.isFinite(p)) return '--';
  if (mkt === 'HK' && p < 10) return p.toFixed(3);
  return p.toFixed(2);
}

function fmtPct(v) {
  if (!Number.isFinite(v)) return '0.00%';
  return (v > 0 ? '+' : '') + v.toFixed(2) + '%';
}

function colorOf(v) {
  const c = getColors();
  if (v > 0) return c.up;
  if (v < 0) return c.down;
  return '#94a3b8';
}

function getSessionMeta(market) {
  if (market === 'CN') return { totalSlots: 241, labels: ['09:30', '11:30/13:00', '15:00'] };
  if (market === 'HK') return { totalSlots: 331, labels: ['09:30', '12:00/13:00', '16:00'] };
  return { totalSlots: 391, labels: ['09:30', '12:45', '16:00 ET'] };
}

function fmtTime(unixSec, market, isDaily) {
  const tz = market === 'US' ? 'America/New_York' : 'Asia/Shanghai';
  const d = new Date(unixSec * 1000);
  if (isDaily) {
    return new Intl.DateTimeFormat('zh-CN', { timeZone: tz, month: '2-digit', day: '2-digit' }).format(d).replace('/', '-');
  }
  return new Intl.DateTimeFormat('zh-CN', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

function renderSparklineSvg(q, series) {
  const c = getColors();
  const stroke = q.changePct >= 0 ? c.up : c.down;
  const w = 44, h = 18;
  const arr = Array.isArray(series) ? series : series && Array.isArray(series.prices) ? series.prices : null;
  const progress = series && typeof series.progress === 'number' ? series.progress : 1;
  if (!arr || arr.length < 2) {
    const midY = (h / 2).toFixed(1);
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<line x1="0" x2="' + w + '" y1="' + midY + '" y2="' + midY + '" stroke="#475569" stroke-width="0.7" stroke-dasharray="2 2" opacity="0.7"/>' +
      '<circle cx="' + (w / 2) + '" cy="' + midY + '" r="1.4" fill="#64748b" opacity="0.7"/>' +
      '</svg>';
  }
  const pts = progress < 1 && q.price > 0 ? [...arr.slice(0, -1), q.price] : arr;
  const ref = q.prevClose > 0 ? q.prevClose : pts[0];
  let minP = Math.min(...pts, ref), maxP = Math.max(...pts, ref);
  if (maxP - minP < 1e-6) { minP -= 0.01; maxP += 0.01; }
  const drawW = (w - 2) * Math.max(0.08, Math.min(1, progress));
  const toX = (i) => 1 + (i / Math.max(pts.length - 1, 1)) * drawW;
  const toY = (p) => 2 + ((maxP - p) / (maxP - minP)) * (h - 4);
  const d = pts.map((p, i) => (i === 0 ? 'M' : 'L') + toX(i).toFixed(1) + ',' + toY(p).toFixed(1)).join(' ');
  const refY = toY(ref).toFixed(1);
  return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
    '<line x1="0" x2="' + w + '" y1="' + refY + '" y2="' + refY + '" stroke="#475569" stroke-width="0.7" stroke-dasharray="2 2"/>' +
    '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';
}

function renderMainChart(q, rawBars) {
  const c = getColors();
  if (!rawBars || rawBars.length < 2) {
    return '<div style="height:98px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:11px;">加载走势图...</div>';
  }
  const byTime = new Map();
  for (const b of rawBars) {
    if (Number.isFinite(b.time) && Number.isFinite(b.close) && b.close > 0) byTime.set(b.time, b);
  }
  const bars = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  if (bars.length < 2) {
    return '<div style="height:98px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:11px;">加载走势图...</div>';
  }
  const market = q ? q.market : 'HK';
  const session = getSessionMeta(market);
  const isIntraday = state.interval === 'intraday';
  const w = 320, h = 84, px = 2, py = 6;
  const closes = bars.map((b) => b.close);
  const vwaps = isIntraday ? bars.map((b) => b.vwap).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0) : [];
  const prev = q && q.prevClose > 0 ? q.prevClose : closes[0];
  const all = isIntraday ? [...closes, ...vwaps, prev] : closes;
  const minP = Math.min(...all), maxP = Math.max(...all);
  const span = Math.max(maxP - minP, maxP * 0.002, 0.01);
  const denom = isIntraday ? Math.max(session.totalSlots - 1, bars.length - 1, 1) : Math.max(bars.length - 1, 1);
  const toX = (i) => px + (i / denom) * (w - px * 2);
  const toY = (p) => py + ((maxP - p) / span) * (h - py * 2);
  const stroke = (q ? q.changePct : closes[closes.length - 1] - closes[0]) >= 0 ? c.up : c.down;
  const line = closes.map((p, i) => (i === 0 ? 'M' : 'L') + toX(i).toFixed(1) + ',' + toY(p).toFixed(1)).join(' ');
  const area = line + ' L' + toX(closes.length - 1).toFixed(1) + ',' + (h - py) + ' L' + toX(0).toFixed(1) + ',' + (h - py) + ' Z';
  const refLine = isIntraday
    ? '<line x1="0" x2="' + w + '" y1="' + toY(prev).toFixed(1) + '" y2="' + toY(prev).toFixed(1) + '" stroke="#475569" stroke-width="1" stroke-dasharray="3 3"/>'
    : '';
  const vwapLine = isIntraday && vwaps.length === bars.length
    ? '<path d="' + bars.map((b, i) => (i === 0 ? 'M' : 'L') + toX(i).toFixed(1) + ',' + toY(b.vwap).toFixed(1)).join(' ') + '" fill="none" stroke="#f59e0b" stroke-width="1.1" stroke-dasharray="3 2" vector-effect="non-scaling-stroke"/>'
    : '';
  const labels = isIntraday
    ? session.labels
    : [fmtTime(bars[0].time, market, state.interval === '1D'), fmtTime(bars[Math.floor(bars.length / 2)].time, market, state.interval === '1D'), fmtTime(bars[bars.length - 1].time, market, state.interval === '1D')];
  return '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
    '<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + stroke + '" stop-opacity="0.28"/><stop offset="100%" stop-color="' + stroke + '" stop-opacity="0.01"/></linearGradient></defs>' +
    refLine +
    '<path d="' + area + '" fill="url(#cg)"/>' +
    '<path d="' + line + '" fill="none" stroke="' + stroke + '" stroke-width="1.6" vector-effect="non-scaling-stroke"/>' +
    vwapLine +
    '</svg>' +
    '<div class="num" style="display:flex;justify-content:space-between;font-size:9px;color:#64748b;margin-top:2px;">' +
    labels.map((l) => '<span>' + l + '</span>').join('') +
    '</div>';
}

function render() {
  const c = getColors();
  const cnIdx = state.indices.filter((i) => i.market === 'CN');
  const allQuotes = [...state.indices, ...state.watchlist];
  const focused = allQuotes.find((q) => q.symbol === state.selectedSymbol) || state.watchlist[0] || null;
  const filtered = state.marketTab === 'ALL'
    ? state.watchlist
    : state.watchlist.filter((q) => q.market === state.marketTab);

  let breadthHtml = '';
  if (state.cnOverview) {
    const ov = state.cnOverview;
    const tot = Math.max(1, ov.upCount + ov.flatCount + ov.downCount);
    const maxB = Math.max(1, ...ov.buckets.map((b) => b.count || 0));
    breadthHtml =
      '<div class="breadth">' +
        '<div class="breadth-head num">' +
          '<span style="font-weight:600">A股涨跌分布</span>' +
          '<span><span style="color:' + c.up + '">涨 ' + ov.upCount + '</span> · <span style="color:#94a3b8">平 ' + ov.flatCount + '</span> · <span style="color:' + c.down + '">跌 ' + ov.downCount + '</span></span>' +
        '</div>' +
        '<div class="breadth-bar">' +
          '<div style="width:' + (ov.downCount / tot * 100).toFixed(1) + '%;background:' + c.down + '"></div>' +
          '<div style="width:' + (ov.flatCount / tot * 100).toFixed(1) + '%;background:#64748b"></div>' +
          '<div style="width:' + (ov.upCount / tot * 100).toFixed(1) + '%;background:' + c.up + '"></div>' +
        '</div>' +
        '<div class="buckets num">' +
          ov.buckets.map((b) => {
            const col = b.direction === 'up' ? c.up : b.direction === 'down' ? c.down : '#64748b';
            const bh = Math.max(3, Math.round((b.count / maxB) * 32));
            return '<div class="bucket"><span class="bucket-cnt" style="color:' + col + '">' + b.count + '</span><div class="bucket-col" style="height:' + bh + 'px;background:' + col + '"></div><span class="bucket-lbl">' + b.label + '</span></div>';
          }).join('') +
        '</div>' +
      '</div>';
  }

  let focusHtml = '';
  if (focused) {
    const fc = colorOf(focused.changePct);
    const hiCls = colorOf(focused.high - focused.prevClose);
    const loCls = colorOf(focused.low - focused.prevClose);
    focusHtml =
      '<div class="focus">' +
        '<div class="focus-head num">' +
          '<div><span class="focus-title">' + focused.name + '</span><span class="focus-code">' + focused.code + '</span></div>' +
          '<div><span class="focus-price" style="color:' + fc + '">' + fmtPrice(focused.price, focused.market) + '</span><span class="focus-pct" style="color:' + fc + '">' + fmtPct(focused.changePct) + '</span></div>' +
        '</div>' +
        '<div class="chart-box">' +
          '<div class="chart-bar">' +
            '<div class="tabs">' +
              [['intraday', '分时'], ['5m', '5分'], ['1D', '日K']].map(([k, lbl]) =>
                '<button class="btn ' + (state.interval === k ? 'active' : '') + '" data-iv="' + k + '">' + lbl + '</button>'
              ).join('') +
            '</div>' +
            '<div class="chart-hl num">' +
              '<span>高 <b style="color:' + hiCls + '">' + fmtPrice(focused.high, focused.market) + '</b></span>' +
              '<span>低 <b style="color:' + loCls + '">' + fmtPrice(focused.low, focused.market) + '</b></span>' +
            '</div>' +
          '</div>' +
          renderMainChart(focused, state.chartBars) +
        '</div>' +
      '</div>';
  }

  const searchHtml = state.searchOpen
    ? '<div class="search-box">' +
        '<input id="searchInput" class="search-input" placeholder="输入港/美/A股代码或名称 (如 NVDA / 00625 / 600519)" value="' + (state.searchQuery || '').replace(/"/g, '&quot;') + '"/>' +
        (state.searchResults.length > 0
          ? '<div class="search-res">' + state.searchResults.map((r, i) =>
              '<div class="search-item" data-add-idx="' + i + '">' +
                '<span><span class="mkt-tag mkt-' + r.market + '">' + (r.market === 'CN' ? 'A' : r.market) + '</span> ' + r.name + ' <span class="wl-code">' + r.code + '</span></span>' +
                '<span style="color:#38bdf8;font-size:10px;font-weight:600">+ 添加</span>' +
              '</div>'
            ).join('') + '</div>'
          : '') +
      '</div>'
    : '';

  document.getElementById('app').innerHTML =
    '<div class="topbar">' +
      '<div class="brand"><span class="dot"></span><span>ZenTick</span></div>' +
      '<div class="actions">' +
        '<button class="btn" id="btnColor">' + (state.colorScheme === 'cn' ? '红涨' : '绿涨') + '</button>' +
        '<button class="btn" id="btnRefresh">刷新</button>' +
      '</div>' +
    '</div>' +
    '<div class="indices num">' +
      cnIdx.map((idx) => {
        const ic = colorOf(idx.changePct);
        return '<div class="idx-card" data-sym="' + idx.symbol + '">' +
          '<div class="idx-name">' + idx.name + '</div>' +
          '<div class="idx-price" style="color:' + ic + '">' + fmtPrice(idx.price, idx.market) + '</div>' +
          '<div class="idx-pct" style="color:' + ic + '">' + fmtPct(idx.changePct) + '</div>' +
        '</div>';
      }).join('') +
    '</div>' +
    breadthHtml +
    focusHtml +
    '<div class="wl-tools">' +
      '<div class="tabs">' +
        [['ALL', '全部'], ['HK', '港股'], ['US', '美股'], ['CN', 'A股']].map(([k, lbl]) =>
          '<button class="btn ' + (state.marketTab === k ? 'active' : '') + '" data-tab="' + k + '">' + lbl + '</button>'
        ).join('') +
      '</div>' +
      '<button class="btn ' + (state.searchOpen ? 'active' : '') + '" id="btnSearch">' + (state.searchOpen ? '取消' : '+ 加自选') + '</button>' +
    '</div>' +
    searchHtml +
    '<div class="wl-list num">' +
      filtered.map((q) => {
        const qc = colorOf(q.changePct);
        const bg = q.changePct > 0 ? c.upBg : q.changePct < 0 ? c.downBg : 'rgba(51,65,85,0.4)';
        return '<div class="wl-row ' + (q.symbol === state.selectedSymbol ? 'active' : '') + '" data-sym="' + q.symbol + '">' +
          '<div class="wl-left">' +
            '<button class="pin-btn ' + (q.pinned ? 'pinned' : '') + '" data-pin="' + q.symbol + '" title="置顶优先显示">★</button>' +
            '<span class="mkt-tag mkt-' + q.market + '">' + (q.market === 'CN' ? 'A' : q.market) + '</span>' +
            '<div style="min-width:0"><div class="wl-name">' + q.name + '</div><div class="wl-code">' + q.code + '</div></div>' +
          '</div>' +
          '<div class="wl-right">' +
            renderSparklineSvg(q, state.sparklines[q.symbol]) +
            '<span class="wl-price" style="color:' + qc + '">' + fmtPrice(q.price, q.market) + '</span>' +
            '<span class="wl-pct" style="color:' + qc + ';background:' + bg + '">' + fmtPct(q.changePct) + '</span>' +
            '<button class="del-btn" data-del="' + q.symbol + '" title="移出自选">×</button>' +
          '</div>' +
        '</div>';
      }).join('') +
    '</div>';

  bindEvents();
}

let searchDebounce = null;
function bindEvents() {
  const btnColor = document.getElementById('btnColor');
  if (btnColor) btnColor.onclick = () => vscode.postMessage({ type: 'toggleColorScheme' });
  const btnRefresh = document.getElementById('btnRefresh');
  if (btnRefresh) btnRefresh.onclick = () => vscode.postMessage({ type: 'refresh' });
  const btnSearch = document.getElementById('btnSearch');
  if (btnSearch) btnSearch.onclick = () => {
    state.searchOpen = !state.searchOpen;
    if (!state.searchOpen) { state.searchQuery = ''; state.searchResults = []; }
    render();
    if (state.searchOpen) document.getElementById('searchInput')?.focus();
  };
  const input = document.getElementById('searchInput');
  if (input) {
    input.oninput = (e) => {
      state.searchQuery = e.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        vscode.postMessage({ type: 'search', query: state.searchQuery });
      }, 220);
    };
  }
  document.querySelectorAll('[data-tab]').forEach((el) => {
    el.onclick = () => { state.marketTab = el.dataset.tab; render(); };
  });
  document.querySelectorAll('[data-iv]').forEach((el) => {
    el.onclick = () => {
      state.interval = el.dataset.iv;
      state.chartBars = [];
      vscode.postMessage({ type: 'selectChart', symbol: state.selectedSymbol, interval: state.interval });
      render();
    };
  });
  document.querySelectorAll('[data-sym]').forEach((el) => {
    el.onclick = (e) => {
      if (e.target.closest('[data-pin]') || e.target.closest('[data-del]')) return;
      state.selectedSymbol = el.dataset.sym;
      state.chartBars = [];
      vscode.postMessage({ type: 'selectChart', symbol: state.selectedSymbol, interval: state.interval });
      render();
    };
  });
  document.querySelectorAll('[data-pin]').forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: 'togglePin', symbol: el.dataset.pin }); };
  });
  document.querySelectorAll('[data-del]').forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: 'removeStock', symbol: el.dataset.del }); };
  });
  document.querySelectorAll('[data-add-idx]').forEach((el) => {
    el.onclick = () => {
      const item = state.searchResults[Number(el.dataset.addIdx)];
      if (item) {
        state.searchOpen = false;
        state.searchQuery = '';
        state.searchResults = [];
        state.selectedSymbol = item.symbol;
        vscode.postMessage({ type: 'addStock', stock: item });
      }
    };
  });
}

window.addEventListener('message', (event) => {
  const msg = event.data;
  if (msg.type === 'snapshot') {
    state.indices = msg.indices || [];
    state.watchlist = msg.watchlist || [];
    state.cnOverview = msg.cnOverview || null;
    state.colorScheme = msg.colorScheme || 'cn';
    if (msg.sparklines) state.sparklines = msg.sparklines;
    render();
  } else if (msg.type === 'chart') {
    if (msg.symbol === state.selectedSymbol && msg.interval === state.interval) {
      state.chartBars = msg.bars || [];
      render();
    }
  } else if (msg.type === 'searchResults') {
    state.searchResults = msg.results || [];
    render();
    const inp = document.getElementById('searchInput');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
});

vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

module.exports = { getWebviewHtml };
