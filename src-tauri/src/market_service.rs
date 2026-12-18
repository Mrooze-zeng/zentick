use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use chrono::Utc;
use serde::{Deserialize, Serialize};
use tokio::sync::RwLock;

use crate::default_stocks::{default_indices, default_stocks, extra_searchable_stocks};
use crate::models::{
    CapitalFlow, ChinaMarketOverview, DetailUpdateEvent, KlineResponse, MarketStatus, MarketType,
    Quote, SearchResult, SnapshotPayload, StockDetailPayload, StockMeta,
};
use crate::providers::{build_china_overview, PublicProviders};
use crate::simulator::SimulatorEngine;
use crate::trading_session::{compute_market_status, get_valid_intraday_timestamps, is_regular_session_open};

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UserPrefs {
    pinned_symbols: Vec<String>,
    watchlist_symbols: Option<Vec<String>>,
    #[serde(default)]
    custom_stocks: Vec<StockMeta>,
}

struct MarketInner {
    catalog: HashMap<String, StockMeta>,
    indices_order: Vec<String>,
    watchlist_symbols: Vec<String>,
    pinned_symbols: Vec<String>,
    active_symbol: String,
    live_quotes: HashMap<String, Quote>,
    live_capital_flows: HashMap<String, CapitalFlow>,
    cn_overview: Option<ChinaMarketOverview>,
    live_success_count: u64,
    simulator: SimulatorEngine,
    prefs_path: PathBuf,
}

impl MarketInner {
    fn save_prefs(&self) {
        if let Some(parent) = self.prefs_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let custom_stocks: Vec<StockMeta> = self
            .watchlist_symbols
            .iter()
            .filter_map(|s| self.catalog.get(s).cloned())
            .collect();
        let prefs = UserPrefs {
            pinned_symbols: self.pinned_symbols.clone(),
            watchlist_symbols: Some(self.watchlist_symbols.clone()),
            custom_stocks,
        };
        if let Ok(text) = serde_json::to_string_pretty(&prefs) {
            let tmp_path = self.prefs_path.with_extension("json.tmp");
            if fs::write(&tmp_path, &text).is_ok() {
                if fs::rename(&tmp_path, &self.prefs_path).is_err() {
                    let _ = fs::write(&self.prefs_path, &text);
                    let _ = fs::remove_file(&tmp_path);
                }
            } else {
                let _ = fs::write(&self.prefs_path, &text);
            }
        }
    }

    fn load_prefs(&mut self) {
        let Ok(text) = fs::read_to_string(&self.prefs_path) else {
            return;
        };
        let Ok(prefs) = serde_json::from_str::<UserPrefs>(&text) else {
            return;
        };
        for mut m in prefs.custom_stocks {
            if m.market == MarketType::HK {
                let trimmed = m.code.trim_start_matches('0');
                let y_code = if trimmed.len() < 4 {
                    format!("{:0>4}", trimmed)
                } else {
                    trimmed.to_string()
                };
                m.yahoo_symbol = format!("{}.HK", y_code);
            }
            self.catalog.entry(m.symbol.clone()).or_insert(m);
        }
        if let Some(wl) = prefs.watchlist_symbols {
            let valid: Vec<String> = wl.into_iter().filter(|s| self.catalog.contains_key(s)).collect();
            if !valid.is_empty() {
                self.watchlist_symbols = valid;
            }
        }
        self.pinned_symbols = prefs
            .pinned_symbols
            .into_iter()
            .filter(|s| self.watchlist_symbols.contains(s))
            .collect();
        if let Some(first_pin) = self.pinned_symbols.first() {
            self.active_symbol = first_pin.clone();
        }
    }

    fn get_indices(&mut self) -> Vec<Quote> {
        let order = self.indices_order.clone();
        let mut out = Vec::with_capacity(order.len());
        for sym in order {
            if let Some(meta) = self.catalog.get(&sym).cloned() {
                let anchor = self.live_quotes.get(&sym).cloned();
                let q = self.simulator.ensure_stock(&meta, anchor.as_ref()).quote.clone();
                out.push(q);
            }
        }
        out
    }

