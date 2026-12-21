use std::time::Duration;

use chrono::{Datelike, DateTime, NaiveDate, NaiveDateTime, Utc};
use reqwest::Client;
use serde_json::Value;

use crate::models::{
    CapitalFlow, CapitalFlowBreakdown, CapitalFlowPoint, ChinaMarketOverview, KlineBar,
    MarketBreadthBucket, MarketType, Quote, SearchResult, StockMeta,
};
use crate::trading_session::{is_regular_trading_minute};

pub struct PublicProviders {
    client: Client,
}

impl PublicProviders {
    pub fn new() -> Self {
        let client = Client::builder()
            .timeout(Duration::from_millis(4500))
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
            .build()
            .expect("reqwest client");
        Self { client }
    }

    async fn get_json(&self, url: &str, referer: Option<&str>) -> Option<Value> {
        let mut req = self.client.get(url);
        if let Some(r) = referer {
            req = req.header("Referer", r);
        }
        let resp = req.send().await.ok()?;
        if !resp.status().is_success() {
            return None;
        }
        resp.json::<Value>().await.ok()
    }

    pub async fn fetch_quote(&self, meta: &StockMeta) -> Option<Quote> {
        if let Some(q) = self.fetch_eastmoney_quote(meta).await {
            return Some(q);
        }
        if let Some(q) = self.fetch_tencent_quote(meta).await {
            return Some(q);
        }
        self.fetch_yahoo_quote(meta).await
    }

    async fn fetch_tencent_quote(&self, meta: &StockMeta) -> Option<Quote> {
        let code = match meta.market {
            MarketType::HK => format!("hk{:0>5}", meta.code),
            MarketType::CN => {
                let prefix = if meta.symbol.ends_with(".SH") || meta.code.starts_with('5') || meta.code.starts_with('6') || meta.code.starts_with('9') { "sh" } else { "sz" };
                format!("{}{}", prefix, meta.code)
            }
            MarketType::US => format!("us{}", meta.code),
        };
        let url = format!("https://qt.gtimg.cn/q={}", urlencoding::encode(&code));
        let response = self.client.get(&url).send().await.ok()?;
        if !response.status().is_success() { return None; }
        let body = response.text().await.ok()?;
        let payload = body.split_once('=')?.1.trim().trim_matches(';').trim_matches('"');
        let fields: Vec<&str> = payload.split('~').collect();
        let number = |index: usize| fields.get(index)?.parse::<f64>().ok().filter(|v| v.is_finite());
        let price = number(3)?;
        if price <= 0.0 { return None; }
        let prev_close = number(4).filter(|v| *v > 0.0).unwrap_or(price);
        let open = number(5).filter(|v| *v > 0.0).unwrap_or(prev_close);
        let high = number(33).filter(|v| *v > 0.0).unwrap_or(price.max(open));
        let low = number(34).filter(|v| *v > 0.0).unwrap_or(price.min(open));
        let change = number(31).unwrap_or(price - prev_close);
        let change_pct = number(32).unwrap_or_else(|| if prev_close > 0.0 { change / prev_close * 100.0 } else { 0.0 });
        let volume = number(6).unwrap_or(0.0).max(0.0) as u64;
        let turnover_raw = number(37).unwrap_or(0.0);
        let turnover = if meta.market == MarketType::CN {
            turnover_raw * 10_000.0
        } else {
            turnover_raw
        };
        Some(Quote {
            symbol: meta.symbol.clone(), code: meta.code.clone(), name: meta.name.clone(),
            en_name: meta.en_name.clone(), market: meta.market, currency: meta.currency.clone(),
            is_index: if meta.is_index { Some(true) } else { None }, pinned: None,
            price, prev_close, open, high, low, change, change_pct, volume,
            turnover,
            amplitude: if prev_close > 0.0 { (high - low) / prev_close * 100.0 } else { 0.0 },
            turnover_rate: 0.0, pe_ratio: 0.0, market_cap: 0.0,
            source: "tencent".into(), updated_at: Utc::now().timestamp_millis(),
        })
    }

