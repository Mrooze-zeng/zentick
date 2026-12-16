import React, { useEffect, useRef, useState } from 'react';
import {
  ColorType,
  CrosshairMode,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  LineStyle,
  PriceScaleMode,
  UTCTimestamp,
  createChart,
} from 'lightweight-charts';
import { ColorScheme, KlineBar, KlineInterval, Quote } from '../types';
import {
  formatPct,
  formatPrice,
  getChangeTextClass,
  getSourceLabel,
  getTrendColors,
} from '../utils/format';

interface ChartPanelProps {
  symbol: string;
  quote: Quote | null;
  colorScheme: ColorScheme;
  fetchKlines: (symbol: string, interval: KlineInterval) => Promise<{ bars: KlineBar[]; source: string }>;
}

const INTERVALS: Array<{ key: KlineInterval; label: string }> = [
  { key: 'intraday', label: '分时' },
  { key: '1m', label: '1分' },
  { key: '5m', label: '5分' },
  { key: '15m', label: '15分' },
  { key: '1h', label: '1时' },
  { key: '1D', label: '日K' },
  { key: '1W', label: '周K' },
];

function calcMA(bars: KlineBar[], period: number) {
  const result: Array<{ time: UTCTimestamp; value: number }> = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) {
      sum -= bars[i - period].close;
    }
    if (i >= period - 1) {
      result.push({
        time: bars[i].time as UTCTimestamp,
        value: Number((sum / period).toFixed(3)),
      });
    }
  }
  return result;
}