    fn get_watchlist(&mut self) -> Vec<Quote> {
        let pinned_set: HashSet<String> = self.pinned_symbols.iter().cloned().collect();
        let mut ordered = Vec::with_capacity(self.watchlist_symbols.len());
        for s in &self.pinned_symbols {
            if self.watchlist_symbols.contains(s) {
                ordered.push(s.clone());
            }
        }
        for s in &self.watchlist_symbols {
            if !pinned_set.contains(s) {
                ordered.push(s.clone());
            }
        }
        let mut out = Vec::with_capacity(ordered.len());
        for sym in ordered {
            if let Some(meta) = self.catalog.get(&sym).cloned() {
                let anchor = self.live_quotes.get(&sym).cloned();
                let mut q = self.simulator.ensure_stock(&meta, anchor.as_ref()).quote.clone();
                q.pinned = Some(pinned_set.contains(&sym));
                out.push(q);
            }
        }
        out
    }

    fn build_sim_cn_overview(&mut self) -> ChinaMarketOverview {
        let sh_pct = self
            .catalog
            .get("000001.SH")
            .cloned()
            .map(|m| {
                let a = self.live_quotes.get("000001.SH").cloned();
                self.simulator.ensure_stock(&m, a.as_ref()).quote.change_pct
            })
            .unwrap_or(0.0);
        let sz_pct = self
            .catalog
            .get("399001.SZ")
            .cloned()
            .map(|m| {
                let a = self.live_quotes.get("399001.SZ").cloned();
                self.simulator.ensure_stock(&m, a.as_ref()).quote.change_pct
            })
            .unwrap_or(0.0);
        let avg_pct = (sh_pct + sz_pct) / 2.0;
        let total_stocks: u32 = 5120;
        let flat: u32 = 165;
        let up_ratio = (0.5 + avg_pct * 0.16).clamp(0.18, 0.84);
        let up = ((total_stocks - flat) as f64 * up_ratio).round() as u32;
        let down = total_stocks.saturating_sub(flat + up);
        build_china_overview(up, flat, down, 1.32e12, avg_pct, "simulated")
    }

    fn get_cn_overview(&mut self) -> ChinaMarketOverview {
        if let Some(ov) = &self.cn_overview {
            return ov.clone();
        }
        let ov = self.build_sim_cn_overview();
        self.cn_overview = Some(ov.clone());
        ov
    }

    fn get_status(&self) -> MarketStatus {
        let mode = if self.live_success_count > 0 { "hybrid" } else { "simulated" };
        compute_market_status(mode)
    }

    fn tracked_metas(&self) -> Vec<StockMeta> {
        let mut seen = HashSet::new();
        let mut out = Vec::new();
        for sym in self
            .indices_order
            .iter()
            .chain(self.watchlist_symbols.iter())
            .chain(std::iter::once(&self.active_symbol))
        {
            if seen.insert(sym.clone()) {
                if let Some(m) = self.catalog.get(sym) {
                    out.push(m.clone());
                }
            }
        }
        out
    }
}

pub struct MarketService {
    inner: Arc<RwLock<MarketInner>>,
    providers: Arc<PublicProviders>,
    kline_cache: Arc<RwLock<HashMap<(String, String), (Instant, KlineResponse)>>>,
}