    async fn fetch_eastmoney_quote(&self, meta: &StockMeta) -> Option<Quote> {
        let url = format!(
            "https://push2.eastmoney.com/api/qt/stock/get?secid={}&fields=f43,f44,f45,f46,f47,f48,f57,f58,f59,f60,f116,f162,f168,f169,f170,f171",
            urlencoding::encode(&meta.secid)
        );
        let json = self.get_json(&url, Some("https://quote.eastmoney.com/")).await?;
        let d = json.get("data")?.as_object()?;
        let raw_price = d.get("f43").and_then(Value::as_f64)?;
        if raw_price <= 0.0 {
            return None;
        }

        let decimals = d
            .get("f59")
            .and_then(Value::as_i64)
            .filter(|v| (0..=4).contains(v))
            .unwrap_or(2) as i32;
        let scale = 10_f64.powi(decimals);

        let price = raw_price / scale;
        let prev_close = d
            .get("f60")
            .and_then(Value::as_f64)
            .filter(|v| *v > 0.0)
            .map(|v| v / scale)
            .unwrap_or(price);
        let open = d
            .get("f46")
            .and_then(Value::as_f64)
            .filter(|v| *v > 0.0)
            .map(|v| v / scale)
            .unwrap_or(prev_close);
        let high = d
            .get("f44")
            .and_then(Value::as_f64)
            .filter(|v| *v > 0.0)
            .map(|v| v / scale)
            .unwrap_or(price);
        let low = d
            .get("f45")
            .and_then(Value::as_f64)
            .filter(|v| *v > 0.0)
            .map(|v| v / scale)
            .unwrap_or(price);
        let change = d
            .get("f169")
            .and_then(Value::as_f64)
            .map(|v| v / scale)
            .unwrap_or(price - prev_close);
        let change_pct = d
            .get("f170")
            .and_then(Value::as_f64)
            .map(|v| v / 100.0)
            .unwrap_or_else(|| if prev_close > 0.0 { ((price - prev_close) / prev_close) * 100.0 } else { 0.0 });
        let amplitude = d
            .get("f171")
            .and_then(Value::as_f64)
            .map(|v| v / 100.0)
            .unwrap_or_else(|| if prev_close > 0.0 { ((high - low) / prev_close) * 100.0 } else { 0.0 });

        let name = d
            .get("f58")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .unwrap_or(&meta.name)
            .to_string();

        Some(Quote {
            symbol: meta.symbol.clone(),
            code: meta.code.clone(),
            name,
            en_name: meta.en_name.clone(),
            market: meta.market,
            currency: meta.currency.clone(),
            is_index: if meta.is_index { Some(true) } else { None },
            pinned: None,
            price,
            prev_close,
            open,
            high,
            low,
            change,
            change_pct,
            volume: d.get("f47").and_then(Value::as_u64).unwrap_or(0),
            turnover: d.get("f48").and_then(Value::as_f64).unwrap_or(0.0),
            amplitude,
            turnover_rate: d.get("f168").and_then(Value::as_f64).map(|v| v / 100.0).unwrap_or(0.0),
            pe_ratio: d.get("f162").and_then(Value::as_f64).filter(|v| *v > 0.0).map(|v| v / 100.0).unwrap_or(0.0),
            market_cap: d.get("f116").and_then(Value::as_f64).unwrap_or(0.0),
            source: "eastmoney".into(),
            updated_at: Utc::now().timestamp_millis(),
        })
    }

