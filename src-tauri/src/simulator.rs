use std::collections::HashMap;

use chrono::{DateTime, FixedOffset, Utc};

use crate::models::{
    CapitalFlow, CapitalFlowBreakdown, CapitalFlowPoint, KlineBar, MarketType, OrderBook,
    OrderBookLevel, Quote, StockMeta, TradeTick,
};
use crate::trading_session::get_valid_intraday_timestamps;

struct Rng {
    state: u64,
}

impl Rng {
    fn new(seed: u64) -> Self {
        Self {
            state: if seed == 0 { 0x9e3779b97f4a7c15 } else { seed },
        }
    }

    fn next_f64(&mut self) -> f64 {
        // xorshift64*
        let mut x = self.state;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.state = x;
        let val = x.wrapping_mul(0x2545F4914F6CDD1D);
        ((val >> 11) as f64) / ((1u64 << 53) as f64)
    }
}

fn hash_str(s: &str) -> u64 {
    let mut h: u64 = 14695981039346656037;
    for b in s.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(1099511628211);
    }
    h
}

fn tick_size(price: f64, market: MarketType) -> f64 {
    match market {
        MarketType::US | MarketType::CN => {
            if price < 1.0 { 0.001 } else { 0.01 }
        }
        MarketType::HK => {
            if price < 0.25 {
                0.001
            } else if price < 0.5 {
                0.005
            } else if price < 10.0 {
                0.01
            } else if price < 20.0 {
                0.02
            } else if price < 100.0 {
                0.05
            } else if price < 200.0 {
                0.1
            } else if price < 500.0 {
                0.2
            } else if price < 1000.0 {
                0.5
            } else {
                1.0
            }
        }
    }
}

fn round_tick(price: f64, tick: f64) -> f64 {
    let snapped = (price / tick).round() * tick;
    let factor = if tick < 0.01 {
        1000.0
    } else if tick < 0.1 {
        100.0
    } else if tick < 1.0 {
        10.0
    } else {
        1.0
    };
    (snapped * factor).round() / factor
}

fn fmt_hhmmss(ts_ms: i64) -> String {
    let off = FixedOffset::east_opt(8 * 3600).unwrap();
    DateTime::<Utc>::from_timestamp_millis(ts_ms)
        .unwrap_or_else(Utc::now)
        .with_timezone(&off)
        .format("%H:%M:%S")
        .to_string()
}

fn fmt_hhmm(ts_ms: i64) -> String {
    let off = FixedOffset::east_opt(8 * 3600).unwrap();
    DateTime::<Utc>::from_timestamp_millis(ts_ms)
        .unwrap_or_else(Utc::now)
        .with_timezone(&off)
        .format("%H:%M")
        .to_string()
}

pub struct SimState {
    pub quote: Quote,
    pub order_book: OrderBook,
    pub ticks: Vec<TradeTick>,
    pub capital_flow: CapitalFlow,
    drift: f64,
    volatility: f64,
}

pub struct SimulatorEngine {
    states: HashMap<String, SimState>,
    rng: Rng,
    tick_counter: u64,
}

impl SimulatorEngine {
    pub fn new() -> Self {
        Self {
            states: HashMap::new(),
            rng: Rng::new(Utc::now().timestamp_millis() as u64 ^ 0x517cc1b727220a95),
            tick_counter: 0,
        }
    }

