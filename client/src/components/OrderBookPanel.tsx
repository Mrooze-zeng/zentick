import React, { useMemo, useState } from 'react';
import { ColorScheme, OrderBook, Quote, TradeTick } from '../types';
import {
  formatPrice,
  formatVolume,
  getChangeTextClass,
  getTrendColors,
} from '../utils/format';

interface OrderBookPanelProps {
  quote: Quote | null;
  orderBook: OrderBook | null;
  ticks: TradeTick[];
  colorScheme: ColorScheme;
}

export const OrderBookPanel: React.FC<OrderBookPanelProps> = React.memo(({
  quote,
  orderBook,
  ticks,
  colorScheme,
}) => {
  const [depth, setDepth] = useState<5 | 10>(5);
  const colors = getTrendColors(colorScheme);
  const market = quote?.market || 'HK';

  const { asks, bids, maxVol } = useMemo(() => {
    if (!orderBook) return { asks: [], bids: [], maxVol: 1 };
    const askSlice = orderBook.asks.slice(0, depth).reverse(); // Highest ask on top, 卖1 at bottom
    const bidSlice = orderBook.bids.slice(0, depth);           // 买1 on top
    const maxV = Math.max(
      1,
      ...askSlice.map((a) => a.volume),
      ...bidSlice.map((b) => b.volume)
    );
    return { asks: askSlice, bids: bidSlice, maxVol: maxV };
  }, [orderBook, depth]);

  const bidPct = orderBook ? Math.min(100, Math.max(0, 50 + orderBook.bidRatio / 2)) : 50;

  return (
    <aside className="w-72 xl:w-80 shrink-0 bg-[#101520] border-l border-slate-800/90 flex flex-col min-h-0 select-none">
      {/* Top Half: Order Book (买卖盘口) */}
      <div className="flex flex-col border-b border-slate-800/90">
        <div className="h-9 px-3 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-200">买卖盘口</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
              {orderBook?.source === 'live' ? '实盘' : '仿真盘口'}
            </span>
          </div>
          <div className="flex items-center gap-1 bg-[#0b0e14] p-0.5 rounded border border-slate-800">
            {([5, 10] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDepth(d)}
                className={`px-2 py-0.5 text-[10px] rounded transition-colors cursor-pointer ${
                  depth === d
                    ? 'bg-[#1d273b] text-sky-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {d === 5 ? '五档' : '十档'}
              </button>
            ))}
          </div>
        </div>

        {/* Column Header */}
        <div className="px-3 py-1 text-[10px] text-slate-500 grid grid-cols-12 border-b border-slate-800/40">
          <span className="col-span-3">档位</span>
          <span className="col-span-4 text-right">价格</span>
          <span className="col-span-3 text-right">数量</span>
          <span className="col-span-2 text-right">笔数</span>
        </div>

        {/* Ask levels (卖盘) */}
        <div className="py-1 space-y-0.5">
          {asks.map((lvl, idx) => {
            const levelNum = asks.length - idx;
            const widthPct = Math.min(100, (lvl.volume / maxVol) * 100);
            return (
              <div
                key={`ask-${levelNum}`}
                className="relative px-3 py-[2px] grid grid-cols-12 items-center text-[11px] tabular-nums"
              >
                <div
                  className={`absolute right-0 top-0 bottom-0 ${colors.downBgBar} pointer-events-none transition-all duration-300`}
                  style={{ width: `${widthPct}%` }}
                />
                <span className="col-span-3 text-slate-400 relative z-10">卖{levelNum}</span>
                <span className={`col-span-4 text-right font-medium relative z-10 ${colors.downText}`}>
                  {formatPrice(lvl.price, market)}
                </span>
                <span className="col-span-3 text-right text-slate-200 relative z-10">
                  {formatVolume(lvl.volume)}
                </span>
                <span className="col-span-2 text-right text-slate-500 relative z-10">
                  {lvl.orders}
                </span>
              </div>
            );
          })}
        </div>

        {/* Last Price Divider */}
        <div className="px-3 py-1.5 bg-[#0b0e14]/80 border-y border-slate-800/80 flex items-center justify-between text-xs tabular-nums">
          <span className="text-[10px] text-slate-500">最新成交</span>
          <span
            className={`font-bold ${
              quote ? getChangeTextClass(quote.changePct, colorScheme) : 'text-slate-200'
            }`}
          >
            {quote ? formatPrice(quote.price, market) : '--'}
          </span>
          <span className="text-[10px] text-slate-500">
            委比{' '}
            <span
              className={`font-semibold ${
                orderBook ? getChangeTextClass(orderBook.bidRatio, colorScheme) : 'text-slate-300'
              }`}
            >
              {orderBook ? `${orderBook.bidRatio > 0 ? '+' : ''}${orderBook.bidRatio.toFixed(1)}%` : '--'}
            </span>
          </span>
        </div>

        {/* Bid levels (买盘) */}
        <div className="py-1 space-y-0.5">
          {bids.map((lvl, idx) => {
            const levelNum = idx + 1;
            const widthPct = Math.min(100, (lvl.volume / maxVol) * 100);
            return (
              <div
                key={`bid-${levelNum}`}
                className="relative px-3 py-[2px] grid grid-cols-12 items-center text-[11px] tabular-nums"
              >
                <div
                  className={`absolute right-0 top-0 bottom-0 ${colors.upBgBar} pointer-events-none transition-all duration-300`}
                  style={{ width: `${widthPct}%` }}
                />
                <span className="col-span-3 text-slate-400 relative z-10">买{levelNum}</span>
                <span className={`col-span-4 text-right font-medium relative z-10 ${colors.upText}`}>
                  {formatPrice(lvl.price, market)}
                </span>
                <span className="col-span-3 text-right text-slate-200 relative z-10">
                  {formatVolume(lvl.volume)}
                </span>
                <span className="col-span-2 text-right text-slate-500 relative z-10">
                  {lvl.orders}
                </span>
              </div>
            );
          })}
        </div>

        {/* Bid/Ask Pressure Bar */}
        <div className="px-3 pb-2.5 pt-1">
          <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-800">
            <div
              className={`${colors.upSolid} transition-all duration-300`}
              style={{ width: `${bidPct}%` }}
            />
            <div
              className={`${colors.downSolid} transition-all duration-300`}
              style={{ width: `${100 - bidPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
            <span>买盘 {bidPct.toFixed(0)}%</span>
            <span>委差 {orderBook ? formatVolume(orderBook.bidDiff) : '--'}</span>
            <span>卖盘 {(100 - bidPct).toFixed(0)}%</span>
          </div>
        </div>
      </div>

      {/* Bottom Half: Live Trade Ticks (逐笔成交明细) */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="h-8 px-3 border-b border-slate-800/80 flex items-center justify-between shrink-0">
          <span className="text-xs font-semibold text-slate-200">逐笔成交</span>
          <span className="text-[10px] text-slate-500">B主买 · S主卖 · 大单高亮</span>
        </div>

        <div className="px-3 py-1 text-[10px] text-slate-500 grid grid-cols-12 border-b border-slate-800/40 shrink-0">
          <span className="col-span-4">时间</span>
          <span className="col-span-3 text-right">成交价</span>
          <span className="col-span-3 text-right">成交量</span>
          <span className="col-span-2 text-right">方向</span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/30">
          {ticks.map((t) => {
            const sideCls =
              t.side === 'buy'
                ? colors.upText
                : t.side === 'sell'
                  ? colors.downText
                  : 'text-slate-400';
            const sideTag = t.side === 'buy' ? 'B' : t.side === 'sell' ? 'S' : 'N';
            return (
              <div
                key={t.id}
                className={`px-3 py-1 grid grid-cols-12 items-center text-[11px] tabular-nums ${
                  t.isLarge ? 'bg-amber-500/10' : ''
                }`}
              >
                <span className="col-span-4 text-slate-400 flex items-center gap-1">
                  {t.time}
                  {t.isLarge && (
                    <span className="text-[9px] px-1 rounded bg-amber-500/20 text-amber-300 font-semibold">
                      大
                    </span>
                  )}
                </span>
                <span className={`col-span-3 text-right font-medium ${sideCls}`}>
                  {formatPrice(t.price, market)}
                </span>
                <span
                  className={`col-span-3 text-right ${
                    t.isLarge ? 'text-amber-300 font-semibold' : 'text-slate-200'
                  }`}
                >
                  {formatVolume(t.volume)}
                </span>
                <span className={`col-span-2 text-right font-bold ${sideCls}`}>{sideTag}</span>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
});