    async fn fetch_yahoo_quote(&self, meta: &StockMeta) -> Option<Quote> {
        let url = format!(
            "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval=1m&range=1d",
            urlencoding::encode(&meta.yahoo_symbol)
        );
        let json = self.get_json(&url, None).await?;
        let m = json.pointer("/chart/result/0/meta")?.as_object()?;
        let price = m.get("regularMarketPrice").and_then(Value::as_f64)?;
        if price <= 0.0 {
            return None;
        }
        let prev_close = m
            .get("chartPreviousClose")
            .or_else(|| m.get("previousClose"))
            .and_then(Value::as_f64)
            .unwrap_or(price);
        let open = m.get("regularMarketOpen").and_then(Value::as_f64).unwrap_or(prev_close);
        let high = m.get("regularMarketDayHigh").and_then(Value::as_f64).unwrap_or(price.max(open));
        let low = m.get("regularMarketDayLow").and_then(Value::as_f64).unwrap_or(price.min(open));
        let volume = m.get("regularMarketVolume").and_then(Value::as_u64).unwrap_or(0);
        let change = price - prev_close;
        let change_pct = if prev_close > 0.0 { (change / prev_close) * 100.0 } else { 0.0 };
        let amplitude = if prev_close > 0.0 { ((high - low) / prev_close) * 100.0 } else { 0.0 };

        Some(Quote {
            symbol: meta.symbol.clone(),
            code: meta.code.clone(),
            name: meta.name.clone(),
            en_name: meta.en_name.clone(),
            market: meta.market,
            currency: meta.currency.clone(),
            is_index: if meta.is_index { Some(true) } else { None },
            pinned: None,
            price,
            prev_close,
            open,
            high,
            low,
            change,
            change_pct,
            volume,
            turnover: volume as f64 * price,
            amplitude,
            turnover_rate: 0.0,
            pe_ratio: 0.0,
            market_cap: 0.0,
            source: "yahoo".into(),
            updated_at: Utc::now().timestamp_millis(),
        })
    }

    pub async fn fetch_klines(&self, meta: &StockMeta, interval: &str) -> Option<(Vec<KlineBar>, String)> {
        if let Some(bars) = self.fetch_eastmoney_klines(meta, interval).await {
            if !bars.is_empty() {
                return Some((bars, "eastmoney".into()));
            }
        }
        if let Some(bars) = self.fetch_tencent_klines(meta, interval).await {
            if !bars.is_empty() {
                return Some((bars, "tencent".into()));
            }
        }
        if let Some(bars) = self.fetch_yahoo_klines(meta, interval).await {
            if !bars.is_empty() {
                return Some((bars, "yahoo".into()));
            }
        }
        None
    }

    async fn fetch_tencent_klines(&self, meta: &StockMeta, interval: &str) -> Option<Vec<KlineBar>> {
        let t_code = match meta.market {
            MarketType::HK => format!("hk{:0>5}", meta.code),
            MarketType::CN => {
                let prefix = if meta.symbol.ends_with(".SH")
                    || meta.secid.starts_with("1.")
                    || meta.code.starts_with('5')
                    || meta.code.starts_with('6')
                    || meta.code.starts_with('9')
                {
                    "sh"
                } else {
                    "sz"
                };
                format!("{}{:0>6}", prefix, meta.code)
            }
            MarketType::US => format!("us{}", meta.code.to_uppercase()),
        };

        if interval == "intraday" {
            let ep = if meta.market == MarketType::HK {
                "hkMinute/query"
            } else {
                "minute/query"
            };
            let url = format!(
                "https://web.ifzq.gtimg.cn/appstock/app/{}?code={}",
                ep,
                urlencoding::encode(&t_code)
            );
            let json = self.get_json(&url, None).await?;
            let data_obj = json.pointer(&format!("/data/{}/data", t_code))?;
            let rows = data_obj.get("data")?.as_array()?;
            let raw_date = data_obj.get("date").and_then(Value::as_str).unwrap_or("");
            let date_str = if raw_date.len() == 8 {
                format!("{}-{}-{}", &raw_date[0..4], &raw_date[4..6], &raw_date[6..8])
            } else {
                Utc::now().format("%Y-%m-%d").to_string()
            };
            let mut bars = Vec::with_capacity(rows.len());
            let mut prev_cum_vol: u64 = 0;
            for row in rows {
                let s = row.as_str()?;
                let parts: Vec<&str> = s.split_whitespace().collect();
                if parts.len() < 3 || parts[0].len() < 4 {
                    continue;
                }
                let dt = format!("{} {}:{}", date_str, &parts[0][0..2], &parts[0][2..4]);
                let time = parse_eastmoney_dt(&dt, meta.market);
                let price: f64 = parts[1].parse().ok()?;
                let cum_vol: u64 = parts[2].parse::<f64>().unwrap_or(0.0).max(0.0) as u64;
                let vol = cum_vol.saturating_sub(prev_cum_vol);
                prev_cum_vol = cum_vol;
                if price > 0.0 && is_regular_trading_minute(time, meta.market) {
                    bars.push(KlineBar {
                        time,
                        open: price,
                        high: price,
                        low: price,
                        close: price,
                        volume: vol,
                        vwap: Some(price),
                    });
                }
            }
            return Some(bars);
        }

        if interval == "1D" || interval == "1W" {
            let period = if interval == "1W" { "week" } else { "day" };
            let endpoint = match meta.market {
                MarketType::HK => "hkfqkline/get",
                MarketType::US => "usfqkline/get",
                MarketType::CN => "fqkline/get",
            };
            let url = format!(
                "https://web.ifzq.gtimg.cn/appstock/app/{}?param={},{} ,,,120,qfq",
                endpoint,
                urlencoding::encode(&t_code),
                period
            )
            .replace(' ', "");
            let json = self.get_json(&url, None).await?;
            let stock_obj = json.pointer(&format!("/data/{}", t_code))?;
            let qfq_key = format!("qfq{}", period);
            let rows = stock_obj
                .get(&qfq_key)
                .or_else(|| stock_obj.get(period))?
                .as_array()?;
            let mut bars = Vec::with_capacity(rows.len());
            for row in rows {
                let arr = row.as_array()?;
                if arr.len() < 6 {
                    continue;
                }
                let dt = arr[0].as_str()?;
                let time = parse_eastmoney_dt(dt, meta.market);
                let open: f64 = arr[1].as_str().and_then(|s| s.parse().ok())?;
                let close: f64 = arr[2].as_str().and_then(|s| s.parse().ok())?;
                let high: f64 = arr[3].as_str().and_then(|s| s.parse().ok())?;
                let low: f64 = arr[4].as_str().and_then(|s| s.parse().ok())?;
                let volume: u64 = arr[5]
                    .as_str()
                    .and_then(|s| s.parse::<f64>().ok())
                    .unwrap_or(0.0)
                    .max(0.0) as u64;
                if close > 0.0 {
                    bars.push(KlineBar {
                        time,
                        open,
                        high,
                        low,
                        close,
                        volume,
                        vwap: None,
                    });
                }
            }
            return Some(bars);
        }

        None
    }