    pub fn ensure_stock(&mut self, meta: &StockMeta, anchor: Option<&Quote>) -> &SimState {
        if self.states.contains_key(&meta.symbol) {
            if let Some(live) = anchor {
                if live.source != "simulated" {
                    let ob = self.build_order_book(meta, live.price);
                    if let Some(st) = self.states.get_mut(&meta.symbol) {
                        st.quote = live.clone();
                        st.order_book = ob;
                    }
                }
            }
            return self.states.get(&meta.symbol).unwrap();
        }

        let mut srng = Rng::new(hash_str(&meta.symbol));
        let base = anchor.map(|q| q.price).unwrap_or(meta.base_price.max(1.0));
        let prev_close = anchor
            .map(|q| q.prev_close)
            .unwrap_or_else(|| ((base * (1.0 + (srng.next_f64() - 0.5) * 0.025)) * 100.0).round() / 100.0);
        let open = anchor
            .map(|q| q.open)
            .unwrap_or_else(|| ((prev_close * (1.0 + (srng.next_f64() - 0.5) * 0.012)) * 100.0).round() / 100.0);
        let high = anchor
            .map(|q| q.high)
            .unwrap_or_else(|| base.max(open) * (1.0 + srng.next_f64() * 0.012));
        let low = anchor
            .map(|q| q.low)
            .unwrap_or_else(|| base.min(open) * (1.0 - srng.next_f64() * 0.012));
        let change = base - prev_close;
        let change_pct = if prev_close > 0.0 { (change / prev_close) * 100.0 } else { 0.0 };
        let volume = anchor
            .map(|q| q.volume)
            .unwrap_or_else(|| {
                let mult = if meta.market == MarketType::HK { 6e6 } else { 1.8e7 };
                (mult * (0.4 + srng.next_f64())) as u64
            });
        let turnover = anchor.map(|q| q.turnover).unwrap_or(volume as f64 * base);

        let quote = if let Some(a) = anchor {
            a.clone()
        } else {
            Quote {
                symbol: meta.symbol.clone(),
                code: meta.code.clone(),
                name: meta.name.clone(),
                en_name: meta.en_name.clone(),
                market: meta.market,
                currency: meta.currency.clone(),
                is_index: if meta.is_index { Some(true) } else { None },
                pinned: None,
                price: base,
                prev_close,
                open,
                high,
                low,
                change,
                change_pct,
                volume,
                turnover,
                amplitude: if prev_close > 0.0 { ((high - low) / prev_close) * 100.0 } else { 0.0 },
                turnover_rate: ((0.4 + srng.next_f64() * 2.4) * 100.0).round() / 100.0,
                pe_ratio: ((12.0 + srng.next_f64() * 32.0) * 100.0).round() / 100.0,
                market_cap: base * (if meta.market == MarketType::HK { 3e9 } else { 6e9 }) * (0.3 + srng.next_f64()),
                source: "simulated".into(),
                updated_at: Utc::now().timestamp_millis(),
            }
        };

        let order_book = self.build_order_book(meta, quote.price);
        let ticks = self.generate_initial_ticks(meta, quote.price);
        let capital_flow = self.generate_initial_capital_flow(meta, &quote);

        let state = SimState {
            quote,
            order_book,
            ticks,
            capital_flow,
            drift: (srng.next_f64() - 0.48) * 0.0002,
            volatility: if meta.is_index { 0.0005 } else { 0.0011 },
        };
        self.states.insert(meta.symbol.clone(), state);
        self.states.get(&meta.symbol).unwrap()
    }

    fn build_order_book(&mut self, meta: &StockMeta, price: f64) -> OrderBook {
        let tick = tick_size(price, meta.market);
        let mid = round_tick(price, tick);
        let mut bids = Vec::with_capacity(10);
        let mut asks = Vec::with_capacity(10);
        let mut total_bid: i64 = 0;
        let mut total_ask: i64 = 0;
        let lot_scale = if meta.market == MarketType::HK { meta.lot_size } else { 100 };

        for i in 0..10u64 {
            let bid_price = round_tick(mid - (i as f64) * tick, tick).max(tick);
            let ask_price = round_tick(mid + ((i + 1) as f64) * tick, tick);
            let bid_lots = ((8.0 + self.rng.next_f64() * 65.0) * (1.0 + i as f64 * 0.18)) as u64;
            let ask_lots = ((8.0 + self.rng.next_f64() * 65.0) * (1.0 + i as f64 * 0.18)) as u64;
            let bid_vol = bid_lots * lot_scale;
            let ask_vol = ask_lots * lot_scale;
            total_bid += bid_vol as i64;
            total_ask += ask_vol as i64;

            bids.push(OrderBookLevel {
                price: bid_price,
                volume: bid_vol,
                orders: ((bid_lots as f64 / (3.0 + self.rng.next_f64() * 6.0)) as u32).max(1),
            });
            asks.push(OrderBookLevel {
                price: ask_price,
                volume: ask_vol,
                orders: ((ask_lots as f64 / (3.0 + self.rng.next_f64() * 6.0)) as u32).max(1),
            });
        }

        let denom = (total_bid + total_ask) as f64;
        let bid_ratio = if denom > 0.0 {
            ((((total_bid - total_ask) as f64 / denom) * 100.0) * 100.0).round() / 100.0
        } else {
            0.0
        };

        OrderBook {
            symbol: meta.symbol.clone(),
            bids,
            asks,
            bid_ratio,
            bid_diff: total_bid - total_ask,
            updated_at: Utc::now().timestamp_millis(),
            source: "simulated".into(),
        }
    }

