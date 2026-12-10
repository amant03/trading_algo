// Classical chart-pattern screen across the listed Indian cash market.
//
// Daily bars come from Yahoo Finance (NSE .NS, BSE-only .BO). Each pattern is a
// geometric description of recent price structure — a model check, not a
// forecast and not a trading recommendation.
//
//   npx tsx scripts/ci/chart-patterns.ts --self-test
//   npx tsx scripts/ci/chart-patterns.ts --limit=80
//   npx tsx scripts/ci/chart-patterns.ts

import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
const OUT = join(process.cwd(), '.scratch', 'chart-pattern-scan.json');
const UNIVERSE = join(process.cwd(), 'frontend', 'public', 'universe.json');
const MIN_QUALITY = 66;

type Bias = 'bullish' | 'bearish' | 'neutral';
type Status = 'forming' | 'breakout' | 'breakdown';
type PatternId =
  | 'double_bottom'
  | 'double_top'
  | 'head_and_shoulders'
  | 'inverse_head_and_shoulders'
  | 'ascending_triangle'
  | 'descending_triangle'
  | 'symmetrical_triangle'
  | 'rising_wedge'
  | 'falling_wedge'
  | 'bull_flag'
  | 'bear_flag'
  | 'cup_and_handle';

const PATTERNS: { id: PatternId; name: string; bias: Bias; about: string }[] = [
  {
    id: 'double_bottom',
    name: 'Double bottom',
    bias: 'bullish',
    about: 'Two lows at nearly the same price, with a rally between them. Still active under that rally high (the neckline), or just closed through it.',
  },
  {
    id: 'double_top',
    name: 'Double top',
    bias: 'bearish',
    about: 'Two highs at nearly the same price, with a dip between them. Still active above that dip, or just closed through it.',
  },
  {
    id: 'head_and_shoulders',
    name: 'Head and shoulders',
    bias: 'bearish',
    about: 'Three highs, the middle one clearly higher. Still active under the right shoulder, or just closed through the neckline drawn across the two dips.',
  },
  {
    id: 'inverse_head_and_shoulders',
    name: 'Inverse head and shoulders',
    bias: 'bullish',
    about: 'Three lows, the middle one clearly lower. Still active above the right shoulder, or just closed through the neckline.',
  },
  {
    id: 'ascending_triangle',
    name: 'Ascending triangle',
    bias: 'bullish',
    about: 'Flat resistance with rising lows, and price pressing the top of that range or just closing through it.',
  },
  {
    id: 'descending_triangle',
    name: 'Descending triangle',
    bias: 'bearish',
    about: 'Flat support with falling highs, and price pressing the floor or just closing through it.',
  },
  {
    id: 'symmetrical_triangle',
    name: 'Symmetrical triangle',
    bias: 'neutral',
    about: 'Lower highs and higher lows squeezing together. Price is near one of the converging boundaries.',
  },
  {
    id: 'rising_wedge',
    name: 'Rising wedge',
    bias: 'bearish',
    about: 'Both highs and lows are rising, but the range is narrowing. Price is near the lower boundary or just closed through it.',
  },
  {
    id: 'falling_wedge',
    name: 'Falling wedge',
    bias: 'bullish',
    about: 'Both highs and lows are falling, but the range is narrowing. Price is near the upper boundary or just closed through it.',
  },
  {
    id: 'bull_flag',
    name: 'Bull flag',
    bias: 'bullish',
    about: 'A sharp advance, then a short tight drift that gives back well under half of that advance.',
  },
  {
    id: 'bear_flag',
    name: 'Bear flag',
    bias: 'bearish',
    about: 'A sharp decline, then a short tight drift that retraces well under half of that decline.',
  },
  {
    id: 'cup_and_handle',
    name: 'Cup and handle',
    bias: 'bullish',
    about: 'A rounded base that recovers to its old high, then a shallow pullback (the handle) under that rim.',
  },
];

interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

interface Swing {
  kind: 'H' | 'L';
  i: number;
  price: number;
}

interface Hit {
  pattern: PatternId;
  bias: Bias;
  status: Status;
  quality: number;
  trigger: number;
  invalidation: number;
  detail: string;
}

interface Listing {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  series: string;
  cap: string;
  mktCap: number | null;
  suffix: 'NS' | 'BO';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function inr(n: number): string {
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function day(ts: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(ts * 1000));
}

function score(base: number, extras: number[]): number {
  return clamp(Math.round(base + extras.reduce((a, b) => a + b, 0)), 1, 97);
}

function atr(bars: Bar[], period = 14): number {
  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const prev = bars[i - 1].c;
    trs.push(Math.max(bars[i].h - bars[i].l, Math.abs(bars[i].h - prev), Math.abs(bars[i].l - prev)));
  }
  if (!trs.length) return 0;
  const p = Math.min(period, trs.length);
  let v = trs.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < trs.length; i++) v = (v * (period - 1) + trs[i]) / period;
  return v;
}

/** Reversal size for major swings: wider than ordinary noise, never tiny. */
function majorPct(bars: Bar[]): number {
  const px = bars[bars.length - 1].c;
  if (!(px > 0)) return 0.05;
  return clamp((atr(bars) / px) * 2.2, 0.045, 0.09);
}

function zigzag(bars: Bar[], pct: number): Swing[] {
  const swings: Swing[] = [];
  let hi = bars[0].h;
  let hiI = 0;
  let lo = bars[0].l;
  let loI = 0;
  let mode: 'H' | 'L' | null = null;
  let ext = 0;
  let extI = 0;
  for (let i = 1; i < bars.length; i++) {
    if (!mode) {
      if (bars[i].h > hi) {
        hi = bars[i].h;
        hiI = i;
      }
      if (bars[i].l < lo) {
        lo = bars[i].l;
        loI = i;
      }
      if (lo < hi * (1 - pct) && hiI < loI) {
        swings.push({ kind: 'H', i: hiI, price: hi });
        mode = 'L';
        ext = bars[i].l;
        extI = i;
      } else if (hi > lo * (1 + pct) && loI < hiI) {
        swings.push({ kind: 'L', i: loI, price: lo });
        mode = 'H';
        ext = bars[i].h;
        extI = i;
      }
      continue;
    }
    if (mode === 'H') {
      if (bars[i].h >= ext) {
        ext = bars[i].h;
        extI = i;
      } else if (bars[i].l <= ext * (1 - pct)) {
        swings.push({ kind: 'H', i: extI, price: ext });
        mode = 'L';
        ext = bars[i].l;
        extI = i;
      }
    } else if (bars[i].l <= ext) {
      ext = bars[i].l;
      extI = i;
    } else if (bars[i].h >= ext * (1 + pct)) {
      swings.push({ kind: 'L', i: extI, price: ext });
      mode = 'H';
      ext = bars[i].h;
      extI = i;
    }
  }
  if (mode) swings.push({ kind: mode, i: extI, price: ext });
  return swings;
}