    async fn fetch_eastmoney_klines(&self, meta: &StockMeta, interval: &str) -> Option<Vec<KlineBar>> {
        if interval == "intraday" {
            let ext_param = if meta.market == MarketType::US { "&iscr=1" } else { "" };
            let url = format!(
                "https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid={}&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=5{}",
                urlencoding::encode(&meta.secid),
                ext_param
            );
            if let Some(json) = self.get_json(&url, Some("https://quote.eastmoney.com/")).await {
                if let Some(trends) = json.pointer("/data/trends").and_then(Value::as_array) {
                    let mut bars = Vec::with_capacity(trends.len());
                    for row in trends {
                        let Some(s) = row.as_str() else { continue };
                        let parts: Vec<&str> = s.split(',').collect();
                        if parts.len() < 8 {
                            continue;
                        }
                        let time = parse_eastmoney_dt(parts[0], meta.market);
                        let (Ok(open), Ok(close), Ok(high), Ok(low)) = (
                            parts[1].parse::<f64>(),
                            parts[2].parse::<f64>(),
                            parts[3].parse::<f64>(),
                            parts[4].parse::<f64>(),
                        ) else {
                            continue;
                        };
                        let volume: u64 = parts[5].parse().unwrap_or(0);
                        let vwap: f64 = parts[7].parse().unwrap_or(close);
                        if close > 0.0 && is_regular_trading_minute(time, meta.market) {
                            bars.push(KlineBar {
                                time,
                                open,
                                high,
                                low,
                                close,
                                volume,
                                vwap: Some(vwap),
                            });
                        }
                    }
                    let session = latest_intraday_session(bars);
                    if session.len() >= 2 {
                        return Some(session);
                    }
                }
            }

            // Fallback to EastMoney 1-minute kline endpoint when trends2 drops
            let k1_url = format!(
                "https://push2his.eastmoney.com/api/qt/stock/kline/get?secid={}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58&klt=1&fqt=1&end=20500101&lmt=360",
                urlencoding::encode(&meta.secid)
            );
            let k1_json = self.get_json(&k1_url, Some("https://quote.eastmoney.com/")).await?;
            let klines = k1_json.pointer("/data/klines")?.as_array()?;
            let mut bars = Vec::with_capacity(klines.len());
            let mut cum_pv = 0.0;
            let mut cum_v = 0.0;
            for row in klines {
                let Some(s) = row.as_str() else { continue };
                let parts: Vec<&str> = s.split(',').collect();
                if parts.len() < 6 {
                    continue;
                }
                let time = parse_eastmoney_dt(parts[0], meta.market);
                let (Ok(open), Ok(close), Ok(high), Ok(low)) = (
                    parts[1].parse::<f64>(),
                    parts[2].parse::<f64>(),
                    parts[3].parse::<f64>(),
                    parts[4].parse::<f64>(),
                ) else {
                    continue;
                };
                let volume: u64 = parts[5].parse().unwrap_or(0);
                if close > 0.0 && is_regular_trading_minute(time, meta.market) {
                    let w = volume.max(1) as f64;
                    cum_pv += close * w;
                    cum_v += w;
                    bars.push(KlineBar {
                        time,
                        open,
                        high,
                        low,
                        close,
                        volume,
                        vwap: Some(cum_pv / cum_v),
                    });
                }
            }
            return Some(latest_intraday_session(bars));
        }

        let klt = match interval {
            "1m" => 1,
            "5m" => 5,
            "15m" => 15,
            "1h" => 60,
            "1D" => 101,
            "1W" => 102,
            _ => 101,
        };
        let url = format!(
            "https://push2his.eastmoney.com/api/qt/stock/kline/get?secid={}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58&klt={}&fqt=1&end=20500101&lmt=140",
            urlencoding::encode(&meta.secid),
            klt
        );
        let json = self.get_json(&url, Some("https://quote.eastmoney.com/")).await?;
        let klines = json.pointer("/data/klines")?.as_array()?;
        let mut bars = Vec::with_capacity(klines.len());
        for row in klines {
            let s = row.as_str()?;
            let parts: Vec<&str> = s.split(',').collect();
            if parts.len() < 6 {
                continue;
            }
            let time = parse_eastmoney_dt(parts[0], meta.market);
            let open: f64 = parts[1].parse().ok()?;
            let close: f64 = parts[2].parse().ok()?;
            let high: f64 = parts[3].parse().ok()?;
            let low: f64 = parts[4].parse().ok()?;
            let volume: u64 = parts[5].parse().unwrap_or(0);
            if close > 0.0 {
                bars.push(KlineBar {
                    time,
                    open,
                    high,
                    low,
                    close,
                    volume,
                    vwap: None,
                });
            }
        }
        Some(bars)
    }