    fn generate_initial_ticks(&mut self, meta: &StockMeta, price: f64) -> Vec<TradeTick> {
        let mut ticks = Vec::with_capacity(30);
        let now = Utc::now().timestamp_millis();
        let tick = tick_size(price, meta.market);
        let mut p = price;

        for i in (0..29).rev() {
            let ts = now - i * (1500 + (self.rng.next_f64() * 2500.0) as i64);
            let step = ((self.rng.next_f64() - 0.5) * 2.0).round();
            p = round_tick(p + step * tick, tick).max(tick);
            let is_large = self.rng.next_f64() > 0.84;
            let mult = if is_large {
                18 + (self.rng.next_f64() * 60.0) as u64
            } else {
                1 + (self.rng.next_f64() * 14.0) as u64
            };
            let volume = mult * if meta.market == MarketType::HK { meta.lot_size } else { 10 };
            let r = self.rng.next_f64();
            let side = if r < 0.47 { "buy" } else if r < 0.92 { "sell" } else { "neutral" };
            self.tick_counter += 1;
            ticks.push(TradeTick {
                id: format!("{}-{}", meta.symbol, self.tick_counter),
                symbol: meta.symbol.clone(),
                time: fmt_hhmmss(ts),
                timestamp: ts,
                price: p,
                volume,
                amount: ((p * volume as f64) * 100.0).round() / 100.0,
                side: side.into(),
                is_large,
            });
        }
        ticks.reverse();
        ticks
    }

    fn generate_initial_capital_flow(&self, meta: &StockMeta, quote: &Quote) -> CapitalFlow {
        let mut srng = Rng::new(hash_str(&meta.symbol).wrapping_add(99));
        let scale = if meta.market == MarketType::HK { 1.8e7 } else { 4.5e7 };
        let bias = if quote.change_pct >= 0.0 { 0.22 } else { -0.22 };
        let now = Utc::now().timestamp_millis();
        let mut intraday = Vec::with_capacity(61);
        let mut sl_net = 0.0;
        let mut lg_net = 0.0;
        let mut rt_net = 0.0;

        for i in (0..=60).rev() {
            let ts = now - i * 60_000;
            sl_net += (srng.next_f64() - 0.5 + bias * 0.4) * scale * 0.08;
            lg_net += (srng.next_f64() - 0.5 + bias * 0.3) * scale * 0.06;
            rt_net += (srng.next_f64() - 0.5 - bias * 0.25) * scale * 0.05;
            intraday.push(CapitalFlowPoint {
                time: fmt_hhmm(ts),
                timestamp: ts,
                main_net: (sl_net + lg_net).round(),
                super_large_net: sl_net.round(),
                large_net: lg_net.round(),
                retail_net: rt_net.round(),
            });
        }

        let md_net = (rt_net * 0.55).round();
        let sm_net = (rt_net * 0.45).round();
        let sl_n = sl_net.round();
        let lg_n = lg_net.round();
        let make_pair = |net: f64, floor: f64| {
            let base = (net.abs() * 1.45).max(floor);
            ((base + net / 2.0).round(), (base - net / 2.0).round())
        };
        let (sl_in, sl_out) = make_pair(sl_n, scale * 0.35);
        let (lg_in, lg_out) = make_pair(lg_n, scale * 0.30);
        let (md_in, md_out) = make_pair(md_net, scale * 0.22);
        let (sm_in, sm_out) = make_pair(sm_net, scale * 0.18);

        CapitalFlow {
            symbol: meta.symbol.clone(),
            currency: meta.currency.clone(),
            breakdown: CapitalFlowBreakdown {
                super_large_in: sl_in,
                super_large_out: sl_out,
                super_large_net: sl_n,
                large_in: lg_in,
                large_out: lg_out,
                large_net: lg_n,
                medium_in: md_in,
                medium_out: md_out,
                medium_net: md_net,
                small_in: sm_in,
                small_out: sm_out,
                small_net: sm_net,
                main_net: sl_n + lg_n,
                retail_net: md_net + sm_net,
                total_net: sl_n + lg_n + md_net + sm_net,
            },
            intraday,
            updated_at: now,
            source: "simulated".into(),
        }
    }

