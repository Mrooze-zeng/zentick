use chrono::{Datelike, DateTime, FixedOffset, Timelike, Utc, Weekday};

use crate::models::{MarketStatus, MarketType, SessionBadge};

fn offset_hours(market: MarketType, month: u32) -> i32 {
    match market {
        MarketType::CN | MarketType::HK => 8,
        MarketType::US => {
            if (3..=10).contains(&month) {
                -4
            } else {
                -5
            }
        }
    }
}

pub fn is_valid_trading_minute(unix_sec: i64, market: MarketType) -> bool {
    let Some(utc) = DateTime::<Utc>::from_timestamp(unix_sec, 0) else {
        return false;
    };
    let off = FixedOffset::east_opt(offset_hours(market, utc.month()) * 3600).unwrap();
    let local = utc.with_timezone(&off);
    let mins = local.hour() * 60 + local.minute();
    match market {
        MarketType::CN => match local.weekday() {
            Weekday::Sun => false,
            Weekday::Sat => mins <= 150,
            _ => (555..=690).contains(&mins) || (780..=900).contains(&mins) || mins >= 1260 || mins <= 150,
        },
        MarketType::HK => match local.weekday() {
            Weekday::Sun => false,
            Weekday::Sat => mins <= 180,
            _ => (555..=720).contains(&mins) || (780..=960).contains(&mins) || mins >= 1035 || mins <= 180,
        },
        MarketType::US => match local.weekday() {
            Weekday::Sat => false,
            Weekday::Sun => mins >= 1200,
            Weekday::Fri => mins <= 1200,
            _ => true,
        },
    }
}

pub fn is_regular_trading_minute(unix_sec: i64, market: MarketType) -> bool {
    let Some(utc) = DateTime::<Utc>::from_timestamp(unix_sec, 0) else {
        return false;
    };
    let offset = FixedOffset::east_opt(offset_hours(market, utc.month()) * 3600).unwrap();
    let local = utc.with_timezone(&offset);
    if matches!(local.weekday(), Weekday::Sat | Weekday::Sun) {
        return false;
    }
    let mins = local.hour() * 60 + local.minute();
    match market {
        MarketType::CN => (570..=690).contains(&mins) || (780..=900).contains(&mins),
        MarketType::HK => (570..=720).contains(&mins) || (780..=960).contains(&mins),
        MarketType::US => (570..=960).contains(&mins),
    }
}

pub fn is_regular_session_open(market: MarketType) -> bool {
    let now = Utc::now();
    let offset = FixedOffset::east_opt(offset_hours(market, now.month()) * 3600).unwrap();
    let local = now.with_timezone(&offset);
    if matches!(local.weekday(), Weekday::Sat | Weekday::Sun) {
        return false;
    }
    let mins = local.hour() * 60 + local.minute();
    match market {
        MarketType::CN => (570..690).contains(&mins) || (780..900).contains(&mins),
        MarketType::HK => (570..720).contains(&mins) || (780..960).contains(&mins),
        MarketType::US => (570..960).contains(&mins),
    }
}