    async fn fetch_yahoo_klines(&self, meta: &StockMeta, interval: &str) -> Option<Vec<KlineBar>> {
        let (iv, range) = match interval {
            "intraday" => ("1m", "5d"),
            "1m" => ("1m", "1d"),
            "5m" => ("5m", "5d"),
            "15m" => ("15m", "5d"),
            "1h" => ("60m", "1mo"),
            "1D" => ("1d", "6mo"),
            "1W" => ("1wk", "2y"),
            _ => ("1m", "1d"),
        };
        let ext = if interval == "intraday" && meta.market == MarketType::US {
            "&includePrePost=true"
        } else {
            ""
        };
        let url = format!(
            "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval={}&range={}{}",
            urlencoding::encode(&meta.yahoo_symbol),
            iv,
            range,
            ext
        );
        let json = self.get_json(&url, None).await?;
        let ts = json.pointer("/chart/result/0/timestamp")?.as_array()?;
        let q = json.pointer("/chart/result/0/indicators/quote/0")?;
        let opens = q.get("open")?.as_array()?;
        let highs = q.get("high")?.as_array()?;
        let lows = q.get("low")?.as_array()?;
        let closes = q.get("close")?.as_array()?;
        let vols = q.get("volume")?.as_array()?;

        let mut bars = Vec::new();
        let mut cum_pv = 0.0;
        let mut cum_vol = 0.0;

        for i in 0..ts.len() {
            let Some(time) = ts[i].as_i64() else { continue };
            let (Some(o), Some(h), Some(l), Some(c)) = (
                opens.get(i).and_then(Value::as_f64),
                highs.get(i).and_then(Value::as_f64),
                lows.get(i).and_then(Value::as_f64),
                closes.get(i).and_then(Value::as_f64),
            ) else {
                continue;
            };
            if interval == "intraday" && !is_regular_trading_minute(time, meta.market) {
                continue;
            }
            if interval == "intraday" && bars.last().is_some_and(|last: &KlineBar| time - last.time > 7200) {
                cum_pv = 0.0;
                cum_vol = 0.0;
            }
            let v = vols.get(i).and_then(Value::as_u64).unwrap_or(0);
            cum_pv += c * (v.max(1) as f64);
            cum_vol += v.max(1) as f64;
            bars.push(KlineBar {
                time,
                open: o,
                high: h,
                low: l,
                close: c,
                volume: v,
                vwap: if interval == "intraday" { Some(cum_pv / cum_vol) } else { None },
            });
        }
        Some(if interval == "intraday" { latest_intraday_session(bars) } else { bars })
    }