export const ChartPanel: React.FC<ChartPanelProps> = React.memo(({
  symbol,
  quote,
  colorScheme,
  fetchKlines,
}) => {
  const [interval, setInterval] = useState<KlineInterval>('intraday');
  const [showMA, setShowMA] = useState(true);
  const [percentAxis, setPercentAxis] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<{
    price: number;
    changePct: number;
    open?: number;
    high?: number;
    low?: number;
  } | null>(null);
  const [bars, setBars] = useState<KlineBar[]>([]);
  const [source, setSource] = useState<string>('simulated');
  const [loading, setLoading] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<'Candlestick'> | ISeriesApi<'Area'> | null>(null);
  const prevCloseLineRef = useRef<IPriceLine | null>(null);
  const prevCloseRef = useRef<number | null>(null);
  prevCloseRef.current = quote?.prevClose && quote.prevClose > 0 ? quote.prevClose : null;
  const lastBarRef = useRef<KlineBar | null>(null);

  // Fetch kline data when symbol or interval changes
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const data = await fetchKlines(symbol, interval);
        if (cancelled) return;
        // Deduplicate & sort ascending by timestamp (required by lightweight-charts)
        const map = new Map<number, KlineBar>();
        for (const b of data.bars || []) {
          map.set(b.time, b);
        }
        const sorted = Array.from(map.values()).sort((a, b) => a.time - b.time);
        setBars(sorted);
        setSource(data.source || 'simulated');
        lastBarRef.current = sorted.length > 0 ? { ...sorted[sorted.length - 1] } : null;
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [symbol, interval, fetchKlines]);

  // Render chart
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const colors = getTrendColors(colorScheme);
    const marketTimeZone = quote?.market === 'US' ? 'America/New_York' : 'Asia/Shanghai';
    const isDaily = interval === '1D' || interval === '1W';
    const formatChartTime = (t: number) => {
      const d = new Date(t * 1000);
      if (isDaily) {
        return new Intl.DateTimeFormat('zh-CN', {
          timeZone: marketTimeZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        })
          .format(d)
          .replace(/\//g, '-');
      }
      return new Intl.DateTimeFormat('zh-CN', {
        timeZone: marketTimeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(d);
    };

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: '#0d121c' },
        textColor: '#94a3b8',
        fontSize: 11,
      },
      localization: {
        timeFormatter: (time: number) => formatChartTime(time),
      },
      grid: {
        vertLines: { color: '#182132' },
        horzLines: { color: '#182132' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#475569', labelBackgroundColor: '#1e293b' },
        horzLine: { color: '#475569', labelBackgroundColor: '#1e293b' },
      },
      rightPriceScale: {
        borderColor: '#1e293b',
        mode: percentAxis ? PriceScaleMode.Percentage : PriceScaleMode.Normal,
        scaleMargins: { top: 0.08, bottom: 0.25 },
      },
      timeScale: {
        borderColor: '#1e293b',
        timeVisible: !isDaily,
        secondsVisible: false,
        tickMarkFormatter: (time: number) => formatChartTime(time),
      },
    });
    chartRef.current = chart;

    // Volume histogram at bottom
    const volSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.78, bottom: 0 },
    });

    if (bars.length > 0) {
      volSeries.setData(
        bars.map((b) => ({
          time: b.time as UTCTimestamp,
          value: b.volume,
          color: b.close >= b.open ? `${colors.upHex}55` : `${colors.downHex}55`,
        }))
      );

      if (interval === 'intraday') {
        const area = chart.addAreaSeries({
          lineColor: '#38bdf8',
          topColor: 'rgba(56, 189, 248, 0.28)',
          bottomColor: 'rgba(56, 189, 248, 0.01)',
          lineWidth: 2,
          priceLineVisible: true,
        });
        area.setData(
          bars.map((b) => ({
            time: b.time as UTCTimestamp,
            value: b.close,
          }))
        );
        if (prevCloseRef.current && prevCloseRef.current > 0) {
          prevCloseLineRef.current = area.createPriceLine({
            price: prevCloseRef.current,
            color: '#64748b',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: '昨收 0.00%',
          });
        }
        mainSeriesRef.current = area;

        // VWAP / 均价线
        const vwapPoints = bars
          .filter((b) => typeof b.vwap === 'number')
          .map((b) => ({
            time: b.time as UTCTimestamp,
            value: b.vwap as number,
          }));
        if (vwapPoints.length > 0) {
          const vwapLine = chart.addLineSeries({
            color: '#f59e0b',
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
          });
          vwapLine.setData(vwapPoints);
        }
      } else {
        const candle = chart.addCandlestickSeries({
          upColor: colors.upHex,
          downColor: colors.downHex,
          borderUpColor: colors.upHex,
          borderDownColor: colors.downHex,
          wickUpColor: colors.upHex,
          wickDownColor: colors.downHex,
        });
        candle.setData(
          bars.map((b) => ({
            time: b.time as UTCTimestamp,
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
          }))
        );
        mainSeriesRef.current = candle;

        if (showMA) {
          const maConfigs = [
            { period: 5, color: '#f59e0b' },
            { period: 10, color: '#38bdf8' },
            { period: 20, color: '#c084fc' },
          ];
          for (const cfg of maConfigs) {
            const data = calcMA(bars, cfg.period);
            if (data.length > 0) {
              const line = chart.addLineSeries({
                color: cfg.color,
                lineWidth: 1,
                priceLineVisible: false,
                lastValueVisible: false,
              });
              line.setData(data);
            }
          }
        }
      }

      chart.timeScale().fitContent();
    }

    // Crosshair hover readout with real-time percentage change
    const barByTime = new Map<number, { bar: KlineBar; fallbackClose: number }>();
    for (let i = 0; i < bars.length; i++) {
      const fallbackClose = i > 0 ? bars[i - 1].close : bars[i].open || bars[i].close;
      barByTime.set(bars[i].time, { bar: bars[i], fallbackClose });
    }

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'number') {
        setHoverInfo(null);
        return;
      }
      const entry = barByTime.get(param.time);
      if (!entry) {
        setHoverInfo(null);
        return;
      }
      const { bar, fallbackClose } = entry;
      const refClose =
        interval === 'intraday' && prevCloseRef.current && prevCloseRef.current > 0
          ? prevCloseRef.current
          : fallbackClose;
      const changePct = refClose > 0 ? ((bar.close - refClose) / refClose) * 100 : 0;
      setHoverInfo({
        price: bar.close,
        changePct,
        open: bar.open,
        high: bar.high,
        low: bar.low,
      });
    });

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      prevCloseLineRef.current = null;
      mainSeriesRef.current = null;
      chartRef.current = null;
      setHoverInfo(null);
      chart.remove();
    };
  }, [bars, interval, showMA, colorScheme, percentAxis]);

  // Sync prevClose reference line in place without recreating the chart
  useEffect(() => {
    if (interval !== 'intraday' || !mainSeriesRef.current) return;
    const pc = quote?.prevClose;
    if (!pc || pc <= 0) return;
    const series = mainSeriesRef.current as ISeriesApi<'Area'>;
    try {
      if (prevCloseLineRef.current) {
        prevCloseLineRef.current.applyOptions({ price: pc });
      } else {
        prevCloseLineRef.current = series.createPriceLine({
          price: pc,
          color: '#64748b',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: '昨收 0.00%',
        });
      }
    } catch {
      // ignore if chart is re-initializing
    }
  }, [quote?.prevClose, interval, bars.length]);

  // Live update latest bar when quote ticks
  useEffect(() => {
    if (!quote || quote.symbol !== symbol || !mainSeriesRef.current || !lastBarRef.current) return;
    const last = lastBarRef.current;
    const nextPrice = quote.price;
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;

    last.close = nextPrice;
    last.high = Math.max(last.high, nextPrice);
    last.low = Math.min(last.low, nextPrice);

    try {
      if (interval === 'intraday') {
        (mainSeriesRef.current as ISeriesApi<'Area'>).update({
          time: last.time as UTCTimestamp,
          value: last.close,
        });
      } else {
        (mainSeriesRef.current as ISeriesApi<'Candlestick'>).update({
          time: last.time as UTCTimestamp,
          open: last.open,
          high: last.high,
          low: last.low,
          close: last.close,
        });
      }
    } catch {
      // ignore if chart is re-initializing
    }
  }, [quote?.price, quote?.updatedAt, symbol, interval]);

  const dayHigh =
    quote && quote.high > 0
      ? quote.high
      : bars.length > 0
        ? Math.max(...bars.map((b) => b.high))
        : null;
  const dayLow =
    quote && quote.low > 0
      ? quote.low
      : bars.length > 0
        ? Math.min(...bars.map((b) => b.low))
        : null;
  const prevClose = quote?.prevClose && quote.prevClose > 0 ? quote.prevClose : null;
  const dayHighPct =
    dayHigh !== null && prevClose ? ((dayHigh - prevClose) / prevClose) * 100 : null;
  const dayLowPct =
    dayLow !== null && prevClose ? ((dayLow - prevClose) / prevClose) * 100 : null;

  return (
    <section className="flex-1 min-h-[260px] flex flex-col bg-[#0d121c] border-b border-slate-800/90">
      {/* Toolbar */}
      <div className="h-9 shrink-0 px-3 bg-[#101520] border-b border-slate-800/80 flex items-center justify-between gap-2 select-none overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {INTERVALS.map((item) => (
            <button
              key={item.key}
              onClick={() => setInterval(item.key)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                interval === item.key
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px] shrink-0">
          <button
            onClick={() => setPercentAxis((v) => !v)}
            title="切换右侧纵轴为价格或涨跌幅百分比"
            className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
              percentAxis
                ? 'border-sky-500/50 bg-sky-500/20 text-sky-300 font-semibold'
                : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:text-white'
            }`}
          >
            {percentAxis ? '涨跌幅%' : '价格轴'}
          </button>

          {interval === 'intraday' ? (
            <div className="hidden sm:flex items-center gap-2.5 text-slate-400">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-sky-400 inline-block" /> 分时价
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> 均价 VWAP
              </span>
            </div>
          ) : (
            <button
              onClick={() => setShowMA((v) => !v)}
              className={`flex items-center gap-2 px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                showMA
                  ? 'border-slate-700 bg-slate-800/60 text-slate-200'
                  : 'border-slate-800 text-slate-500'
              }`}
            >
              <span>MA</span>
              {showMA && (
                <span className="flex items-center gap-1.5 text-[10px]">
                  <span className="text-amber-400">5</span>
                  <span className="text-sky-400">10</span>
                  <span className="text-purple-400">20</span>
                </span>
              )}
            </button>
          )}
          <span className="text-slate-500 hidden sm:inline">K线源: {getSourceLabel(source)}</span>
        </div>
      </div>

      {/* Intraday High / Low & Crosshair Info Strip */}
      {(dayHigh !== null || dayLow !== null || hoverInfo) && (
        <div className="shrink-0 px-3 py-1 bg-[#0d121c] border-b border-slate-800/60 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] tabular-nums select-none">
          <div className="flex items-center gap-3">
            {dayHigh !== null && (
              <span className="text-slate-400">
                当日最高{' '}
                <b
                  className={
                    dayHighPct !== null
                      ? getChangeTextClass(dayHighPct, colorScheme)
                      : 'text-slate-100'
                  }
                >
                  {formatPrice(dayHigh, quote?.market)}
                </b>
                {dayHighPct !== null && (
                  <span className={`ml-1 text-[10px] ${getChangeTextClass(dayHighPct, colorScheme)}`}>
                    ({formatPct(dayHighPct)})
                  </span>
                )}
              </span>
            )}
            {dayLow !== null && (
              <span className="text-slate-400">
                当日最低{' '}
                <b
                  className={
                    dayLowPct !== null
                      ? getChangeTextClass(dayLowPct, colorScheme)
                      : 'text-slate-100'
                  }
                >
                  {formatPrice(dayLow, quote?.market)}
                </b>
                {dayLowPct !== null && (
                  <span className={`ml-1 text-[10px] ${getChangeTextClass(dayLowPct, colorScheme)}`}>
                    ({formatPct(dayLowPct)})
                  </span>
                )}
              </span>
            )}
          </div>

          {hoverInfo ? (
            <div className="flex items-center gap-2 px-2 py-0.5 rounded bg-[#101520] border border-slate-800">
              {interval !== 'intraday' && hoverInfo.open !== undefined && (
                <>
                  <span className="text-slate-400">
                    开 <b className="text-slate-200">{formatPrice(hoverInfo.open, quote?.market)}</b>
                  </span>
                  <span className="text-slate-400">
                    高 <b className="text-slate-200">{formatPrice(hoverInfo.high, quote?.market)}</b>
                  </span>
                  <span className="text-slate-400">
                    低 <b className="text-slate-200">{formatPrice(hoverInfo.low, quote?.market)}</b>
                  </span>
                </>
              )}
              <span className="text-slate-400">
                价 <b className="text-slate-100">{formatPrice(hoverInfo.price, quote?.market)}</b>
              </span>
              <span className={`font-bold ${getChangeTextClass(hoverInfo.changePct, colorScheme)}`}>
                {formatPct(hoverInfo.changePct)}
              </span>
            </div>
          ) : (
            prevClose !== null && (
              <span className="text-slate-500 hidden sm:inline">
                昨收 <span className="text-slate-300">{formatPrice(prevClose, quote?.market)}</span>
              </span>
            )
          )}
        </div>
      )}

      {/* Chart Canvas */}
      <div className="relative flex-1 min-h-0">
        <div ref={containerRef} className="w-full h-full" />
        {loading && (
          <div className="absolute inset-0 bg-[#0d121c]/60 flex items-center justify-center text-xs text-slate-400 pointer-events-none">
            加载走势图...
          </div>
        )}
      </div>
    </section>
  );
});