    pub fn step(&mut self, meta: &StockMeta, allow_price_move: bool) -> (Quote, OrderBook, Option<TradeTick>, CapitalFlow) {
        self.ensure_stock(meta, None);

        let r1 = self.rng.next_f64();
        let r2 = self.rng.next_f64();
        let r_large = self.rng.next_f64();
        let r_mult = self.rng.next_f64();
        let r_side = self.rng.next_f64();
        let now = Utc::now().timestamp_millis();

        let (price_after, new_tick) = {
            let st = self.states.get_mut(&meta.symbol).unwrap();
            let q = &mut st.quote;
            let tick = tick_size(q.price, meta.market);

            if allow_price_move {
                let noise = (r1 + r2 - 1.0) * st.volatility;
                let mean_revert = ((q.prev_close - q.price) / q.prev_close.max(0.01)) * 0.002;
                let next_p = round_tick(q.price * (1.0 + st.drift + noise + mean_revert), tick).max(tick);
                q.price = next_p;
                q.high = q.high.max(next_p);
                q.low = q.low.min(next_p);
                q.change = ((q.price - q.prev_close) * 10000.0).round() / 10000.0;
                q.change_pct = if q.prev_close > 0.0 {
                    (((q.change / q.prev_close) * 100.0) * 100.0).round() / 100.0
                } else {
                    0.0
                };
                q.amplitude = if q.prev_close > 0.0 {
                    ((((q.high - q.low) / q.prev_close) * 100.0) * 100.0).round() / 100.0
                } else {
                    0.0
                };
                q.updated_at = now;
            }

            let mut generated_tick = None;
            if !meta.is_index {
                let is_large = r_large > 0.86;
                let lot_mult = if is_large {
                    16 + (r_mult * 55.0) as u64
                } else {
                    1 + (r_mult * 12.0) as u64
                };
                let volume = lot_mult * if meta.market == MarketType::HK { meta.lot_size } else { 10 };
                let amount = ((q.price * volume as f64) * 100.0).round() / 100.0;
                let side_bias = if q.change >= 0.0 { 0.53 } else { 0.47 };
                let side = if r_side < side_bias { "buy" } else if r_side < 0.94 { "sell" } else { "neutral" };

                q.volume += volume;
                q.turnover += amount;

                self.tick_counter += 1;
                let t = TradeTick {
                    id: format!("{}-{}", meta.symbol, self.tick_counter),
                    symbol: meta.symbol.clone(),
                    time: fmt_hhmmss(now),
                    timestamp: now,
                    price: q.price,
                    volume,
                    amount,
                    side: side.into(),
                    is_large,
                };
                st.ticks.insert(0, t.clone());
                if st.ticks.len() > 60 {
                    st.ticks.truncate(60);
                }

                if side != "neutral" {
                    let signed = if side == "buy" { amount } else { -amount };
                    let b = &mut st.capital_flow.breakdown;
                    let (th_super, th_large, th_med) = if meta.market == MarketType::HK {
                        (500_000.0, 150_000.0, 40_000.0)
                    } else {
                        (120_000.0, 40_000.0, 10_000.0)
                    };
                    if amount >= th_super {
                        if side == "buy" { b.super_large_in += amount; } else { b.super_large_out += amount; }
                        b.super_large_net += signed;
                    } else if amount >= th_large {
                        if side == "buy" { b.large_in += amount; } else { b.large_out += amount; }
                        b.large_net += signed;
                    } else if amount >= th_med {
                        if side == "buy" { b.medium_in += amount; } else { b.medium_out += amount; }
                        b.medium_net += signed;
                    } else {
                        if side == "buy" { b.small_in += amount; } else { b.small_out += amount; }
                        b.small_net += signed;
                    }
                    b.main_net = (b.super_large_net + b.large_net).round();
                    b.retail_net = (b.medium_net + b.small_net).round();
                    b.total_net = (b.main_net + b.retail_net).round();

                    let hhmm = fmt_hhmm(now);
                    if let Some(last) = st.capital_flow.intraday.last_mut() {
                        if last.time == hhmm {
                            last.main_net = b.main_net;
                            last.super_large_net = b.super_large_net.round();
                            last.large_net = b.large_net.round();
                            last.retail_net = b.retail_net;
                            last.timestamp = now;
                        } else {
                            st.capital_flow.intraday.push(CapitalFlowPoint {
                                time: hhmm,
                                timestamp: now,
                                main_net: b.main_net,
                                super_large_net: b.super_large_net.round(),
                                large_net: b.large_net.round(),
                                retail_net: b.retail_net,
                            });
                            if st.capital_flow.intraday.len() > 180 {
                                st.capital_flow.intraday.remove(0);
                            }
                        }
                    }
                    st.capital_flow.updated_at = now;
                }
                generated_tick = Some(t);
            }

            (q.price, generated_tick)
        };

        if !meta.is_index {
            let new_ob = self.build_order_book(meta, price_after);
            if let Some(st) = self.states.get_mut(&meta.symbol) {
                st.order_book = new_ob;
            }
        }

        let st = self.states.get(&meta.symbol).unwrap();
        (st.quote.clone(), st.order_book.clone(), new_tick, st.capital_flow.clone())
    }

