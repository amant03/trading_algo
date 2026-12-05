// Client-side technical indicators over OHLCV rows (from /api/chart).
// Everything is pure and array-based so it can run freely in the browser
// without shipping a heavy charting/numerics dependency.

export interface RowLike {
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type Series = (number | null)[];

// NOTE: no intermediate rounding — indicators keep full precision and callers
// round only where a value is displayed (C15). Display helpers live in
// format.ts (fmt / fmtPct) and per-card toFixed() calls.

/** Simple moving average. Returns nulls for the first `period - 1` slots. */
export function sma(values: number[], period: number): Series {
  const out: Series = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/** Exponential moving average (seeded with the SMA of the first `period`). */
export function ema(values: number[], period: number): Series {
  const out: Series = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let seed = 0;
  for (let i = 0; i < period; i++) seed += values[i];
  let prev = seed / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Wilder's RSI (14). Flat series (no gains, no losses) reads 50, not 100. */
export function rsi(values: number[], period = 14): Series {
  const out: Series = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(d, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

/** MACD (12, 26, 9). Returns { line, signal, hist }. Histogram is null during
 *  the signal-line warm-up — never `line - 0` (C9). */
export function macd(values: number[], fast = 12, slow = 26, signal = 9): { line: Series; signal: Series; hist: Series } {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line: Series = new Array(values.length).fill(null);
  const usable: number[] = [];
  for (let i = 0; i < values.length; i++) {
    if (f[i] != null && s[i] != null) {
      line[i] = f[i]! - s[i]!;
      usable.push(line[i]!);
    }
  }
  const sigValues = ema(usable, signal);
  const outSig: Series = new Array(values.length).fill(null);
  const hist: Series = new Array(values.length).fill(null);
  let j = 0;
  for (let i = 0; i < values.length; i++) {
    if (line[i] != null) {
      outSig[i] = sigValues[j];
      if (sigValues[j] != null) hist[i] = line[i]! - sigValues[j]!;
      j += 1;
    }
  }
  return { line, signal: outSig, hist };
}

/** Bollinger Bands (20, 2). Returns { upper, middle, lower }. */
export function bollinger(values: number[], period = 20, mult = 2): { upper: Series; middle: Series; lower: Series } {
  const middle = sma(values, period);
  const upper: Series = new Array(values.length).fill(null);
  const lower: Series = new Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    const slice = values.slice(i - period + 1, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / period;
    const sd = Math.sqrt(variance);
    upper[i] = mean + mult * sd;
    lower[i] = mean - mult * sd;
  }
  return { upper, middle, lower };
}

/** Average True Range (Wilder, 14). */
export function atr(rows: RowLike[], period = 14): Series {
  const out: Series = new Array(rows.length).fill(null);
  if (rows.length < period + 1) return out;
  const trs: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    const high = rows[i].h;
    const low = rows[i].l;
    const prevClose = rows[i - 1].c;
    trs.push(Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose)));
  }
  let prev = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period] = prev;
  for (let i = period; i < trs.length; i++) {
    prev = (prev * (period - 1) + trs[i]) / period;
    out[i + 1] = prev;
  }
  return out;
}

/** SMA over a nullable series: null until the window holds `period` real
 *  values (warm-up stays null — no 50-fill, no zero-fill). */
function smoothNullable(values: Series, period: number): Series {
  const out: Series = new Array(values.length).fill(null);
  let sum = 0;
  let blanks = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null) blanks += 1;
    else sum += v;
    if (i >= period) {
      const drop = values[i - period];
      if (drop == null) blanks -= 1;
      else sum -= drop;
    }
    if (i >= period - 1 && blanks === 0) out[i] = sum / period;
  }
  return out;
}

/** Stochastic (14, 3, 3). Returns { k, d } — null through warm-up (no 50-fill),
 *  aligned to their own bars (no offset). Matches the shared implementation (C9). */