function pivots(bars: Bar[], k = 5): { highs: Swing[]; lows: Swing[] } {
  const highs: Swing[] = [];
  const lows: Swing[] = [];
  for (let i = k; i < bars.length - k; i++) {
    let isH = true;
    let isL = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      if (bars[j].h >= bars[i].h) isH = false;
      if (bars[j].l <= bars[i].l) isL = false;
    }
    if (isH) highs.push({ kind: 'H', i, price: bars[i].h });
    if (isL) lows.push({ kind: 'L', i, price: bars[i].l });
  }
  return { highs: compress(highs, 'H'), lows: compress(lows, 'L') };
}

function compress(swings: Swing[], kind: 'H' | 'L'): Swing[] {
  const out: Swing[] = [];
  for (const s of swings) {
    const prev = out[out.length - 1];
    if (prev && s.i - prev.i < 8) {
      const better = kind === 'H' ? s.price >= prev.price : s.price <= prev.price;
      if (better) out[out.length - 1] = s;
    } else out.push(s);
  }
  return out;
}

function crossedAbove(bars: Bar[], level: number, lookback: number): boolean {
  const n = bars.length;
  const from = Math.max(1, n - lookback);
  for (let i = from; i < n; i++) {
    if (bars[i].c > level && bars[i - 1].c <= level) return true;
  }
  return false;
}

function crossedBelow(bars: Bar[], level: number, lookback: number): boolean {
  const n = bars.length;
  const from = Math.max(1, n - lookback);
  for (let i = from; i < n; i++) {
    if (bars[i].c < level && bars[i - 1].c >= level) return true;
  }
  return false;
}

function lineAt(i1: number, p1: number, i2: number, p2: number, i: number): number {
  if (i2 === i1) return p2;
  return p1 + ((p2 - p1) * (i - i1)) / (i2 - i1);
}

function between(swings: Swing[], kind: 'H' | 'L', a: number, b: number): Swing | null {
  let best: Swing | null = null;
  for (const s of swings) {
    if (s.kind !== kind || s.i <= a || s.i >= b) continue;
    if (!best || (kind === 'L' ? s.price < best.price : s.price > best.price)) best = s;
  }
  return best;
}

function volBoost(bars: Bar[], from: number, to: number): number {
  const n = bars.length;
  const slice = bars.slice(Math.max(0, from), Math.max(from + 1, to));
  const base = bars.slice(Math.max(0, n - 20));
  const avg = (xs: Bar[]) => xs.reduce((a, b) => a + b.v, 0) / Math.max(1, xs.length);
  const s = avg(slice);
  const b = avg(base);
  if (!(b > 0) || !(s > 0)) return 0;
  return s < b * 0.85 ? 6 : 0;
}

function doubleBottom(bars: Bar[], swings: Swing[], pct: number): Hit | null {
  const lows = swings.filter((s) => s.kind === 'L');
  const n = bars.length;
  if (lows.length < 2) return null;
  const l1 = lows[lows.length - 2];
  const l2 = lows[lows.length - 1];
  const neck = between(swings, 'H', l1.i, l2.i);
  if (!neck) return null;
  const span = l2.i - l1.i;
  if (span < 12 || span > 80 || l2.i < n - 35 || l2.i > n - 4) return null;
  const diff = Math.abs(l1.price - l2.price) / Math.min(l1.price, l2.price);
  if (diff > 0.035) return null;
  const floor = Math.max(l1.price, l2.price);
  const depth = (neck.price - floor) / floor;
  if (depth < Math.max(0.06, pct)) return null;
  for (let i = l2.i + 1; i < n; i++) if (bars[i].l < l2.price * 0.985) return null;
  const price = bars[n - 1].c;
  if (price < l2.price * 1.015) return null;
  const ext = (price - neck.price) / neck.price;
  let status: Status = 'forming';
  if (price > neck.price) {
    if (!crossedAbove(bars, neck.price, 5) || ext > 0.06) return null;
    status = 'breakout';
  }
  const pos = (price - l2.price) / Math.max(neck.price - l2.price, 0.01);
  if (status === 'forming' && pos < 0.5) return null;
  const quality = score(68, [diff < 0.012 ? 10 : diff < 0.02 ? 6 : 2, pos > 0.55 || status === 'breakout' ? 8 : 0, depth >= 0.08 && depth <= 0.25 ? 6 : 0]);
  return {
    pattern: 'double_bottom',
    bias: 'bullish',
    status,
    quality,
    trigger: neck.price,
    invalidation: l2.price,
    detail: `Lows ${inr(l1.price)} (${day(bars[l1.i].t)}) and ${inr(l2.price)} (${day(bars[l2.i].t)}), neckline ${inr(neck.price)}. Close ${inr(price)} is ${status === 'breakout' ? 'just through the neckline' : 'still under the neckline'}. The shape fails on a close below ${inr(l2.price)}.`,
  };
}

