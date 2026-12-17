use crate::models::{MarketType, StockMeta};

fn mk(
    symbol: &str,
    code: &str,
    name: &str,
    en_name: &str,
    market: MarketType,
    currency: &str,
    secid: &str,
    yahoo_symbol: &str,
    base_price: f64,
    lot_size: u64,
    is_index: bool,
) -> StockMeta {
    StockMeta {
        symbol: symbol.into(),
        code: code.into(),
        name: name.into(),
        en_name: en_name.into(),
        market,
        currency: currency.into(),
        secid: secid.into(),
        yahoo_symbol: yahoo_symbol.into(),
        base_price,
        lot_size,
        is_index,
    }
}

pub fn default_indices() -> Vec<StockMeta> {
    vec![
        mk("000001.SH", "000001", "上证指数", "SSE Composite", MarketType::CN, "CNY", "1.000001", "000001.SS", 3385.6, 1, true),
        mk("399001.SZ", "399001", "深证成指", "SZSE Component", MarketType::CN, "CNY", "0.399001", "399001.SZ", 10680.4, 1, true),
        mk("399006.SZ", "399006", "创业板指", "ChiNext", MarketType::CN, "CNY", "0.399006", "399006.SZ", 2232.8, 1, true),
        mk("^HSI", "HSI", "恒生指数", "Hang Seng Index", MarketType::HK, "HKD", "100.HSI", "^HSI", 20150.0, 1, true),
        mk("^HSTECH", "HSTECH", "恒生科技", "Hang Seng TECH", MarketType::HK, "HKD", "124.HSTECH", "HSTECH.HK", 4520.0, 1, true),
        mk("^IXIC", "IXIC", "纳斯达克", "NASDAQ", MarketType::US, "USD", "100.NDX", "^IXIC", 19850.0, 1, true),
        mk("^SPX", "SPX", "标普500", "S&P 500", MarketType::US, "USD", "100.SPX", "^GSPC", 6050.0, 1, true),
    ]
}

pub fn default_stocks() -> Vec<StockMeta> {
    vec![
        // Hong Kong
        mk("00700.HK", "00700", "腾讯控股", "Tencent", MarketType::HK, "HKD", "116.00700", "0700.HK", 418.6, 100, false),
        mk("09988.HK", "09988", "阿里巴巴-W", "Alibaba", MarketType::HK, "HKD", "116.09988", "9988.HK", 88.45, 100, false),
        mk("03690.HK", "03690", "美团-W", "Meituan", MarketType::HK, "HKD", "116.03690", "3690.HK", 162.8, 100, false),
        mk("01810.HK", "01810", "小米集团-W", "Xiaomi", MarketType::HK, "HKD", "116.01810", "1810.HK", 31.25, 200, false),
        mk("00981.HK", "00981", "中芯国际", "SMIC", MarketType::HK, "HKD", "116.00981", "0981.HK", 28.9, 500, false),
        mk("01211.HK", "01211", "比亚迪股份", "BYD", MarketType::HK, "HKD", "116.01211", "1211.HK", 274.4, 500, false),
        mk("09618.HK", "09618", "京东集团-SW", "JD.com", MarketType::HK, "HKD", "116.09618", "9618.HK", 144.2, 50, false),
        // US
        mk("NVDA.US", "NVDA", "英伟达", "NVIDIA", MarketType::US, "USD", "105.NVDA", "NVDA", 138.6, 1, false),
        mk("AAPL.US", "AAPL", "苹果", "Apple", MarketType::US, "USD", "105.AAPL", "AAPL", 248.1, 1, false),
        mk("TSLA.US", "TSLA", "特斯拉", "Tesla", MarketType::US, "USD", "105.TSLA", "TSLA", 424.8, 1, false),
        mk("MSFT.US", "MSFT", "微软", "Microsoft", MarketType::US, "USD", "105.MSFT", "MSFT", 446.2, 1, false),
        mk("AMZN.US", "AMZN", "亚马逊", "Amazon", MarketType::US, "USD", "105.AMZN", "AMZN", 227.4, 1, false),
        mk("META.US", "META", "Meta", "Meta Platforms", MarketType::US, "USD", "105.META", "META", 620.5, 1, false),
        mk("GOOGL.US", "GOOGL", "谷歌-A", "Alphabet", MarketType::US, "USD", "105.GOOGL", "GOOGL", 192.3, 1, false),
    ]
}

pub fn extra_searchable_stocks() -> Vec<StockMeta> {
    vec![
        mk("09868.HK", "09868", "小鹏汽车-W", "XPeng", MarketType::HK, "HKD", "116.09868", "9868.HK", 49.5, 100, false),
        mk("02015.HK", "02015", "理想汽车-W", "Li Auto", MarketType::HK, "HKD", "116.02015", "2015.HK", 92.8, 100, false),
        mk("00388.HK", "00388", "香港交易所", "HKEX", MarketType::HK, "HKD", "116.00388", "0388.HK", 302.6, 100, false),
        mk("00005.HK", "00005", "汇丰控股", "HSBC Holdings", MarketType::HK, "HKD", "116.00005", "0005.HK", 74.9, 400, false),
        // Curated listing metadata avoids losing the exchange identifier returned by search.
        mk("00625.HK", "00625", "希音-W", "SHEIN", MarketType::HK, "HKD", "116.00625", "625.HK", 32.82, 100, false),
        mk("AMD.US", "AMD", "超威半导体", "AMD", MarketType::US, "USD", "105.AMD", "AMD", 126.4, 1, false),
        mk("AVGO.US", "AVGO", "博通", "Broadcom", MarketType::US, "USD", "105.AVGO", "AVGO", 224.8, 1, false),
        mk("BABA.US", "BABA", "阿里巴巴", "Alibaba ADR", MarketType::US, "USD", "106.BABA", "BABA", 89.2, 1, false),
        mk("PDD.US", "PDD", "拼多多", "PDD Holdings", MarketType::US, "USD", "105.PDD", "PDD", 104.5, 1, false),
        mk("PLTR.US", "PLTR", "Palantir", "Palantir", MarketType::US, "USD", "105.PLTR", "PLTR", 74.2, 1, false),
        mk("COIN.US", "COIN", "Coinbase", "Coinbase", MarketType::US, "USD", "105.COIN", "COIN", 312.5, 1, false),
    ]
}
