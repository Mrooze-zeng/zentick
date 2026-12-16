use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MarketType {
    CN,
    HK,
    US,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StockMeta {
    pub symbol: String,
    pub code: String,
    pub name: String,
    pub en_name: String,
    pub market: MarketType,
    pub currency: String,
    pub secid: String,
    pub yahoo_symbol: String,
    pub base_price: f64,
    pub lot_size: u64,
    #[serde(default)]
    pub is_index: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Quote {
    pub symbol: String,
    pub code: String,
    pub name: String,
    pub en_name: String,
    pub market: MarketType,
    pub currency: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_index: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pinned: Option<bool>,
    pub price: f64,
    pub prev_close: f64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub change: f64,
    pub change_pct: f64,
    pub volume: u64,
    pub turnover: f64,
    pub amplitude: f64,
    pub turnover_rate: f64,
    pub pe_ratio: f64,
    pub market_cap: f64,
    pub source: String,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KlineBar {
    pub time: i64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub volume: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vwap: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KlineResponse {
    pub symbol: String,
    pub interval: String,
    pub bars: Vec<KlineBar>,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderBookLevel {
    pub price: f64,
    pub volume: u64,
    pub orders: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderBook {
    pub symbol: String,
    pub bids: Vec<OrderBookLevel>,
    pub asks: Vec<OrderBookLevel>,
    pub bid_ratio: f64,
    pub bid_diff: i64,
    pub updated_at: i64,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TradeTick {
    pub id: String,
    pub symbol: String,
    pub time: String,
    pub timestamp: i64,
    pub price: f64,
    pub volume: u64,
    pub amount: f64,
    pub side: String,
    pub is_large: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapitalFlowBreakdown {
    pub super_large_in: f64,
    pub super_large_out: f64,
    pub super_large_net: f64,
    pub large_in: f64,
    pub large_out: f64,
    pub large_net: f64,
    pub medium_in: f64,
    pub medium_out: f64,
    pub medium_net: f64,
    pub small_in: f64,
    pub small_out: f64,
    pub small_net: f64,
    pub main_net: f64,
    pub retail_net: f64,
    pub total_net: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapitalFlowPoint {
    pub time: String,
    pub timestamp: i64,
    pub main_net: f64,
    pub super_large_net: f64,
    pub large_net: f64,
    pub retail_net: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapitalFlow {
    pub symbol: String,
    pub currency: String,
    pub breakdown: CapitalFlowBreakdown,
    pub intraday: Vec<CapitalFlowPoint>,
    pub updated_at: i64,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketBreadthBucket {
    pub label: String,
    pub count: u32,
    pub direction: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChinaMarketOverview {
    pub up_count: u32,
    pub flat_count: u32,
    pub down_count: u32,
    pub limit_up_count: u32,
    pub limit_down_count: u32,
    pub total_turnover: f64,
    pub buckets: Vec<MarketBreadthBucket>,
    pub source: String,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub symbol: String,
    pub code: String,
    pub name: String,
    pub en_name: String,
    pub market: MarketType,
    pub secid: String,
    pub yahoo_symbol: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionBadge {
    pub status: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketStatus {
    pub cn: SessionBadge,
    pub hk: SessionBadge,
    pub us: SessionBadge,
    pub server_time: i64,
    pub data_mode: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotPayload {
    pub indices: Vec<Quote>,
    pub watchlist: Vec<Quote>,
    pub cn_overview: ChinaMarketOverview,
    pub status: MarketStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StockDetailPayload {
    pub quote: Quote,
    pub order_book: OrderBook,
    pub ticks: Vec<TradeTick>,
    pub capital_flow: CapitalFlow,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetailUpdateEvent {
    pub symbol: String,
    pub order_book: OrderBook,
    pub tick: Option<TradeTick>,
    pub capital_flow: CapitalFlow,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WidgetAnimEvent {
    pub expanded: bool,
    pub phase: String,
    pub origin: String,
}
