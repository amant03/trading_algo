import type { HistoryRow } from '../types';

const DEFAULT_STEP: Record<string, number> = {
  '1d': 60,
  '5d': 15 * 60,
  '1mo': 60 * 60,
  '6mo': 86_400,
  '1y': 86_400,
  '3y': 86_400,
  '5y': 7 * 86_400,
  '10y': 30 * 86_400,
  max: 30 * 86_400,
};

function toSec(ts: number | null | undefined): number | null {
  if (ts == null || !Number.isFinite(ts) || ts <= 0) return null;
  return Math.floor(ts > 1e12 ? ts / 1000 : ts);
}

/** Bar spacing from recent prints, so a 5-minute fallback isn't treated as 1-minute.
 *  A weekend gap is not the bar size on daily charts. */
function barStep(rows: HistoryRow[], range: string): number {
  const fallback = DEFAULT_STEP[range] ?? 86_400;
  if (rows.length < 2) return fallback;
  const gaps: number[] = [];
  for (let i = Math.max(1, rows.length - 8); i < rows.length; i++) {
    const gap = rows[i].t - rows[i - 1].t;
    if (gap >= 30) gaps.push(gap);
  }
  if (!gaps.length) return fallback;
  gaps.sort((a, b) => a - b);
  const typical = gaps[0];
  if (typical > 400 * 86_400) return fallback;
  if (fallback >= 86_400 && typical > fallback * 1.5) return fallback;
  return typical;
}

/** Yahoo closes often differ from the quote by a fraction of a paisa. That is not a new print. */
function samePrint(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.01;
}

function withLastClose(rows: HistoryRow[], price: number): HistoryRow[] {
  const last = rows[rows.length - 1];
  if (samePrint(last.c, price) && last.h + 0.01 >= price && last.l - 0.01 <= price) return rows;
  const next = rows.slice();
  next[next.length - 1] = {
    ...last,
    c: price,
    h: Math.max(last.h, price),
    l: Math.min(last.l, price),
  };
  return next;
}

/**
 * Fold a live quote into a fetched OHLC series.
 * Same bar: move close, and high/low if the print breaks them.
 * Next bar: append one candle so the line/candle reaches the quote.
 * A quote older than the last bar is left alone.
 */
export function applyLiveQuote(
  rows: HistoryRow[],
  price: number | null | undefined,
  ts: number | null | undefined,
  range: string,
): HistoryRow[] {
  if (!rows.length || price == null || !(price > 0) || !Number.isFinite(price)) return rows;
  const tsSec = toSec(ts);
  if (tsSec == null) return withLastClose(rows, price);

  const last = rows[rows.length - 1];
  const step = barStep(rows, range);
  const gap = tsSec - last.t;
  if (gap < -step) return rows;
  // Same bar, or a later bar with an unchanged print: don't add a flat zero-volume stub.
  if (gap < step * 0.92 || samePrint(last.c, price)) return withLastClose(rows, price);

  const bucketsAhead = Math.max(1, Math.floor(gap / step));
  // One point at the current bar — don't invent empty bars for the minutes we missed.
  if (bucketsAhead > 12 && step < 86_400) return withLastClose(rows, price);

  const open = last.c;
  return [
    ...rows,
    {
      t: last.t + bucketsAhead * step,
      o: open,
      h: Math.max(open, price),
      l: Math.min(open, price),
      c: price,
      v: 0,
    },
  ];
}
