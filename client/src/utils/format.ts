import { ColorScheme } from '../types';

export function formatPrice(price: number | undefined | null, market: 'CN' | 'HK' | 'US' = 'HK'): string {
  if (price === undefined || price === null || !Number.isFinite(price)) return '--';
  if (price >= 1000) return price.toFixed(2);
  if (market === 'HK' && price < 10) return price.toFixed(3);
  return price.toFixed(2);
}

export function formatSigned(num: number | undefined | null, digits = 2): string {
  if (num === undefined || num === null || !Number.isFinite(num)) return '--';
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(digits)}`;
}

export function formatPct(pct: number | undefined | null): string {
  if (pct === undefined || pct === null || !Number.isFinite(pct)) return '--';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function formatVolume(vol: number | undefined | null): string {
  if (vol === undefined || vol === null || !Number.isFinite(vol)) return '--';
  const abs = Math.abs(vol);
  const sign = vol < 0 ? '-' : '';
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(2)}万`;
  return `${sign}${Math.round(abs).toLocaleString()}`;
}

export function formatAmount(amount: number | undefined | null, withSign = false): string {
  if (amount === undefined || amount === null || !Number.isFinite(amount)) return '--';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : withSign && amount > 0 ? '+' : '';
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(1)}万`;
  return `${sign}${Math.round(abs).toLocaleString()}`;
}

export function getTrendColors(scheme: ColorScheme) {
  if (scheme === 'cn') {
    return {
      upHex: '#f43f5e',
      downHex: '#10b981',
      flatHex: '#94a3b8',
      upText: 'text-rose-400',
      downText: 'text-emerald-400',
      flatText: 'text-slate-400',
      upBgSoft: 'bg-rose-500/15',
      downBgSoft: 'bg-emerald-500/15',
      upBgBar: 'bg-rose-500/25',
      downBgBar: 'bg-emerald-500/25',
      upSolid: 'bg-rose-500',
      downSolid: 'bg-emerald-500',
    };
  }
  return {
    upHex: '#10b981',
    downHex: '#f43f5e',
    flatHex: '#94a3b8',
    upText: 'text-emerald-400',
    downText: 'text-rose-400',
    flatText: 'text-slate-400',
    upBgSoft: 'bg-emerald-500/15',
    downBgSoft: 'bg-rose-500/15',
    upBgBar: 'bg-emerald-500/25',
    downBgBar: 'bg-rose-500/25',
    upSolid: 'bg-emerald-500',
    downSolid: 'bg-rose-500',
  };
}

export function getChangeTextClass(value: number, scheme: ColorScheme): string {
  const c = getTrendColors(scheme);
  if (value > 0) return c.upText;
  if (value < 0) return c.downText;
  return c.flatText;
}

export function getSourceLabel(source: string): string {
  switch (source) {
    case 'eastmoney':
      return '东方财富';
    case 'tencent':
      return '腾讯行情';
    case 'previous_close':
      return '上一交易日收盘';
    case 'yahoo':
      return 'Yahoo';
    case 'live':
      return '实时源';
    default:
      return '模拟引擎';
  }
}