function doubleTop(bars: Bar[], swings: Swing[], pct: number): Hit | null {
  const highs = swings.filter((s) => s.kind === 'H');
  const n = bars.length;
  if (highs.length < 2) return null;
  const h1 = highs[highs.length - 2];
  const h2 = highs[highs.length - 1];
  const valley = between(swings, 'L', h1.i, h2.i);
  if (!valley) return null;
  const span = h2.i - h1.i;
  if (span < 12 || span > 80 || h2.i < n - 35 || h2.i > n - 4) return null;
  const diff = Math.abs(h1.price - h2.price) / Math.min(h1.price, h2.price);
  if (diff > 0.035) return null;
  const ceil = Math.min(h1.price, h2.price);
  const depth = (ceil - valley.price) / ceil;
  if (depth < Math.max(0.06, pct)) return null;
  for (let i = h2.i + 1; i < n; i++) if (bars[i].h > h2.price * 1.015) return null;
  const price = bars[n - 1].c;
  if (price > h2.price * 0.985) return null;
  const ext = (valley.price - price) / valley.price;
  let status: Status = 'forming';
  if (price < valley.price) {
    if (!crossedBelow(bars, valley.price, 5) || ext > 0.06) return null;
    status = 'breakdown';
  }
  const pos = (h2.price - price) / Math.max(h2.price - valley.price, 0.01);
  if (status === 'forming' && pos < 0.45) return null;
  const quality = score(68, [diff < 0.012 ? 10 : diff < 0.02 ? 6 : 2, pos > 0.45 || status === 'breakdown' ? 8 : 0, depth >= 0.08 && depth <= 0.25 ? 6 : 0]);
  return {
    pattern: 'double_top',
    bias: 'bearish',
    status,
    quality,
    trigger: valley.price,
    invalidation: h2.price,
    detail: `Highs ${inr(h1.price)} (${day(bars[h1.i].t)}) and ${inr(h2.price)} (${day(bars[h2.i].t)}), valley ${inr(valley.price)}. Close ${inr(price)} is ${status === 'breakdown' ? 'just through the valley' : 'still above the valley'}. The shape fails on a close above ${inr(h2.price)}.`,
  };
}

function headAndShoulders(bars: Bar[], swings: Swing[]): Hit | null {
  const highs = swings.filter((s) => s.kind === 'H');
  const n = bars.length;
  if (highs.length < 3) return null;
  const left = highs[highs.length - 3];
  const head = highs[highs.length - 2];
  const right = highs[highs.length - 1];
  if (right.i < n - 28 || right.i > n - 4) return null;
  if (head.i - left.i < 8 || right.i - head.i < 8 || right.i - left.i > 110) return null;
  const shoulderDiff = Math.abs(left.price - right.price) / Math.min(left.price, right.price);
  if (shoulderDiff > 0.06) return null;
  const prominence = (head.price - Math.max(left.price, right.price)) / Math.max(left.price, right.price);
  if (prominence < 0.06) return null;
  const n1 = between(swings, 'L', left.i, head.i);
  const n2 = between(swings, 'L', head.i, right.i);
  if (!n1 || !n2) return null;
  if (Math.abs(n1.price - n2.price) / Math.min(n1.price, n2.price) > 0.045) return null;
  const neck = (n1.price + n2.price) / 2;
  if (neck >= Math.min(left.price, right.price)) return null;
  const price = bars[n - 1].c;
  if (price > right.price * 0.985) return null;
  const through = (neck - price) / neck;
  let status: Status = 'forming';
  if (price < neck) {
    if (!crossedBelow(bars, neck, 5) || through > 0.06) return null;
    status = 'breakdown';
  }
  const quality = score(70, [shoulderDiff < 0.03 ? 8 : 3, prominence >= 0.05 ? 6 : 2, status === 'breakdown' ? 6 : 0]);
  return {
    pattern: 'head_and_shoulders',
    bias: 'bearish',
    status,
    quality,
    trigger: neck,
    invalidation: right.price,
    detail: `Shoulders ${inr(left.price)} (${day(bars[left.i].t)}) and ${inr(right.price)} (${day(bars[right.i].t)}), head ${inr(head.price)} (${day(bars[head.i].t)}), neckline ${inr(neck)}. Close ${inr(price)} is ${status === 'breakdown' ? 'just through the neckline' : 'under the right shoulder'}. The shape fails on a close above ${inr(right.price)}.`,
  };
}

function inverseHeadAndShoulders(bars: Bar[], swings: Swing[]): Hit | null {
  const lows = swings.filter((s) => s.kind === 'L');
  const n = bars.length;
  if (lows.length < 3) return null;
  const left = lows[lows.length - 3];
  const head = lows[lows.length - 2];
  const right = lows[lows.length - 1];
  if (right.i < n - 28 || right.i > n - 4) return null;
  if (head.i - left.i < 8 || right.i - head.i < 8 || right.i - left.i > 110) return null;
  const shoulderDiff = Math.abs(left.price - right.price) / Math.min(left.price, right.price);
  if (shoulderDiff > 0.06) return null;
  const prominence = (Math.min(left.price, right.price) - head.price) / Math.min(left.price, right.price);
  if (prominence < 0.06) return null;
  const n1 = between(swings, 'H', left.i, head.i);
  const n2 = between(swings, 'H', head.i, right.i);
  if (!n1 || !n2) return null;
  if (Math.abs(n1.price - n2.price) / Math.min(n1.price, n2.price) > 0.045) return null;
  const neck = (n1.price + n2.price) / 2;
  if (neck <= Math.max(left.price, right.price)) return null;
  const price = bars[n - 1].c;
  if (price < right.price * 1.015) return null;
  const ext = (price - neck) / neck;
  let status: Status = 'forming';
  if (price > neck) {
    if (!crossedAbove(bars, neck, 5) || ext > 0.06) return null;
    status = 'breakout';
  }
  const quality = score(70, [shoulderDiff < 0.03 ? 8 : 3, prominence >= 0.05 ? 6 : 2, status === 'breakout' ? 6 : 0]);
  return {
    pattern: 'inverse_head_and_shoulders',
    bias: 'bullish',
    status,
    quality,
    trigger: neck,
    invalidation: right.price,
    detail: `Shoulders ${inr(left.price)} (${day(bars[left.i].t)}) and ${inr(right.price)} (${day(bars[right.i].t)}), head ${inr(head.price)} (${day(bars[head.i].t)}), neckline ${inr(neck)}. Close ${inr(price)} is ${status === 'breakout' ? 'just through the neckline' : 'above the right shoulder'}. The shape fails on a close below ${inr(right.price)}.`,
  };
}

function lastPair(swings: Swing[], n: number): [Swing, Swing] | null {
  const recent = swings.filter((s) => s.i >= n - 100 && s.i <= n - 6);
  for (let i = recent.length - 1; i >= 1; i--) {
    const b = recent[i];
    const a = recent[i - 1];
    if (b.i - a.i < 8) continue;
    if (b.i < n - 30) return null;
    return [a, b];
  }
  return null;
}

function overlap(h1: Swing, h2: Swing, l1: Swing, l2: Swing): boolean {
  const lowBetween = (l1.i > h1.i && l1.i < h2.i) || (l2.i > h1.i && l2.i < h2.i);
  const highBetween = (h1.i > l1.i && h1.i < l2.i) || (h2.i > l1.i && h2.i < l2.i);
  return lowBetween || highBetween;
}