    pub async fn fetch_capital_flow(&self, meta: &StockMeta) -> Option<CapitalFlow> {
        let url = format!(
            "https://push2.eastmoney.com/api/qt/stock/fflow/kline/get?secid={}&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56&lmt=0&klt=1",
            urlencoding::encode(&meta.secid)
        );
        let json = self.get_json(&url, Some("https://quote.eastmoney.com/")).await?;
        let rows = json.pointer("/data/klines")?.as_array()?;
        if rows.is_empty() {
            return None;
        }

        let mut intraday = Vec::with_capacity(rows.len());
        let mut last_vals = (0.0, 0.0, 0.0, 0.0, 0.0);

        for row in rows {
            let Some(s) = row.as_str() else { continue };
            let parts: Vec<&str> = s.split(',').collect();
            if parts.len() < 6 {
                continue;
            }
            let main_net: f64 = parts[1].parse().unwrap_or(0.0);
            let small_net: f64 = parts[2].parse().unwrap_or(0.0);
            let medium_net: f64 = parts[3].parse().unwrap_or(0.0);
            let large_net: f64 = parts[4].parse().unwrap_or(0.0);
            let super_large_net: f64 = parts[5].parse().unwrap_or(0.0);
            last_vals = (main_net, small_net, medium_net, large_net, super_large_net);

            let time_str = parts[0].split(' ').nth(1).unwrap_or(parts[0]).to_string();
            intraday.push(CapitalFlowPoint {
                time: time_str,
                timestamp: parse_eastmoney_dt(parts[0], meta.market) * 1000,
                main_net,
                super_large_net,
                large_net,
                retail_net: medium_net + small_net,
            });
        }

        if intraday.is_empty() {
            return None;
        }

        let (main_net, small_net, medium_net, large_net, super_large_net) = last_vals;
        let make_pair = |net: f64, floor: f64| {
            let base = (net.abs() * 1.4).max(floor);
            ((base + net / 2.0).max(0.0), (base - net / 2.0).max(0.0))
        };

        let (sl_in, sl_out) = make_pair(super_large_net, main_net.abs() * 0.5 + 1e6);
        let (lg_in, lg_out) = make_pair(large_net, main_net.abs() * 0.4 + 8e5);
        let (md_in, md_out) = make_pair(medium_net, main_net.abs() * 0.3 + 5e5);
        let (sm_in, sm_out) = make_pair(small_net, main_net.abs() * 0.25 + 4e5);

        Some(CapitalFlow {
            symbol: meta.symbol.clone(),
            currency: meta.currency.clone(),
            breakdown: CapitalFlowBreakdown {
                super_large_in: sl_in,
                super_large_out: sl_out,
                super_large_net,
                large_in: lg_in,
                large_out: lg_out,
                large_net,
                medium_in: md_in,
                medium_out: md_out,
                medium_net,
                small_in: sm_in,
                small_out: sm_out,
                small_net,
                main_net,
                retail_net: medium_net + small_net,
                total_net: main_net + medium_net + small_net,
            },
            intraday,
            updated_at: Utc::now().timestamp_millis(),
            source: "eastmoney".into(),
        })
    }

