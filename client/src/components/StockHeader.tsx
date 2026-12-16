import React from 'react';
import { ColorScheme, Quote } from '../types';
import {
  formatAmount,
  formatPct,
  formatPrice,
  formatSigned,
  formatVolume,
  getChangeTextClass,
  getSourceLabel,
} from '../utils/format';

interface StockHeaderProps {
  quote: Quote | null;
  colorScheme: ColorScheme;
}

export const StockHeader: React.FC<StockHeaderProps> = React.memo(({ quote, colorScheme }) => {
  if (!quote) {
    return (
      <div className="h-20 bg-[#101520] border-b border-slate-800/90 px-4 flex items-center text-slate-500 text-sm">
        正在加载行情数据...
      </div>
    );
  }

  const trendCls = getChangeTextClass(quote.changePct, colorScheme);
  const openCls = getChangeTextClass(quote.open - quote.prevClose, colorScheme);
  const highCls = getChangeTextClass(quote.high - quote.prevClose, colorScheme);
  const lowCls = getChangeTextClass(quote.low - quote.prevClose, colorScheme);

  return (
    <div className="shrink-0 bg-[#101520] border-b border-slate-800/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-4">
      {/* Left: Title + Big Price */}
      <div className="flex items-center gap-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-slate-100 tracking-tight">{quote.name}</h1>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                quote.market === 'HK'
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/20'
                  : quote.market === 'CN'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/20'
                    : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/20'
              }`}
            >
              {quote.market === 'HK' ? '港股' : quote.market === 'CN' ? 'A股' : '美股'}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
              {getSourceLabel(quote.source)}
            </span>
          </div>
          <div className="text-xs text-slate-400 tabular-nums mt-0.5">
            {quote.symbol} · {quote.enName} · {quote.currency}
          </div>
        </div>

        <div className="flex items-baseline gap-2.5">
          <span className={`text-2xl font-bold tabular-nums tracking-tight ${trendCls}`}>
            {formatPrice(quote.price, quote.market)}
          </span>
          <div className={`flex flex-col text-xs font-semibold tabular-nums leading-tight ${trendCls}`}>
            <span>{formatSigned(quote.change, quote.market === 'HK' && quote.price < 10 ? 3 : 2)}</span>
            <span>{formatPct(quote.changePct)}</span>
          </div>
        </div>
      </div>

      {/* Right: Key OHLC & Valuation Metrics */}
      <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-8 gap-x-4 gap-y-1 text-[11px] tabular-nums">
        <div>
          <div className="text-slate-500">今开</div>
          <div className={`font-medium ${openCls}`}>{formatPrice(quote.open, quote.market)}</div>
        </div>
        <div>
          <div className="text-slate-500">昨收</div>
          <div className="font-medium text-slate-200">{formatPrice(quote.prevClose, quote.market)}</div>
        </div>
        <div>
          <div className="text-slate-500">最高</div>
          <div className={`font-medium ${highCls}`}>{formatPrice(quote.high, quote.market)}</div>
        </div>
        <div>
          <div className="text-slate-500">最低</div>
          <div className={`font-medium ${lowCls}`}>{formatPrice(quote.low, quote.market)}</div>
        </div>
        <div>
          <div className="text-slate-500">成交量</div>
          <div className="font-medium text-slate-200">{formatVolume(quote.volume)}</div>
        </div>
        <div>
          <div className="text-slate-500">成交额</div>
          <div className="font-medium text-slate-200">{formatAmount(quote.turnover)}</div>
        </div>
        <div>
          <div className="text-slate-500">振幅</div>
          <div className="font-medium text-slate-200">{quote.amplitude.toFixed(2)}%</div>
        </div>
        <div>
          <div className="text-slate-500">总市值</div>
          <div className="font-medium text-slate-200">
            {quote.marketCap > 0 ? formatAmount(quote.marketCap) : '--'}
          </div>
        </div>
      </div>
    </div>
  );
});