function ascendingTriangle(bars: Bar[], highs: Swing[], lows: Swing[]): Hit | null {
  const n = bars.length;
  const hp = lastPair(highs, n);
  const lp = lastPair(lows, n);
  if (!hp || !lp) return null;
  const [h1, h2] = hp;
  const [l1, l2] = lp;
  const span = Math.max(h2.i, l2.i) - Math.min(h1.i, l1.i);
  if (span < 18 || span > 85 || !overlap(h1, h2, l1, l2)) return null;
  if (Math.max(h2.i, l2.i) < n - 30) return null;
  const flat = Math.abs(h1.price - h2.price) / Math.min(h1.price, h2.price);
  if (flat > 0.018) return null;
  const rise = (l2.price - l1.price) / l1.price;
  if (rise < 0.02) return null;
  const resistance = (h1.price + h2.price) / 2;
  if (l2.price >= resistance * 0.985) return null;
  const price = bars[n - 1].c;
  const height = (resistance - l1.price) / l1.price;
  if (height < 0.04) return null;
  let status: Status = 'forming';
  if (price > resistance * 1.005) {
    if (!crossedAbove(bars, resistance, 5) || (price - resistance) / resistance > 0.05) return null;
    status = 'breakout';
  } else if (price < l2.price * 0.985) return null;
  else if (price < (l2.price + resistance) / 2) return null;
  const quality = score(68, [flat < 0.008 ? 8 : 4, rise >= 0.04 ? 6 : 2, status === 'breakout' ? 6 : 0]);
  return {
    pattern: 'ascending_triangle',
    bias: 'bullish',
    status,
    quality,
    trigger: resistance,
    invalidation: l2.price,
    detail: `Flat highs near ${inr(resistance)} (${day(bars[h1.i].t)} and ${day(bars[h2.i].t)}), rising lows ${inr(l1.price)} to ${inr(l2.price)}. Close ${inr(price)} is ${status === 'breakout' ? 'just through resistance' : 'in the upper half, under resistance'}. The shape fails on a close below ${inr(l2.price)}.`,
  };
}

function descendingTriangle(bars: Bar[], highs: Swing[], lows: Swing[]): Hit | null {
  const n = bars.length;
  const hp = lastPair(highs, n);
  const lp = lastPair(lows, n);
  if (!hp || !lp) return null;
  const [h1, h2] = hp;
  const [l1, l2] = lp;
  const span = Math.max(h2.i, l2.i) - Math.min(h1.i, l1.i);
  if (span < 18 || span > 85 || !overlap(h1, h2, l1, l2)) return null;
  if (Math.max(h2.i, l2.i) < n - 30) return null;
  const flat = Math.abs(l1.price - l2.price) / Math.min(l1.price, l2.price);
  if (flat > 0.018) return null;
  const fall = (h1.price - h2.price) / h1.price;
  if (fall < 0.02) return null;
  const support = (l1.price + l2.price) / 2;
  if (h2.price <= support * 1.015) return null;
  const price = bars[n - 1].c;
  const height = (h1.price - support) / support;
  if (height < 0.04) return null;
  let status: Status = 'forming';
  if (price < support * 0.995) {
    if (!crossedBelow(bars, support, 5) || (support - price) / support > 0.05) return null;
    status = 'breakdown';
  } else if (price > h2.price * 1.015) return null;
  else if (price > (support + h2.price) / 2) return null;
  const quality = score(68, [flat < 0.008 ? 8 : 4, fall >= 0.04 ? 6 : 2, status === 'breakdown' ? 6 : 0]);
  return {
    pattern: 'descending_triangle',
    bias: 'bearish',
    status,
    quality,
    trigger: support,
    invalidation: h2.price,
    detail: `Flat lows near ${inr(support)} (${day(bars[l1.i].t)} and ${day(bars[l2.i].t)}), falling highs ${inr(h1.price)} to ${inr(h2.price)}. Close ${inr(price)} is ${status === 'breakdown' ? 'just through support' : 'in the lower half, above support'}. The shape fails on a close above ${inr(h2.price)}.`,
  };
}

function symmetricalTriangle(bars: Bar[], highs: Swing[], lows: Swing[]): Hit | null {
  const n = bars.length;
  const hp = lastPair(highs, n);
  const lp = lastPair(lows, n);
  if (!hp || !lp) return null;
  const [h1, h2] = hp;
  const [l1, l2] = lp;
  const span = Math.max(h2.i, l2.i) - Math.min(h1.i, l1.i);
  if (span < 18 || span > 85 || !overlap(h1, h2, l1, l2)) return null;
  const highDrop = (h1.price - h2.price) / h1.price;
  const lowRise = (l2.price - l1.price) / l1.price;
  if (highDrop < 0.015 || lowRise < 0.015) return null;
  const upper = (i: number) => lineAt(h1.i, h1.price, h2.i, h2.price, i);
  const lower = (i: number) => lineAt(l1.i, l1.price, l2.i, l2.price, i);
  const left = Math.max(Math.min(h1.i, h2.i), Math.min(l1.i, l2.i));
  const right = Math.max(h2.i, l2.i);
  const wLeft = upper(left) - lower(left);
  const wRight = upper(right) - lower(right);
  if (!(wLeft > 0 && wRight > 0 && wRight < wLeft * 0.82)) return null;
  const price = bars[n - 1].c;
  const upNow = upper(n - 1);
  const loNow = lower(n - 1);
  if (!(upNow > loNow)) return null;
  const width = (upNow - loNow) / price;
  const pos = (price - loNow) / (upNow - loNow);
  let status: Status = 'forming';
  if (price > upNow) {
    if (!crossedAbove(bars, upNow, 5) || (price - upNow) / upNow > 0.04) return null;
    status = 'breakout';
  } else if (price < loNow) {
    if (!crossedBelow(bars, loNow, 5) || (loNow - price) / loNow > 0.04) return null;
    status = 'breakdown';
  } else if (width > 0.07 && pos > 0.28 && pos < 0.72) return null;
  const quality = score(66, [wRight < wLeft * 0.65 ? 8 : 4, width < 0.05 ? 6 : 0]);
  return {
    pattern: 'symmetrical_triangle',
    bias: 'neutral',
    status,
    quality,
    trigger: status === 'breakdown' ? loNow : upNow,
    invalidation: status === 'breakout' ? loNow : upNow,
    detail: `Highs step down ${inr(h1.price)} to ${inr(h2.price)}, lows step up ${inr(l1.price)} to ${inr(l2.price)}. Close ${inr(price)} is ${status === 'forming' ? 'near a boundary of the squeeze' : status === 'breakout' ? 'just through the upper boundary' : 'just through the lower boundary'}.`,
  };
}