export function stochastic(rows: RowLike[], period = 14, kSmooth = 3, dSmooth = 3): { k: Series; d: Series } {
  const rawK: Series = new Array(rows.length).fill(null);
  for (let i = period - 1; i < rows.length; i++) {
    const slice = rows.slice(i - period + 1, i + 1);
    const hh = Math.max(...slice.map((r) => r.h));
    const ll = Math.min(...slice.map((r) => r.l));
    rawK[i] = hh === ll ? 50 : ((rows[i].c - ll) / (hh - ll)) * 100;
  }
  const k = smoothNullable(rawK, kSmooth);
  const d = smoothNullable(k, dSmooth);
  return { k, d };
}

/** Supertrend (ATR 14, factor 3). Returns { line, dir } with dir in {-1, +1}.
 *  Band ratchet and flip rules mirror the shared implementation exactly
 *  (prevClose reset condition included) so UI and algorithm-engine flip on the
 *  same bar (C9). */
export function supertrend(rows: RowLike[], period = 14, factor = 3): { line: Series; dir: Series } {
  const a = atr(rows, period);
  const line: Series = new Array(rows.length).fill(null);
  const dir: Series = new Array(rows.length).fill(null);
  if (rows.length < period + 1) return { line, dir };
  let prevFinalUpper: number | null = null;
  let prevFinalLower: number | null = null;
  let prevDirection: 1 | -1 = 1;
  let prevClose = rows[period - 1].c;
  for (let i = period; i < rows.length; i++) {
    const snr = a[i];
    if (snr == null) continue;
    const close = rows[i].c;
    const hl2 = (rows[i].h + rows[i].l) / 2;
    let finalUpper = hl2 + factor * snr;
    let finalLower = hl2 - factor * snr;
    if (prevFinalUpper != null && prevFinalLower != null) {
      if (finalUpper < prevFinalUpper || prevClose > prevFinalUpper) finalUpper = prevFinalUpper;
      if (finalLower > prevFinalLower || prevClose < prevFinalLower) finalLower = prevFinalLower;
    }
    let direction: 1 | -1;
    if (prevDirection === 1) {
      direction = close < finalLower ? -1 : 1;
      line[i] = direction === 1 ? finalLower : finalUpper;
    } else {
      direction = close > finalUpper ? 1 : -1;
      line[i] = direction === -1 ? finalUpper : finalLower;
    }
    dir[i] = direction;
    prevFinalUpper = finalUpper;
    prevFinalLower = finalLower;
    prevDirection = direction;
    prevClose = close;
  }
  return { line, dir };
}

/** Typical-price VWAP ((h+l+c)/3, volume-weighted) over all rows.
 *  Display-side TODO: when the range has zero volume this returns 0 (type is
 * *not* nullable because Stock.tsx compares `price > ind.vw`); the UI should
 *  render "—" for a 0/absent VWAP and stop calling it "intraday lean" on
 *  multi-year ranges (C15). */
export function vwap(rows: RowLike[]): number {
  let pv = 0;
  let v = 0;
  for (const r of rows) {
    pv += ((r.h + r.l + r.c) / 3) * r.v;
    v += r.v;
  }
  return v > 0 ? pv / v : 0;
}

export function prevIs(values: Series, i: number, cmp: (v: number) => boolean): boolean {
  if (i <= 0) return false;
  const v = values[i - 1];
  return v != null && cmp(v);
}

export type Bias = 'bullish' | 'bearish' | 'neutral';

export function rsiBias(v: number | null | undefined): Bias {
  if (v == null) return 'neutral';
  if (v >= 65) return 'bullish';
  if (v <= 35) return 'bearish';
  return 'neutral';
}

export function macdBias(line: number | null | undefined, sig: number | null | undefined): Bias {
  if (line == null || sig == null) return 'neutral';
  if (line > sig) return 'bullish';
  if (line < sig) return 'bearish';
  return 'neutral';
}

export function trendBias(c: number, sma50: number | null | undefined, sma200: number | null | undefined): Bias {
  if (sma50 == null && sma200 == null) return 'neutral';
  if (sma50 != null && sma200 != null) return c > sma50 && sma50 > sma200 ? 'bullish' : c < sma50 && sma50 < sma200 ? 'bearish' : 'neutral';
  if (sma50 != null) return c > sma50 ? 'bullish' : 'bearish';
  return c > (sma200 ?? c) ? 'bullish' : 'bearish';
}