    pub fn generate_klines(&mut self, meta: &StockMeta, interval: &str, anchor_price: Option<f64>) -> Vec<KlineBar> {
        let end_price = anchor_price.unwrap_or_else(|| self.ensure_stock(meta, None).quote.price);
        let mut srng = Rng::new(hash_str(&format!("{}{}", meta.symbol, interval)));
        let tick = tick_size(end_price, meta.market);

        let (step_sec, default_count, vol): (i64, usize, f64) = match interval {
            "intraday" => (60, 180, 0.0018),
            "1m" => (60, 120, 0.0018),
            "5m" => (300, 120, 0.0038),
            "15m" => (900, 120, 0.0065),
            "1h" => (3600, 120, 0.011),
            "1D" => (86400, 120, 0.022),
            "1W" => (604800, 80, 0.045),
            _ => (60, 120, 0.002),
        };

        let timestamps: Vec<i64> = if interval == "intraday" {
            get_valid_intraday_timestamps(meta.market)
        } else {
            let now_sec = Utc::now().timestamp();
            let aligned = now_sec - (now_sec % step_sec);
            (0..default_count)
                .map(|i| aligned - ((default_count - 1 - i) as i64) * step_sec)
                .collect()
        };

        let count = timestamps.len();
        let mut closes = vec![0.0; count];
        closes[count - 1] = end_price;
        for i in (0..count - 1).rev() {
            let delta = (srng.next_f64() - 0.5) * 2.0 * vol;
            closes[i] = (closes[i + 1] / (1.0 + delta)).max(tick);
        }

        let mut bars = Vec::with_capacity(count);
        let mut cum_pv = 0.0;
        let mut cum_vol = 0.0;
        let base_vol = if meta.market == MarketType::HK { 85_000.0 } else { 240_000.0 };

        for i in 0..count {
            let open = if i == 0 {
                closes[0] * (1.0 + (srng.next_f64() - 0.5) * vol * 0.5)
            } else {
                closes[i - 1]
            };
            let close = closes[i];
            let high = open.max(close) * (1.0 + srng.next_f64() * vol * 0.65);
            let low = (open.min(close) * (1.0 - srng.next_f64() * vol * 0.65)).max(tick);
            let volume = (base_vol * (0.3 + srng.next_f64() * 1.8) * (step_sec as f64 / 60.0)) as u64;
            cum_pv += close * volume as f64;
            cum_vol += volume.max(1) as f64;

            bars.push(KlineBar {
                time: timestamps[i],
                open: round_tick(open, tick),
                high: round_tick(high, tick),
                low: round_tick(low, tick),
                close: round_tick(close, tick),
                volume,
                vwap: if interval == "intraday" {
                    Some(round_tick(cum_pv / cum_vol, tick))
                } else {
                    None
                },
            });
        }
        bars
    }
}