function risingWedge(bars: Bar[], highs: Swing[], lows: Swing[]): Hit | null {
  const n = bars.length;
  const hp = lastPair(highs, n);
  const lp = lastPair(lows, n);
  if (!hp || !lp) return null;
  const [h1, h2] = hp;
  const [l1, l2] = lp;
  const span = Math.max(h2.i, l2.i) - Math.min(h1.i, l1.i);
  if (span < 18 || span > 85 || !overlap(h1, h2, l1, l2)) return null;
  const highRise = (h2.price - h1.price) / h1.price;
  const lowRise = (l2.price - l1.price) / l1.price;
  if (highRise < 0.015 || lowRise < highRise * 1.25) return null;
  const upper = (i: number) => lineAt(h1.i, h1.price, h2.i, h2.price, i);
  const lower = (i: number) => lineAt(l1.i, l1.price, l2.i, l2.price, i);
  const left = Math.min(h1.i, l1.i);
  const right = Math.max(h2.i, l2.i);
  const wLeft = upper(left) - lower(left);
  const wRight = upper(right) - lower(right);
  if (!(wLeft > 0 && wRight > 0 && wRight < wLeft * 0.85)) return null;
  const price = bars[n - 1].c;
  const upNow = upper(n - 1);
  const loNow = lower(n - 1);
  if (!(upNow > loNow * 1.01) || loNow >= h2.price || price > h2.price * 1.005) return null;
  const pos = (price - loNow) / (upNow - loNow);
  let status: Status = 'forming';
  if (price < loNow) {
    if (!crossedBelow(bars, loNow, 5) || (loNow - price) / loNow > 0.04) return null;
    status = 'breakdown';
  } else if (pos > 0.35 || (price - loNow) / price > 0.025) return null;
  const quality = score(66, [lowRise > highRise * 1.6 ? 8 : 4, status === 'breakdown' ? 6 : 0]);
  return {
    pattern: 'rising_wedge',
    bias: 'bearish',
    status,
    quality,
    trigger: loNow,
    invalidation: h2.price,
    detail: `Rising highs ${inr(h1.price)} to ${inr(h2.price)} and faster rising lows ${inr(l1.price)} to ${inr(l2.price)}. Close ${inr(price)} is ${status === 'breakdown' ? 'just through the lower boundary' : 'near the lower boundary'}.`,
  };
}

function fallingWedge(bars: Bar[], highs: Swing[], lows: Swing[]): Hit | null {
  const n = bars.length;
  const hp = lastPair(highs, n);
  const lp = lastPair(lows, n);
  if (!hp || !lp) return null;
  const [h1, h2] = hp;
  const [l1, l2] = lp;
  const span = Math.max(h2.i, l2.i) - Math.min(h1.i, l1.i);
  if (span < 18 || span > 85 || !overlap(h1, h2, l1, l2)) return null;
  const highDrop = (h1.price - h2.price) / h1.price;
  const lowDrop = (l1.price - l2.price) / l1.price;
  if (highDrop < 0.015 || lowDrop < 0 || highDrop < lowDrop * 1.25) return null;
  const upper = (i: number) => lineAt(h1.i, h1.price, h2.i, h2.price, i);
  const lower = (i: number) => lineAt(l1.i, l1.price, l2.i, l2.price, i);
  const left = Math.min(h1.i, l1.i);
  const right = Math.max(h2.i, l2.i);
  const wLeft = upper(left) - lower(left);
  const wRight = upper(right) - lower(right);
  if (!(wLeft > 0 && wRight > 0 && wRight < wLeft * 0.85)) return null;
  const price = bars[n - 1].c;
  const upNow = upper(n - 1);
  const loNow = lower(n - 1);
  if (!(upNow > loNow * 1.01) || upNow <= l2.price || price < l2.price * 0.995) return null;
  const pos = (price - loNow) / (upNow - loNow);
  let status: Status = 'forming';
  if (price > upNow) {
    if (!crossedAbove(bars, upNow, 5) || (price - upNow) / upNow > 0.04) return null;
    status = 'breakout';
  } else if (pos < 0.65 || (upNow - price) / price > 0.025) return null;
  const quality = score(66, [highDrop > lowDrop * 1.6 ? 8 : 4, status === 'breakout' ? 6 : 0, volBoost(bars, h2.i, n)]);
  return {
    pattern: 'falling_wedge',
    bias: 'bullish',
    status,
    quality,
    trigger: upNow,
    invalidation: l2.price,
    detail: `Falling highs ${inr(h1.price)} to ${inr(h2.price)} and slower falling lows ${inr(l1.price)} to ${inr(l2.price)}. Close ${inr(price)} is ${status === 'breakout' ? 'just through the upper boundary' : 'near the upper boundary'}.`,
  };
}

function bullFlag(bars: Bar[]): Hit | null {
  const n = bars.length;
  let best: Hit | null = null;
  for (let flagLen = 5; flagLen <= 16; flagLen++) {
    const flagStart = n - flagLen;
    if (flagStart < 25) continue;
    const poleEnd = flagStart - 1;
    for (let poleLen = 5; poleLen <= 12; poleLen++) {
      const poleStart = poleEnd - poleLen + 1;
      if (poleStart < 1) continue;
      const pole = bars.slice(poleStart, poleEnd + 1);
      const topI = poleStart + pole.reduce((bi, b, i) => (b.h > pole[bi].h ? i : bi), 0);
      if (topI < poleStart + Math.floor(poleLen * 0.55)) continue;
      const base = Math.min(...pole.map((b) => b.l));
      const poleTop = bars[topI].h;
      const rise = (poleTop - base) / base;
      if (rise < 0.14 || rise > 0.4) continue;
      const flag = bars.slice(flagStart);
      const flagHigh = Math.max(...flag.map((b) => b.h));
      const flagLow = Math.min(...flag.map((b) => b.l));
      const retrace = (poleTop - flagLow) / (poleTop - base);
      if (retrace < 0.2 || retrace > 0.5) continue;
      if (flagHigh > poleTop * 1.012) continue;
      const price = bars[n - 1].c;
      const broke = price > flagHigh && (price - flagHigh) / flagHigh <= 0.035 && crossedAbove(bars, flagHigh, 3);
      const inside = price >= flagLow && price <= flagHigh * 1.005 && price <= poleTop;
      if (!inside && !broke) continue;
      if (!broke && flag[flag.length - 1].c > flag[0].c * 1.01) continue;
      const q = score(72, [volBoost(bars, flagStart, n), retrace >= 0.25 && retrace <= 0.42 ? 6 : 2, rise >= 0.15 ? 4 : 0]);
      if (best && q <= best.quality) continue;
      best = {
        pattern: 'bull_flag',
        bias: 'bullish',
        status: broke ? 'breakout' : 'forming',
        quality: q,
        trigger: flagHigh,
        invalidation: flagLow,
        detail: `Advance of ${(rise * 100).toFixed(0)}% into ${inr(poleTop)} (${day(bars[topI].t)}), then a ${flagLen}-session drift down to ${inr(flagLow)} (gave back ${(retrace * 100).toFixed(0)}% of the advance). Close ${inr(price)}.`,
      };
    }
  }
  return best;
}