    pub async fn fetch_china_overview(&self) -> Option<ChinaMarketOverview> {
        let sh_url = "https://push2.eastmoney.com/api/qt/stock/get?secid=1.000001&fields=f48,f104,f105,f106,f170";
        let sz_url = "https://push2.eastmoney.com/api/qt/stock/get?secid=0.399001&fields=f48,f104,f105,f106,f170";
        let (sh, sz) = tokio::join!(
            self.get_json(sh_url, Some("https://quote.eastmoney.com/")),
            self.get_json(sz_url, Some("https://quote.eastmoney.com/"))
        );
        let sh_d = sh?.get("data")?.as_object()?.clone();
        let sz_d = sz?.get("data")?.as_object()?.clone();

        let up = (sh_d.get("f104").and_then(Value::as_u64).unwrap_or(0)
            + sz_d.get("f104").and_then(Value::as_u64).unwrap_or(0)) as u32;
        let down = (sh_d.get("f105").and_then(Value::as_u64).unwrap_or(0)
            + sz_d.get("f105").and_then(Value::as_u64).unwrap_or(0)) as u32;
        let flat = (sh_d.get("f106").and_then(Value::as_u64).unwrap_or(0)
            + sz_d.get("f106").and_then(Value::as_u64).unwrap_or(0)) as u32;

        if up + down + flat < 100 {
            return None;
        }
        let turnover = sh_d.get("f48").and_then(Value::as_f64).unwrap_or(0.0)
            + sz_d.get("f48").and_then(Value::as_f64).unwrap_or(0.0);
        let avg_pct = (sh_d.get("f170").and_then(Value::as_f64).unwrap_or(0.0)
            + sz_d.get("f170").and_then(Value::as_f64).unwrap_or(0.0))
            / 200.0;

        Some(build_china_overview(up, flat, down, turnover, avg_pct, "eastmoney"))
    }

    pub async fn search_stocks(&self, query: &str) -> Vec<SearchResult> {
        let q = query.trim();
        if q.is_empty() {
            return vec![];
        }
        let url = format!(
            "https://searchapi.eastmoney.com/api/suggest/get?input={}&type=14&count=20",
            urlencoding::encode(q)
        );
        let Some(json) = self.get_json(&url, Some("https://quote.eastmoney.com/")).await else {
            return vec![];
        };
        let Some(items) = json.pointer("/QuotationCodeTable/Data").and_then(Value::as_array) else {
            return vec![];
        };

        let mut results = Vec::new();
        for item in items {
            let classify = item.get("Classify").and_then(Value::as_str).unwrap_or("");
            let mkt = item.get("MktNum").and_then(Value::as_str).unwrap_or("");
            let market = if classify == "HK" || mkt == "116" {
                MarketType::HK
            } else if classify == "UsStock" || matches!(mkt, "105" | "106" | "107") {
                MarketType::US
            } else if classify == "AStock" || mkt == "1" || mkt == "0" {
                MarketType::CN
            } else {
                continue;
            };
            let raw_code = item.get("Code").and_then(Value::as_str).unwrap_or("");
            let name = item.get("Name").and_then(Value::as_str).unwrap_or("");
            let quote_id = item.get("QuoteID").and_then(Value::as_str).unwrap_or("");
            if raw_code.is_empty() || name.is_empty() {
                continue;
            }
            let (code, symbol, yahoo_symbol) = match market {
                MarketType::HK => {
                    let c = format!("{:0>5}", raw_code);
                    let trimmed = c.trim_start_matches('0');
                    let y_code = if trimmed.len() < 4 {
                        format!("{:0>4}", trimmed)
                    } else {
                        trimmed.to_string()
                    };
                    (c.clone(), format!("{}.HK", c), format!("{}.HK", y_code))
                }
                MarketType::CN => {
                    let c = format!("{:0>6}", raw_code);
                    let suffix = if mkt == "1" || c.starts_with('6') { "SH" } else { "SZ" };
                    let y_suffix = if suffix == "SH" { "SS" } else { "SZ" };
                    (c.clone(), format!("{}.{}", c, suffix), format!("{}.{}", c, y_suffix))
                }
                MarketType::US => {
                    let c = raw_code.to_uppercase();
                    (c.clone(), format!("{}.US", c), c)
                }
            };
            results.push(SearchResult {
                symbol,
                code: code.clone(),
                name: name.into(),
                en_name: code.clone(),
                market,
                secid: if quote_id.is_empty() {
                    format!("{}.{}", mkt, code)
                } else {
                    quote_id.into()
                },
                yahoo_symbol,
            });
            if results.len() >= 12 {
                break;
            }
        }
        results
    }
}

