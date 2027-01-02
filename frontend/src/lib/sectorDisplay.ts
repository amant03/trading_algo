import type { QuadrantId } from './sectorFundamentals';

export const QUADRANT_SHORT: Record<QuadrantId, string> = {
  leading: 'Leading',
  improving: 'Improving',
  weakening: 'Weakening',
  lagging: 'Lagging',
};

export function pct1(n: number | null | undefined): string {
  return n == null || !Number.isFinite(n) ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

export function crSigned(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const sign = n >= 0 ? '+' : '−';
  return `${sign}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')} cr`;
}

export function numOrDash(n: number | null | undefined, digits = 1): string {
  return n == null || !Number.isFinite(n) ? '—' : n.toFixed(digits);
}

export function pctRaw(n: number | null | undefined, digits = 1): string {
  return n == null || !Number.isFinite(n) ? '—' : `${n.toFixed(digits)}%`;
}

export function shortIsoDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso.length <= 10 ? `${iso}T12:00:00+05:30` : iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function flowTone(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n === 0) return '';
  return n > 0 ? 'up' : 'down';
}