function bearFlag(bars: Bar[]): Hit | null {
  const n = bars.length;
  let best: Hit | null = null;
  for (let flagLen = 5; flagLen <= 16; flagLen++) {
    const flagStart = n - flagLen;
    if (flagStart < 25) continue;
    const poleEnd = flagStart - 1;
    for (let poleLen = 5; poleLen <= 12; poleLen++) {
      const poleStart = poleEnd - poleLen + 1;
      if (poleStart < 1) continue;
      const pole = bars.slice(poleStart, poleEnd + 1);
      const botI = poleStart + pole.reduce((bi, b, i) => (b.l < pole[bi].l ? i : bi), 0);
      if (botI < poleStart + Math.floor(poleLen * 0.55)) continue;
      const ceil = Math.max(...pole.map((b) => b.h));
      const poleBot = bars[botI].l;
      const drop = (ceil - poleBot) / ceil;
      if (drop < 0.14 || drop > 0.4) continue;
      const flag = bars.slice(flagStart);
      const flagHigh = Math.max(...flag.map((b) => b.h));
      const flagLow = Math.min(...flag.map((b) => b.l));
      const retrace = (flagHigh - poleBot) / (ceil - poleBot);
      if (retrace < 0.2 || retrace > 0.5) continue;
      if (flagLow < poleBot * 0.988) continue;
      const price = bars[n - 1].c;
      const broke = price < flagLow && (flagLow - price) / flagLow <= 0.035 && crossedBelow(bars, flagLow, 3);
      const inside = price <= flagHigh && price >= flagLow * 0.995 && price >= poleBot;
      if (!inside && !broke) continue;
      if (!broke && flag[flag.length - 1].c < flag[0].c * 0.99) continue;
      const q = score(72, [volBoost(bars, flagStart, n), retrace >= 0.25 && retrace <= 0.42 ? 6 : 2, drop >= 0.15 ? 4 : 0]);
      if (best && q <= best.quality) continue;
      best = {
        pattern: 'bear_flag',
        bias: 'bearish',
        status: broke ? 'breakdown' : 'forming',
        quality: q,
        trigger: flagLow,
        invalidation: flagHigh,
        detail: `Decline of ${(drop * 100).toFixed(0)}% into ${inr(poleBot)} (${day(bars[botI].t)}), then a ${flagLen}-session drift up to ${inr(flagHigh)} (retraced ${(retrace * 100).toFixed(0)}% of the drop). Close ${inr(price)}.`,
      };
    }
  }
  return best;
}

function cupAndHandle(bars: Bar[]): Hit | null {
  const n = bars.length;
  let best: Hit | null = null;
  for (let len = 50; len <= 120 && len <= n; len += 5) {
    const w = bars.slice(n - len);
    const handleStart = Math.floor(len * 0.82);
    if (handleStart < 30 || len - handleStart < 8) continue;
    let minI = 0;
    for (let i = 1; i < handleStart; i++) if (w[i].l < w[minI].l) minI = i;
    if (minI < len * 0.28 || minI > len * 0.7) continue;
    const bot = w[minI].l;
    let leftRim = 0;
    const leftEnd = Math.max(2, Math.floor(len * 0.18));
    for (let i = 0; i < leftEnd; i++) leftRim = Math.max(leftRim, w[i].h);
    let rightRim = 0;
    let rightI = minI;
    for (let i = minI + 1; i < handleStart; i++) {
      if (w[i].h >= rightRim) {
        rightRim = w[i].h;
        rightI = i;
      }
    }
    if (!(leftRim > 0) || rightRim < leftRim * 0.98 || rightRim > leftRim * 1.015) continue;
    if (rightI < handleStart - 12) continue;
    const rim = Math.max(leftRim, rightRim);
    const depth = (rim - bot) / rim;
    if (depth < 0.15 || depth > 0.35) continue;
    const zone = bot + 0.3 * (rim - bot);
    let near = 0;
    for (let i = leftEnd; i < handleStart; i++) if (w[i].l <= zone) near += 1;
    if (near < 6) continue;
    const handle = w.slice(handleStart);
    const handleLow = Math.min(...handle.map((b) => b.l));
    const hDepth = (rim - handleLow) / rim;
    if (hDepth < 0.04 || hDepth > 0.1) continue;
    if (rim - handleLow > (rim - bot) * 0.5) continue;
    let tagged = false;
    for (let i = Math.max(minI + 1, handleStart - 10); i < handleStart; i++) {
      if (w[i].h >= rim * 0.985) tagged = true;
    }
    if (!tagged) continue;
    const price = w[w.length - 1].c;
    const broke = price > rim && (price - rim) / rim <= 0.045 && crossedAbove(w, rim, 5);
    const forming = price <= rim * 1.003 && price >= (handleLow + rim) / 2;
    if (!broke && !forming) continue;
    const q = score(68, [depth >= 0.15 && depth <= 0.3 ? 8 : 3, hDepth >= 0.04 && hDepth <= 0.09 ? 6 : 2, near >= 12 ? 5 : 0]);
    if (best && q <= best.quality) continue;
    best = {
      pattern: 'cup_and_handle',
      bias: 'bullish',
      status: broke ? 'breakout' : 'forming',
      quality: q,
      trigger: rim,
      invalidation: handleLow,
      detail: `Rounded base from about ${inr(rim)} down to ${inr(bot)} (${day(w[minI].t)}) and back to ${inr(rightRim)} (${day(w[rightI].t)}). Handle low ${inr(handleLow)}. Close ${inr(price)} is ${broke ? 'just through the rim' : 'inside the handle'}.`,
    };
  }
  return best;
}