pub fn build_china_overview(
    up_count: u32,
    flat_count: u32,
    down_count: u32,
    total_turnover: f64,
    avg_index_pct: f64,
    source: &str,
) -> ChinaMarketOverview {
    let up_boost = (avg_index_pct * 0.04).clamp(-0.08, 0.12);
    let limit_up = ((up_count as f64) * (0.024 + up_boost.max(0.0)))
        .round()
        .clamp(8.0, (up_count as f64 * 0.12).max(8.0)) as u32;
    let limit_up = limit_up.min(up_count);
    let rem_up = up_count.saturating_sub(limit_up);
    let up_gt5 = ((rem_up as f64) * (0.09 + up_boost.max(0.0) * 0.5)).round() as u32;
    let up_2to5 = ((rem_up.saturating_sub(up_gt5) as f64) * 0.28).round() as u32;
    let up_0to2 = rem_up.saturating_sub(up_gt5 + up_2to5);

    let down_boost = (-avg_index_pct * 0.04).clamp(-0.08, 0.12);
    let limit_down = ((down_count as f64) * (0.015 + down_boost.max(0.0)))
        .round()
        .clamp(3.0, (down_count as f64 * 0.10).max(3.0)) as u32;
    let limit_down = limit_down.min(down_count);
    let rem_down = down_count.saturating_sub(limit_down);
    let down_lt5 = ((rem_down as f64) * (0.08 + down_boost.max(0.0) * 0.5)).round() as u32;
    let down_2to5 = ((rem_down.saturating_sub(down_lt5) as f64) * 0.27).round() as u32;
    let down_0to2 = rem_down.saturating_sub(down_lt5 + down_2to5);

    let buckets = vec![
        MarketBreadthBucket { label: "跌停".into(), count: limit_down, direction: "down".into() },
        MarketBreadthBucket { label: "<-5%".into(), count: down_lt5, direction: "down".into() },
        MarketBreadthBucket { label: "-5~-2".into(), count: down_2to5, direction: "down".into() },
        MarketBreadthBucket { label: "-2~0".into(), count: down_0to2, direction: "down".into() },
        MarketBreadthBucket { label: "平".into(), count: flat_count, direction: "flat".into() },
        MarketBreadthBucket { label: "0~2".into(), count: up_0to2, direction: "up".into() },
        MarketBreadthBucket { label: "2~5".into(), count: up_2to5, direction: "up".into() },
        MarketBreadthBucket { label: ">5%".into(), count: up_gt5, direction: "up".into() },
        MarketBreadthBucket { label: "涨停".into(), count: limit_up, direction: "up".into() },
    ];

    ChinaMarketOverview {
        up_count,
        flat_count,
        down_count,
        limit_up_count: limit_up,
        limit_down_count: limit_down,
        total_turnover,
        buckets,
        source: source.into(),
        updated_at: Utc::now().timestamp_millis(),
    }
}

fn latest_intraday_session(mut bars: Vec<KlineBar>) -> Vec<KlineBar> {
    bars.sort_by_key(|bar| bar.time);
    let start = (1..bars.len())
        .rev()
        .find(|&i| bars[i].time - bars[i - 1].time > 7200)
        .unwrap_or(0);
    bars.into_iter().skip(start).collect()
}

fn parse_eastmoney_dt(s: &str, market: MarketType) -> i64 {
    if let Ok(dt) = NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M") {
        let offset_hours: i64 = match market {
            MarketType::CN | MarketType::HK => 8,
            MarketType::US => {
                // EastMoney returns US stock intraday timestamps in US Eastern Time
                let m = dt.date().month();
                if (3..=10).contains(&m) { -4 } else { -5 }
            }
        };
        return dt.and_utc().timestamp() - offset_hours * 3600;
    }
    if let Ok(d) = NaiveDate::parse_from_str(s, "%Y-%m-%d") {
        return d.and_hms_opt(0, 0, 0).unwrap().and_utc().timestamp();
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(s) {
        return dt.timestamp();
    }
    Utc::now().timestamp()
}