impl MarketService {
    pub fn new(prefs_path: PathBuf) -> Self {
        let mut catalog = HashMap::new();
        let mut indices_order = Vec::new();
        let mut watchlist_symbols = Vec::new();

        for idx in default_indices() {
            indices_order.push(idx.symbol.clone());
            catalog.insert(idx.symbol.clone(), idx);
        }
        for s in default_stocks() {
            watchlist_symbols.push(s.symbol.clone());
            catalog.insert(s.symbol.clone(), s);
        }
        for ex in extra_searchable_stocks() {
            catalog.insert(ex.symbol.clone(), ex);
        }

        let mut inner = MarketInner {
            catalog,
            indices_order,
            watchlist_symbols,
            pinned_symbols: Vec::new(),
            active_symbol: "00700.HK".into(),
            live_quotes: HashMap::new(),
            live_capital_flows: HashMap::new(),
            cn_overview: None,
            live_success_count: 0,
            simulator: SimulatorEngine::new(),
            prefs_path,
        };
        inner.load_prefs();

        let all_metas: Vec<StockMeta> = inner.catalog.values().cloned().collect();
        for m in &all_metas {
            inner.simulator.ensure_stock(m, None);
        }

        Self {
            inner: Arc::new(RwLock::new(inner)),
            providers: Arc::new(PublicProviders::new()),
            kline_cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn get_snapshot(&self) -> SnapshotPayload {
        let mut g = self.inner.write().await;
        let indices = g.get_indices();
        let watchlist = g.get_watchlist();
        let cn_overview = g.get_cn_overview();
        let status = g.get_status();
        SnapshotPayload {
            indices,
            watchlist,
            cn_overview,
            status,
        }
    }

    pub async fn set_active_symbol(&self, symbol: String) {
        let meta = {
            let mut g = self.inner.write().await;
            g.active_symbol = symbol.clone();
            g.catalog.get(&symbol).cloned()
        };
        if let Some(m) = meta {
            if !m.is_index {
                if let Some(cf) = self.providers.fetch_capital_flow(&m).await {
                    let mut g = self.inner.write().await;
                    g.live_capital_flows.insert(m.symbol.clone(), cf);
                }
            }
        }
    }

    pub async fn get_stock_detail(&self, symbol: &str) -> Option<StockDetailPayload> {
        let meta = {
            let g = self.inner.read().await;
            g.catalog.get(symbol).cloned()
        }?;

        let maybe_cf = {
            let g = self.inner.read().await;
            g.live_capital_flows.get(symbol).cloned()
        };
        let live_cf = if maybe_cf.is_some() || meta.is_index {
            maybe_cf
        } else {
            let fetched = self.providers.fetch_capital_flow(&meta).await;
            if let Some(cf) = &fetched {
                let mut g = self.inner.write().await;
                g.live_capital_flows.insert(symbol.to_string(), cf.clone());
            }
            fetched
        };

        let mut g = self.inner.write().await;
        let anchor = g.live_quotes.get(symbol).cloned();
        let st = g.simulator.ensure_stock(&meta, anchor.as_ref());
        Some(StockDetailPayload {
            quote: st.quote.clone(),
            order_book: st.order_book.clone(),
            ticks: st.ticks.clone(),
            capital_flow: live_cf.unwrap_or_else(|| st.capital_flow.clone()),
        })
    }

    pub async fn get_klines(&self, symbol: &str, interval: &str) -> KlineResponse {
        let cache_key = (symbol.to_string(), interval.to_string());
        {
            let cache = self.kline_cache.read().await;
            if let Some((expires_at, cached)) = cache.get(&cache_key) {
                if Instant::now() < *expires_at {
                    return cached.clone();
                }
            }
        }

        let meta = {
            let g = self.inner.read().await;
            g.catalog.get(symbol).cloned()
        };
        let Some(m) = meta else {
            return KlineResponse {
                symbol: symbol.into(),
                interval: interval.into(),
                bars: vec![],
                source: "simulated".into(),
            };
        };

        let resp = if let Some((bars, source)) = self.providers.fetch_klines(&m, interval).await {
            KlineResponse {
                symbol: symbol.into(),
                interval: interval.into(),
                bars,
                source,
            }
        } else if interval == "intraday" && !is_regular_session_open(m.market) {
            let live_quote = self
                .inner
                .read()
                .await
                .live_quotes
                .get(symbol)
                .filter(|q| q.source != "simulated" && q.price > 0.0)
                .cloned();
            if let Some(q) = live_quote {
                let bars = get_valid_intraday_timestamps(m.market)
                    .into_iter()
                    .map(|time| crate::models::KlineBar {
                        time,
                        open: q.price,
                        high: q.price,
                        low: q.price,
                        close: q.price,
                        volume: 0,
                        vwap: Some(q.price),
                    })
                    .collect();
                KlineResponse {
                    symbol: symbol.into(), interval: interval.into(), bars,
                    source: "previous_close".into(),
                }
            } else {
                KlineResponse {
                    symbol: symbol.into(), interval: interval.into(), bars: Vec::new(),
                    source: "simulated".into(),
                }
            }
        } else {
            let mut g = self.inner.write().await;
            let anchor_p = g.live_quotes.get(symbol).map(|q| q.price);
            let bars = g.simulator.generate_klines(&m, interval, anchor_p);
            KlineResponse {
                symbol: symbol.into(),
                interval: interval.into(),
                bars,
                source: "simulated".into(),
            }
        };

        let ttl = if resp.source == "simulated" {
            Duration::from_secs(5)
        } else {
            Duration::from_secs(15)
        };
        {
            let mut cache = self.kline_cache.write().await;
            if cache.len() >= 48 {
                let now = Instant::now();
                cache.retain(|_, (exp, _)| *exp > now);
                if cache.len() >= 48 {
                    if let Some(k) = cache.keys().next().cloned() {
                        cache.remove(&k);
                    }
                }
            }
            cache.insert(cache_key, (Instant::now() + ttl, resp.clone()));
        }
        resp
    }

    pub async fn search_stocks(&self, query: &str) -> Vec<SearchResult> {
        let q = query.trim().to_lowercase();
        if q.is_empty() {
            return vec![];
        }
        let mut local = Vec::new();
        {
            let g = self.inner.read().await;
            for m in g.catalog.values() {
                if m.is_index {
                    continue;
                }
                if m.symbol.to_lowercase().contains(&q)
                    || m.code.to_lowercase().contains(&q)
                    || m.name.to_lowercase().contains(&q)
                    || m.en_name.to_lowercase().contains(&q)
                {
                    local.push(SearchResult {
                        symbol: m.symbol.clone(),
                        code: m.code.clone(),
                        name: m.name.clone(),
                        en_name: m.en_name.clone(),
                        market: m.market,
                        secid: m.secid.clone(),
                        yahoo_symbol: m.yahoo_symbol.clone(),
                    });
                }
            }
        }
        let remote = self.providers.search_stocks(query).await;
        let mut seen: HashSet<String> = local.iter().map(|r| r.symbol.clone()).collect();
        for r in remote {
            if seen.insert(r.symbol.clone()) {
                local.push(r);
            }
        }
        local.truncate(15);
        local
    }

    pub async fn add_watchlist(&self, item: SearchResult) -> Vec<Quote> {
        let meta = {
            let mut g = self.inner.write().await;
            if !g.catalog.contains_key(&item.symbol) {
                let m = StockMeta {
                    symbol: item.symbol.clone(),
                    code: item.code.clone(),
                    name: item.name.clone(),
                    en_name: if item.en_name.is_empty() { item.code.clone() } else { item.en_name.clone() },
                    market: item.market,
                    currency: match item.market {
                        MarketType::HK => "HKD".into(),
                        MarketType::CN => "CNY".into(),
                        MarketType::US => "USD".into(),
                    },
                    secid: item.secid.clone(),
                    yahoo_symbol: item.yahoo_symbol.clone(),
                    base_price: if item.market == MarketType::HK { 50.0 } else if item.market == MarketType::CN { 30.0 } else { 120.0 },
                    lot_size: if item.market == MarketType::HK || item.market == MarketType::CN { 100 } else { 1 },
                    is_index: false,
                };
                g.simulator.ensure_stock(&m, None);
                g.catalog.insert(item.symbol.clone(), m);
            }
            if !g.watchlist_symbols.contains(&item.symbol) {
                g.watchlist_symbols.insert(0, item.symbol.clone());
                g.save_prefs();
            }
            g.catalog.get(&item.symbol).cloned()
        };

        // Immediately fetch live quote for the newly added stock
        if let Some(m) = meta {
            if let Some(live_q) = self.providers.fetch_quote(&m).await {
                let mut g = self.inner.write().await;
                g.live_success_count += 1;
                g.live_quotes.insert(m.symbol.clone(), live_q.clone());
                g.simulator.ensure_stock(&m, Some(&live_q));
            }
        }

        let mut g = self.inner.write().await;
        g.get_watchlist()
    }

    pub async fn remove_watchlist(&self, symbol: &str) -> Vec<Quote> {
        let mut g = self.inner.write().await;
        g.watchlist_symbols.retain(|s| s != symbol);
        g.pinned_symbols.retain(|s| s != symbol);
        g.save_prefs();
        g.get_watchlist()
    }

    pub async fn toggle_pin(&self, symbol: &str) -> Vec<Quote> {
        let mut g = self.inner.write().await;
        if g.watchlist_symbols.iter().any(|s| s == symbol) {
            if let Some(pos) = g.pinned_symbols.iter().position(|s| s == symbol) {
                g.pinned_symbols.remove(pos);
            } else {
                g.pinned_symbols.insert(0, symbol.to_string());
            }
            g.save_prefs();
        }
        g.get_watchlist()
    }

    pub async fn sync_live_batch(&self) -> (Vec<Quote>, Option<ChinaMarketOverview>, MarketStatus) {
        let metas = {
            let g = self.inner.read().await;
            g.tracked_metas()
        };

        let mut updated = Vec::new();
        for chunk in metas.chunks(5) {
            let mut set = tokio::task::JoinSet::new();
            for m in chunk {
                let prov = self.providers.clone();
                let meta_clone = m.clone();
                set.spawn(async move {
                    let res = prov.fetch_quote(&meta_clone).await;
                    (meta_clone, res)
                });
            }
            let mut results = Vec::with_capacity(chunk.len());
            while let Some(joined) = set.join_next().await {
                if let Ok(pair) = joined {
                    results.push(pair);
                }
            }
            let mut g = self.inner.write().await;
            for (meta, res) in results {
                if let Some(q) = res {
                    g.live_success_count += 1;
                    g.live_quotes.insert(meta.symbol.clone(), q.clone());
                    g.simulator.ensure_stock(&meta, Some(&q));
                    updated.push(q);
                }
            }
        }

        let live_ov = self.providers.fetch_china_overview().await;
        let mut g = self.inner.write().await;
        if let Some(ov) = &live_ov {
            g.cn_overview = Some(ov.clone());
        }
        let status = g.get_status();
        (updated, live_ov, status)
    }

    pub async fn tick_step(&self) -> (Vec<Quote>, Option<DetailUpdateEvent>, Option<ChinaMarketOverview>) {
        let mut g = self.inner.write().await;
        let metas = g.tracked_metas();
        let active_sym = g.active_symbol.clone();
        let now = Utc::now().timestamp_millis();

        let mut quotes = Vec::with_capacity(metas.len());
        let mut detail_evt = None;

        for meta in &metas {
            let is_live_fresh = g
                .live_quotes
                .get(&meta.symbol)
                .map(|q| now - q.updated_at < 15_000)
                .unwrap_or(false);
            let (q, ob, tick, sim_cf) = g.simulator.step(meta, !is_live_fresh);
            quotes.push(q);

            if meta.symbol == active_sym && !meta.is_index {
                let cf = g
                    .live_capital_flows
                    .get(&meta.symbol)
                    .filter(|c| now - c.updated_at < 60_000)
                    .cloned()
                    .unwrap_or(sim_cf);
                detail_evt = Some(DetailUpdateEvent {
                    symbol: meta.symbol.clone(),
                    order_book: ob,
                    tick,
                    capital_flow: cf,
                });
            }
        }

        let need_sim_ov = g
            .cn_overview
            .as_ref()
            .map(|o| now - o.updated_at > 20_000)
            .unwrap_or(true);
        let sim_ov = if need_sim_ov {
            let ov = g.build_sim_cn_overview();
            g.cn_overview = Some(ov.clone());
            Some(ov)
        } else {
            None
        };

        (quotes, detail_evt, sim_ov)
    }
}