export function scanBars(bars: Bar[]): Hit[] {
  if (bars.length < 50 || !(bars[bars.length - 1].c > 0)) return [];
  const pct = majorPct(bars);
  const swings = zigzag(bars, pct);
  const { highs, lows } = pivots(bars, 5);
  const hits: Hit[] = [];
  const add = (h: Hit | null) => {
    if (h && h.quality >= MIN_QUALITY) hits.push(h);
  };
  add(doubleBottom(bars, swings, pct));
  add(doubleTop(bars, swings, pct));
  add(headAndShoulders(bars, swings));
  add(inverseHeadAndShoulders(bars, swings));
  const asc = ascendingTriangle(bars, highs, lows);
  const desc = descendingTriangle(bars, highs, lows);
  add(asc);
  add(desc);
  add(symmetricalTriangle(bars, highs, lows));
  if (!asc) add(risingWedge(bars, highs, lows));
  if (!desc) add(fallingWedge(bars, highs, lows));
  add(bullFlag(bars));
  add(bearFlag(bars));
  add(cupAndHandle(bars));
  hits.sort((a, b) => b.quality - a.quality);
  return hits.slice(0, 3);
}

function path(closes: number[]): Bar[] {
  return closes.map((c, i) => ({
    t: 1_704_067_200 + i * 86_400,
    o: c,
    h: c,
    l: c,
    c,
    v: 1_000_000,
  }));
}

function lin(a: number, b: number, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(a + ((b - a) * i) / Math.max(1, n - 1));
  return out;
}

function segs(parts: number[][]): number[] {
  const out: number[] = [];
  for (const p of parts) out.push(...(out.length ? p.slice(1) : p));
  return out;
}

function expect(bars: Bar[], id: PatternId): void {
  const hits = scanBars(bars);
  if (!hits.some((h) => h.pattern === id)) {
    throw new Error(`expected ${id}, got ${hits.map((h) => `${h.pattern}:${h.quality}:${h.status}`).join(' | ') || 'none'}`);
  }
}

function runSelfTest(): void {
  expect(
    path(segs([lin(90, 100, 15), lin(100, 80, 16), lin(80, 96, 16), lin(96, 80.6, 16), lin(80.6, 93, 18)])),
    'double_bottom',
  );
  expect(
    path(segs([lin(80, 120, 16), lin(120, 100, 14), lin(100, 119, 14), lin(119, 108, 16)])),
    'double_top',
  );
  expect(
    path(
      segs([
        lin(80, 80, 30),
        lin(80, 100, 12),
        lin(100, 90, 10),
        lin(90, 118, 12),
        lin(118, 91, 10),
        lin(91, 103, 10),
        lin(103, 94, 12),
      ]),
    ),
    'head_and_shoulders',
  );
  expect(
    path(
      segs([
        lin(120, 120, 30),
        lin(120, 100, 12),
        lin(100, 112, 10),
        lin(112, 86, 12),
        lin(86, 111, 10),
        lin(111, 98, 10),
        lin(98, 108, 12),
      ]),
    ),
    'inverse_head_and_shoulders',
  );
  expect(path(segs([lin(100, 101, 50), lin(101, 120, 9), lin(120, 113, 12)])), 'bull_flag');
  expect(path(segs([lin(100, 99, 50), lin(99, 80, 9), lin(80, 87, 12)])), 'bear_flag');

  const asc = Array.from({ length: 80 }, (_, i) => {
    const b: Bar = { t: 1_704_067_200 + i * 86_400, o: 96, h: 97, l: 95, c: 96, v: 1_000_000 };
    if (i === 18 || i === 40 || i === 62) {
      b.h = 100;
      b.c = 99;
    }
    if (i === 29) {
      b.l = 88;
      b.c = 90;
      b.h = 93;
    }
    if (i === 51) {
      b.l = 93;
      b.c = 95;
      b.h = 96;
    }
    if (i > 70) {
      b.c = 98;
      b.h = 98.2;
      b.l = 97;
    }
    return b;
  });
  expect(asc, 'ascending_triangle');

  const desc = Array.from({ length: 80 }, (_, i) => {
    const b: Bar = { t: 1_704_067_200 + i * 86_400, o: 96, h: 97, l: 95, c: 96, v: 1_000_000 };
    if (i === 18) {
      b.h = 112;
      b.c = 108;
      b.l = 104;
    }
    if (i === 40) {
      b.h = 106;
      b.c = 103;
      b.l = 101;
    }
    if (i === 62) {
      b.h = 101;
      b.c = 99;
      b.l = 97;
    }
    if (i === 29 || i === 51) {
      b.l = 90;
      b.c = 92;
      b.h = 94;
    }
    if (i > 70) {
      b.c = 91.5;
      b.h = 92.4;
      b.l = 91;
    }
    return b;
  });
  expect(desc, 'descending_triangle');

  const up = scanBars(path(lin(100, 180, 130)));
  if (up.some((h) => h.pattern === 'double_top' || h.pattern === 'head_and_shoulders' || h.pattern === 'double_bottom')) {
    throw new Error(`monotonic rise matched a reversal: ${up.map((h) => h.pattern).join(',')}`);
  }
}

interface YahooChart {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: (number | null)[];
          high?: (number | null)[];
          low?: (number | null)[];
          close?: (number | null)[];
          volume?: (number | null)[];
        }>;
        adjclose?: Array<{ adjclose?: (number | null)[] }>;
      };
    }>;
  };
}