pub fn get_valid_intraday_timestamps(market: MarketType) -> Vec<i64> {
    let now = Utc::now();
    let off_sec = offset_hours(market, now.month()) * 3600;
    let off = FixedOffset::east_opt(off_sec).unwrap();
    let local = now.with_timezone(&off);

    let mins = local.hour() * 60 + local.minute();
    let session_end = match market {
        MarketType::CN => 900,
        MarketType::HK | MarketType::US => 960,
    };

    let mut date = local.date_naive();
    let mut cutoff_min: u32 = 9999;

    match local.weekday() {
        Weekday::Sat => date = date.pred_opt().unwrap(),
        Weekday::Sun => date = date.pred_opt().unwrap().pred_opt().unwrap(),
        _ => {
            if mins < 570 {
                let back = if local.weekday() == Weekday::Mon { 3 } else { 1 };
                for _ in 0..back {
                    date = date.pred_opt().unwrap();
                }
            } else if mins <= session_end {
                cutoff_min = mins;
            }
        }
    }

    let midnight_naive = date.and_hms_opt(0, 0, 0).unwrap();
    let midnight_utc_sec = midnight_naive.and_utc().timestamp() - off_sec as i64;

    let ranges: &[(u32, u32)] = match market {
        MarketType::CN => &[(570, 690), (780, 900)],
        MarketType::HK => &[(570, 720), (780, 960)],
        MarketType::US => &[(570, 960)],
    };

    let mut ts = Vec::with_capacity(392);
    for &(start_m, end_m) in ranges {
        for m in start_m..=end_m {
            if m > cutoff_min {
                break;
            }
            ts.push(midnight_utc_sec + (m as i64) * 60);
        }
    }

    if ts.len() < 2 {
        let start_m = ranges[0].0 as i64;
        return vec![
            midnight_utc_sec + start_m * 60,
            midnight_utc_sec + (start_m + 1) * 60,
        ];
    }

    ts
}

pub fn compute_market_status(data_mode: &str) -> MarketStatus {
    let now = Utc::now();
    let hk_off = FixedOffset::east_opt(8 * 3600).unwrap();
    let hk_now = now.with_timezone(&hk_off);
    let hk_wd = hk_now.weekday();
    let hk_mins = hk_now.hour() * 60 + hk_now.minute();
    let is_wk = !matches!(hk_wd, Weekday::Sat | Weekday::Sun);

    let cn = if !is_wk {
        SessionBadge { status: "closed".into(), label: "已休市".into() }
    } else if (555..570).contains(&hk_mins) {
        SessionBadge { status: "pre_market".into(), label: "集合竞价".into() }
    } else if (570..690).contains(&hk_mins) || (780..900).contains(&hk_mins) {
        SessionBadge { status: "trading".into(), label: "交易中".into() }
    } else if (690..780).contains(&hk_mins) {
        SessionBadge { status: "noon_break".into(), label: "午间休市".into() }
    } else {
        SessionBadge { status: "closed".into(), label: "已休市".into() }
    };

    let hk = if !is_wk {
        SessionBadge { status: "closed".into(), label: "已休市".into() }
    } else if (540..570).contains(&hk_mins) {
        SessionBadge { status: "pre_market".into(), label: "竞价时段".into() }
    } else if (570..720).contains(&hk_mins) || (780..960).contains(&hk_mins) {
        SessionBadge { status: "trading".into(), label: "交易中".into() }
    } else if (720..780).contains(&hk_mins) {
        SessionBadge { status: "noon_break".into(), label: "午间休市".into() }
    } else {
        SessionBadge { status: "closed".into(), label: "已休市".into() }
    };

    let us_off = FixedOffset::east_opt(offset_hours(MarketType::US, now.month()) * 3600).unwrap();
    let us_now = now.with_timezone(&us_off);
    let us_wk = !matches!(us_now.weekday(), Weekday::Sat | Weekday::Sun);
    let us_mins = us_now.hour() * 60 + us_now.minute();

    let us = if !us_wk {
        SessionBadge { status: "closed".into(), label: "已休市".into() }
    } else if (240..570).contains(&us_mins) {
        SessionBadge { status: "pre_market".into(), label: "盘前交易".into() }
    } else if (570..960).contains(&us_mins) {
        SessionBadge { status: "trading".into(), label: "交易中".into() }
    } else if (960..1200).contains(&us_mins) {
        SessionBadge { status: "after_hours".into(), label: "盘后交易".into() }
    } else {
        SessionBadge { status: "closed".into(), label: "已休市".into() }
    };

    MarketStatus {
        cn,
        hk,
        us,
        server_time: now.timestamp_millis(),
        data_mode: data_mode.into(),
    }
}
