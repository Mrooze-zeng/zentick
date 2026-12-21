import React, { useId, useMemo } from 'react';
import { SparklineSeries, getMarketSessionPhase } from '../hooks/useSparklines';
import { ColorScheme, Quote } from '../types';
import { getTrendColors } from '../utils/format';

interface SparklineProps {
  quote: Quote;
  series?: SparklineSeries;
  colorScheme: ColorScheme;
  width?: number;
  height?: number;
  className?: string;
}

export const Sparkline: React.FC<SparklineProps> = React.memo(
  ({ quote, series, colorScheme, width = 54, height = 22, className = '' }) => {
    const gradId = useId();
    const colors = getTrendColors(colorScheme);
    const stroke = quote.changePct >= 0 ? colors.upHex : colors.downHex;
    const phase = series?.phase ?? getMarketSessionPhase(quote.market);
    const prices = series?.prices;
    const hasRealPoints = Boolean(prices && prices.length >= 2);
    const progress = series ? series.progress : 1;

    const geom = useMemo(() => {
      if (!hasRealPoints) {
        const midY = height / 2;
        const prevClose = quote.prevClose > 0 ? quote.prevClose : quote.price;
        const pctDiff =
          prevClose > 0 && quote.price > 0 ? (quote.price - prevClose) / prevClose : 0;
        const clamped = Math.max(-0.05, Math.min(0.05, pctDiff));
        const auctionY = midY - (clamped / 0.05) * (height * 0.34);
        const hasMove = phase === 'call_auction' && Math.abs(pctDiff) > 0.0001;
        return {
          mode: 'placeholder' as const,
          refY: midY,
          auctionY,
          hasMove,
          linePath: '',
          areaPath: '',
        };
      }

      const base =
        phase === 'today' && progress < 1 && quote.price > 0
          ? [...prices!.slice(0, -1), quote.price]
          : prices!;

      const prevClose = quote.prevClose > 0 ? quote.prevClose : base[0];
      let minP = Math.min(...base, prevClose);
      let maxP = Math.max(...base, prevClose);
      if (maxP - minP < 1e-6) {
        minP -= 0.01;
        maxP += 0.01;
      }

      const padX = 1;
      const padY = 2;
      const drawW = (width - padX * 2) * Math.max(0.08, Math.min(1, progress));
      const innerH = height - padY * 2;
      const denom = Math.max(base.length - 1, 1);

      const toX = (i: number) => padX + (i / denom) * drawW;
      const toY = (p: number) => padY + ((maxP - p) / (maxP - minP)) * innerH;

      const linePath = base
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p).toFixed(1)}`)
        .join(' ');
      const areaPath = `${linePath} L${toX(base.length - 1).toFixed(1)},${(height - padY).toFixed(1)} L${toX(0).toFixed(1)},${(height - padY).toFixed(1)} Z`;
      const refY = toY(prevClose);

      return {
        mode: 'live' as const,
        linePath,
        areaPath,
        refY,
        auctionY: refY,
        hasMove: false,
      };
    }, [
      phase,
      hasRealPoints,
      prices,
      progress,
      quote.price,
      quote.prevClose,
      width,
      height,
    ]);

    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`shrink-0 overflow-visible ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <line
          x1="0"
          x2={width}
          y1={geom.refY}
          y2={geom.refY}
          stroke="#475569"
          strokeWidth="0.7"
          strokeDasharray="2 2"
          opacity="0.7"
        />
        {geom.mode === 'placeholder' ? (
          geom.hasMove ? (
            <>
              <line
                x1="2"
                x2={width - 4}
                y1={geom.auctionY}
                y2={geom.auctionY}
                stroke={stroke}
                strokeWidth="1.2"
                strokeDasharray="2 2"
                opacity="0.85"
              />
              <circle cx={width - 3} cy={geom.auctionY} r="2" fill={stroke} />
            </>
          ) : (
            <circle cx={width / 2} cy={geom.refY} r="1.5" fill="#64748b" opacity="0.65" />
          )
        ) : (
          <>
            <path d={geom.areaPath} fill={`url(#${gradId})`} />
            <path
              d={geom.linePath}
              fill="none"
              stroke={stroke}
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>
    );
  }
);