async function fetchDaily(symbol: string, suffix: 'NS' | 'BO'): Promise<Bar[]> {
  const ticker = `${encodeURIComponent(symbol)}.${suffix}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const host = HOSTS[(attempt + symbol.length) % HOSTS.length];
    try {
      const res = await fetch(`${host}/v8/finance/chart/${ticker}?interval=1d&range=1y`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(12_000),
      });
      if (res.status === 429) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      if (!res.ok) return [];
      const j = (await res.json()) as YahooChart;
      const r = j.chart?.result?.[0];
      const ts = r?.timestamp ?? [];
      const q = r?.indicators?.quote?.[0];
      const adj = r?.indicators?.adjclose?.[0]?.adjclose ?? [];
      const bars: Bar[] = [];
      for (let i = 0; i < ts.length; i++) {
        const o = q?.open?.[i];
        const h = q?.high?.[i];
        const l = q?.low?.[i];
        const c = q?.close?.[i];
        const v = q?.volume?.[i];
        if (typeof o !== 'number' || typeof h !== 'number' || typeof l !== 'number' || typeof c !== 'number') continue;
        if (![o, h, l, c].every((x) => Number.isFinite(x) && x > 0)) continue;
        const a = adj[i];
        const scale = typeof a === 'number' && a > 0 ? a / c : 1;
        bars.push({
          t: ts[i],
          o: o * scale,
          h: h * scale,
          l: l * scale,
          c: c * scale,
          v: typeof v === 'number' && v > 0 ? v : 0,
        });
      }
      return bars;
    } catch {
      await sleep(400 * (attempt + 1));
    }
  }
  return [];
}

function loadListings(limit: number): Listing[] {
  const raw = JSON.parse(readFileSync(UNIVERSE, 'utf8')) as {
    stocks: Array<{
      symbol: string;
      name: string;
      exchange: 'NSE' | 'BSE';
      series: string;
      cap: string;
      mktCap: number | null;
    }>;
  };
  let listings: Listing[] = raw.stocks
    .filter((s) => s.symbol && (s.exchange === 'NSE' || s.exchange === 'BSE'))
    .map((s) => ({
      symbol: s.symbol,
      name: s.name,
      exchange: s.exchange,
      series: s.series,
      cap: s.cap,
      mktCap: s.mktCap,
      suffix: s.exchange === 'NSE' ? 'NS' : 'BO',
    }));
  if (limit > 0) {
    listings = listings.sort((a, b) => (b.mktCap ?? 0) - (a.mktCap ?? 0)).slice(0, limit);
  }
  return listings;
}

interface Row {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  series: string;
  cap: string;
  pattern: PatternId;
  bias: Bias;
  status: Status;
  quality: number;
  price: number;
  trigger: number;
  invalidation: number;
  asOf: string;
  avgTurnoverCr: number;
  detail: string;
  /** Last 30 closes, so the UI can draw the same trend spark for every pattern. */
  spark: number[];
}

async function mapPool<T>(items: T[], limit: number, fn: (item: T, index: number) => Promise<void>): Promise<void> {
  let cursor = 0;
  async function worker(): Promise<void> {
    for (;;) {
      const i = cursor;
      cursor += 1;
      if (i >= items.length) return;
      await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: limit }, () => worker()));
}

async function main(): Promise<void> {
  runSelfTest();
  if (process.argv.includes('--self-test')) {
    console.log('self-test passed');
    return;
  }
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.split('=')[1]) : 0;
  const listings = loadListings(Number.isFinite(limit) ? limit : 0);
  const matches: Row[] = [];
  const asOfCount = new Map<string, number>();
  let done = 0;
  let withHistory = 0;
  let failed = 0;
  let thin = 0;

  const checkpoint = (partial: boolean) => {
    mkdirSync(join(process.cwd(), '.scratch'), { recursive: true });
    const asOf = [...asOfCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const grouped = PATTERNS.map((p) => {
      const rows = matches
        .filter((m) => m.pattern === p.id)
        .sort((a, b) => b.quality - a.quality || b.avgTurnoverCr - a.avgTurnoverCr);
      return { ...p, count: rows.length, matches: rows };
    });
    writeFileSync(
      OUT,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          partial,
          asOf,
          source: 'Yahoo Finance daily bars (quote adjusted by adjclose). NSE symbols use .NS; BSE-only symbols use .BO.',
          note: 'Geometry screen of classical chart patterns. A match describes recent price shape. It is not a probability, a forecast, or a recommendation.',
          universe: {
            listed: listings.length,
            scanned: done,
            withHistory,
            thinHistory: thin,
            noBars: failed,
          },
          patterns: grouped,
        },
        null,
        2,
      ),
    );
  };

  await mapPool(listings, 4, async (s) => {
    await sleep(120);
    const bars = await fetchDaily(s.symbol, s.suffix);
    done += 1;
    if (bars.length < 70) {
      if (bars.length === 0) failed += 1;
      else thin += 1;
    } else {
      withHistory += 1;
      const asOf = day(bars[bars.length - 1].t);
      asOfCount.set(asOf, (asOfCount.get(asOf) ?? 0) + 1);
      const ageDays = (Date.now() - bars[bars.length - 1].t * 1000) / 86_400_000;
      if (ageDays <= 12 && bars[bars.length - 1].c >= 1) {
        const window = bars.slice(-20);
        const avgTurnoverCr = window.reduce((a, b) => a + b.c * b.v, 0) / window.length / 1e7;
        for (const hit of scanBars(bars)) {
          matches.push({
            symbol: s.symbol,
            name: s.name,
            exchange: s.exchange,
            series: s.series,
            cap: s.cap,
            pattern: hit.pattern,
            bias: hit.bias,
            status: hit.status,
            quality: hit.quality,
            price: Math.round(bars[bars.length - 1].c * 100) / 100,
            trigger: Math.round(hit.trigger * 100) / 100,
            invalidation: Math.round(hit.invalidation * 100) / 100,
            asOf,
            avgTurnoverCr: Math.round(avgTurnoverCr * 100) / 100,
            detail: hit.detail,
            spark: bars.slice(-30).map((b) => Math.round(b.c * 100) / 100),
          });
        }
      }
    }
    if (done % 100 === 0 || done === listings.length) {
      console.log(`chart-patterns: ${done}/${listings.length} history=${withHistory} matches=${matches.length} noBars=${failed}`);
      checkpoint(done !== listings.length);
    }
  });

  checkpoint(false);
  console.log(`wrote ${OUT}`);
  for (const p of PATTERNS) {
    const rows = matches
      .filter((m) => m.pattern === p.id)
      .sort((a, b) => b.quality - a.quality || b.avgTurnoverCr - a.avgTurnoverCr);
    console.log(`\n${p.name} [${p.bias}] ${rows.length}`);
    for (const r of rows.slice(0, 8)) {
      console.log(`  ${r.quality} ${r.status} ${r.exchange}:${r.symbol} ${r.price}  ${r.detail}`);
    }
  }
}

const isDirect = process.argv[1]?.replace(/\\/g, '/').includes('scripts/ci/chart-patterns.ts');
if (isDirect) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
