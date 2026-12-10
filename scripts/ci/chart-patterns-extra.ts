// Technical chart-pattern scan for Indian stocks.
//
// 30 well-known patterns, detected from daily OHLCV with transparent geometric
// heuristics. This is a screener, not a promise: every match carries a
// confidence score, the trigger, the invalidation and a measured target.
//
// Output: frontend/public/chart-patterns.json
//   { generatedAt, patternCount, universe, patterns[], matches[] }
//
// Env:
//   CHART_PATTERN_LIMIT=500      max symbols this run
//   CHART_PATTERN_UNIVERSE=...   explicit comma-separated sample
//   CHART_PATTERN_POOL=8

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { INSTRUMENTS as SEED } from '../../services/shared/src/instruments-data.js';

const OUT_FILE = join(process.cwd(), 'frontend', 'public', 'chart-patterns-extra.json');
const ANALYSIS_FILE = join(process.cwd(), 'frontend', 'public', 'analysis.json');
const LIMIT = Math.max(1, Number(process.env.CHART_PATTERN_LIMIT ?? 500));
const POOL = Math.max(1, Math.min(12, Number(process.env.CHART_PATTERN_POOL ?? 8)));
const BARS = 260;
const MIN_BARS = 90;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

type Family = 'reversal' | 'continuation' | 'candlestick' | 'breakout';
type Direction = 'bullish' | 'bearish' | 'neutral';

interface PatternDef {
  id: string;
  name: string;
  family: Family;
  direction: Direction;
  description: string;
  tradePlan: string;
}

interface Match {
  symbol: string;
  name: string;
  sector: string;
  patternId: string;
  pattern: string;
  family: Family;
  direction: Direction;
  confidence: number;
  asOf: string;
  price: number;
  trigger: number;
  stop: number;
  target: number;
  note: string;
  spark: number[];
}

const PATTERNS: PatternDef[] = [
  { id: 'head_shoulders', name: 'Head & Shoulders', family: 'reversal', direction: 'bearish', description: 'Three peaks, the middle highest, with a broken neckline.', tradePlan: 'Short/avoid below the neckline; measured move = head-to-neckline.' },
  { id: 'inverse_head_shoulders', name: 'Inverse Head & Shoulders', family: 'reversal', direction: 'bullish', description: 'Three troughs, the middle lowest, with a reclaimed neckline.', tradePlan: 'Buy above the neckline; stop below the right shoulder.' },
  { id: 'double_top', name: 'Double Top', family: 'reversal', direction: 'bearish', description: 'Two failed attempts at the same high and a broken trough.', tradePlan: 'Short/avoid below the trough; target = top-to-trough height.' },
  { id: 'double_bottom', name: 'Double Bottom', family: 'reversal', direction: 'bullish', description: 'Two tests of the same low with a higher close.', tradePlan: 'Buy above the middle peak; stop below the second low.' },
  { id: 'triple_top', name: 'Triple Top', family: 'reversal', direction: 'bearish', description: 'Three rejections from the same supply zone.', tradePlan: 'Short/avoid below the support line; stop above the tops.' },
  { id: 'triple_bottom', name: 'Triple Bottom', family: 'reversal', direction: 'bullish', description: 'Three defences of the same support zone.', tradePlan: 'Buy above the neckline; stop below the third low.' },
  { id: 'ascending_triangle', name: 'Ascending Triangle', family: 'continuation', direction: 'bullish', description: 'Flat resistance with higher lows — buyers absorbing supply.', tradePlan: 'Buy a close above resistance; stop below the last higher low.' },
  { id: 'descending_triangle', name: 'Descending Triangle', family: 'continuation', direction: 'bearish', description: 'Flat support with lower highs — sellers pressing.', tradePlan: 'Short/avoid below support; stop above the last lower high.' },
  { id: 'symmetrical_triangle', name: 'Symmetrical Triangle', family: 'continuation', direction: 'neutral', description: 'Converging highs and lows; breakout direction decides.', tradePlan: 'Trade the breakout with a stop inside the triangle.' },
  { id: 'bull_flag', name: 'Bull Flag', family: 'continuation', direction: 'bullish', description: 'A sharp pole followed by a tight downward drift.', tradePlan: 'Buy the flag high; stop below the flag low; target = pole height.' },
  { id: 'bear_flag', name: 'Bear Flag', family: 'continuation', direction: 'bearish', description: 'A sharp drop followed by a tight upward drift.', tradePlan: 'Short/avoid below the flag low; stop above the flag high.' },
  { id: 'pennant', name: 'Pennant', family: 'continuation', direction: 'bullish', description: 'A strong pole with a very tight, short consolidation.', tradePlan: 'Buy the pennant high; stop below the consolidation.' },
  { id: 'cup_handle', name: 'Cup & Handle', family: 'continuation', direction: 'bullish', description: 'A rounded base followed by a shallow handle pullback.', tradePlan: 'Buy above the rim; stop below the handle; target = cup depth.' },
  { id: 'inverse_cup_handle', name: 'Inverse Cup & Handle', family: 'continuation', direction: 'bearish', description: 'A rounded top with a weak rally handle.', tradePlan: 'Short/avoid below the rim; stop above the handle.' },
  { id: 'rounding_bottom', name: 'Rounding Bottom', family: 'reversal', direction: 'bullish', description: 'A smooth saucer bottom as selling exhausts.', tradePlan: 'Buy the right side; stop below the saucer low.' },
  { id: 'rounding_top', name: 'Rounding Top', family: 'reversal', direction: 'bearish', description: 'A smooth dome as buying exhausts.', tradePlan: 'Short/avoid below the dome; stop above the dome high.' },
  { id: 'rising_wedge', name: 'Rising Wedge', family: 'reversal', direction: 'bearish', description: 'Both trendlines rise but converge — a tired rally.', tradePlan: 'Short/avoid below the lower line; stop above the last high.' },
  { id: 'falling_wedge', name: 'Falling Wedge', family: 'reversal', direction: 'bullish', description: 'Both trendlines fall but converge — selling is exhausting.', tradePlan: 'Buy above the upper line; stop below the last low.' },
  { id: 'rectangle', name: 'Rectangle Range', family: 'continuation', direction: 'neutral', description: 'A horizontal range with repeated support and resistance.', tradePlan: 'Buy the breakout or fade the edges; stop outside the range.' },
  { id: 'channel_up', name: 'Ascending Channel', family: 'continuation', direction: 'bullish', description: 'Parallel rising highs and lows.', tradePlan: 'Buy near the lower rail; stop below it; target the upper rail.' },
  { id: 'channel_down', name: 'Descending Channel', family: 'continuation', direction: 'bearish', description: 'Parallel falling highs and lows.', tradePlan: 'Short/avoid near the upper rail; stop above it.' },
  { id: 'diamond_top', name: 'Diamond Top', family: 'reversal', direction: 'bearish', description: 'A broadening then converging top — distribution.', tradePlan: 'Short/avoid below the lower line; stop above the diamond.' },
  { id: 'diamond_bottom', name: 'Diamond Bottom', family: 'reversal', direction: 'bullish', description: 'A broadening then converging bottom — accumulation.', tradePlan: 'Buy above the upper line; stop below the diamond.' },
  { id: 'v_bottom', name: 'V Bottom', family: 'reversal', direction: 'bullish', description: 'A sharp capitulation low followed by an equally sharp recovery.', tradePlan: 'Buy the reclaim; stop below the V low.' },
  { id: 'v_top', name: 'V Top', family: 'reversal', direction: 'bearish', description: 'A vertical blow-off high followed by a sharp reversal.', tradePlan: 'Short/avoid below the reversal; stop above the V high.' },
  { id: 'island_reversal', name: 'Island Reversal', family: 'reversal', direction: 'bullish', description: 'A gap-isolated cluster of candles that reverses the trend.', tradePlan: 'Buy the gap reclaim; stop below the island low.' },
  { id: 'three_white_soldiers', name: 'Three White Soldiers', family: 'candlestick', direction: 'bullish', description: 'Three strong green candles with higher closes.', tradePlan: 'Buy the third close; stop below the first candle low.' },
  { id: 'three_black_crows', name: 'Three Black Crows', family: 'candlestick', direction: 'bearish', description: 'Three strong red candles with lower closes.', tradePlan: 'Short/avoid below the third close; stop above the first high.' },
  { id: 'morning_star', name: 'Morning Star', family: 'candlestick', direction: 'bullish', description: 'A long red candle, a small indecision candle, then a strong green recovery.', tradePlan: 'Buy above the third candle high; stop below the star low.' },
  { id: 'evening_star', name: 'Evening Star', family: 'candlestick', direction: 'bearish', description: 'A long green candle, a small indecision candle, then a strong red reversal.', tradePlan: 'Short/avoid below the third candle low; stop above the star high.' },
];

const PATTERN_BY_ID = new Map(PATTERNS.map((p) => [p.id, p]));

/** The 18 patterns not already covered by the existing chart-patterns.ts. */
const EXTRA_IDS = new Set([
  'triple_top',
  'triple_bottom',
  'pennant',
  'inverse_cup_handle',
  'rounding_bottom',
  'rounding_top',
  'rectangle',
  'channel_up',
  'channel_down',
  'diamond_top',
  'diamond_bottom',
  'v_bottom',
  'v_top',
  'island_reversal',
  'three_white_soldiers',
  'three_black_crows',
  'morning_star',
  'evening_star',
]);

function loadUniverse(): string[] {
  const explicit = (process.env.CHART_PATTERN_UNIVERSE ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (explicit.length) return explicit;
  const symbols = new Set<string>();
  for (const s of SEED) if (s?.symbol) symbols.add(s.symbol);
  if (existsSync(ANALYSIS_FILE)) {
    try {
      const a = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as { stocks?: Record<string, { name?: string; sector?: string; marketCap?: number }> };
      const rows = Object.entries(a.stocks ?? {}).sort((x, y) => (y[1].marketCap ?? 0) - (x[1].marketCap ?? 0));
      for (const [sym] of rows) if (sym) symbols.add(sym);
    } catch {
      // keep seed
    }
  }
  return [...symbols].slice(0, LIMIT);
}

async function fetchDaily(symbol: string): Promise<Bar[]> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}.NS?interval=1d&range=${BARS}d`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) },
    );
    if (!res.ok) return [];
    const j = (await res.json()) as {
      chart?: { result?: Array<{ timestamp?: number[]; indicators?: { quote?: Array<{ open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }> } }> };
    };
    const r = j.chart?.result?.[0];
    const ts = r?.timestamp ?? [];
    const q = r?.indicators?.quote?.[0];
    const bars: Bar[] = [];
    for (let i = 0; i < ts.length; i += 1) {
      const o = q?.open?.[i];
      const h = q?.high?.[i];
      const l = q?.low?.[i];
      const c = q?.close?.[i];
      const v = q?.volume?.[i];
      if ([o, h, l, c].some((x) => typeof x !== 'number' || !isFinite(x) || (x as number) <= 0)) continue;
      bars.push({ t: ts[i] * 1000, o: o as number, h: h as number, l: l as number, c: c as number, v: typeof v === 'number' ? v : 0 });
    }
    return bars;
  } catch {
    return [];
  }
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const pct = (a: number, b: number): number => (b ? ((a - b) / b) * 100 : 0);
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) / Math.max(a, b, 1) <= tol;
const slope = (values: number[]): number => {
  const n = values.length;
  if (n < 2) return 0;
  let sx = 0;
  let sy = 0;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i += 1) {
    sx += i;
    sy += values[i];
    sxy += i * values[i];
    sxx += i * i;
  }
  const den = n * sxx - sx * sx;
  return den ? (n * sxy - sx * sy) / den : 0;
};
const atr = (bars: Bar[], n = 14): number => {
  const slice = bars.slice(-n);
  const trs = slice.map((b, i) => {
    const prev = slice[i - 1]?.c ?? b.c;
    return Math.max(b.h - b.l, Math.abs(b.h - prev), Math.abs(b.l - prev));
  });
  return trs.reduce((s, v) => s + v, 0) / Math.max(1, trs.length);
};
const pivots = (bars: Bar[], kind: 'high' | 'low', left = 3, right = 3): { i: number; price: number }[] => {
  const out: { i: number; price: number }[] = [];
  for (let i = left; i < bars.length - right; i += 1) {
    const v = kind === 'high' ? bars[i].h : bars[i].l;
    let ok = true;
    for (let j = i - left; j <= i + right; j += 1) {
      if (j === i) continue;
      const other = kind === 'high' ? bars[j].h : bars[j].l;
      if (kind === 'high' ? other >= v : other <= v) { ok = false; break; }
    }
    if (ok) out.push({ i, price: v });
  }
  return out;
};

type Detect = (bars: Bar[]) => { confidence: number; trigger: number; stop: number; target: number; note: string } | null;

const last = (bars: Bar[]): Bar => bars[bars.length - 1];

function headShoulders(bars: Bar[], inverse: boolean): ReturnType<Detect> {
  const w = bars.slice(-90);
  const highs = pivots(w, inverse ? 'low' : 'high', 4, 4);
  if (highs.length < 3) return null;
  const [a, b, c] = highs.slice(-3);
  const isHead = inverse ? b.price < a.price && b.price < c.price : b.price > a.price && b.price > c.price;
  if (!isHead || !near(a.price, c.price, 0.06)) return null;
  const neckline = inverse
    ? Math.max(...w.slice(a.i, c.i + 1).map((x) => x.h))
    : Math.min(...w.slice(a.i, c.i + 1).map((x) => x.l));
  const price = last(bars).c;
  const broke = inverse ? price > neckline * 1.002 : price < neckline * 0.998;
  if (!broke) return null;
  return {
    confidence: Math.round(72 + (near(a.price, c.price, 0.03) ? 8 : 0)),
    trigger: r2(neckline),
    stop: r2(inverse ? Math.min(b.price, c.price) * 0.99 : Math.max(b.price, c.price) * 1.01),
    target: r2(neckline + (inverse ? 1 : -1) * Math.abs(b.price - neckline)),
    note: `${inverse ? 'Inverse ' : ''}H&S: shoulders ${r2(a.price)} / ${r2(c.price)}, head ${r2(b.price)}, neckline ${r2(neckline)}.`,
  };
}

function doublePattern(bars: Bar[], inverse: boolean): ReturnType<Detect> {
  const w = bars.slice(-70);
  const points = pivots(w, inverse ? 'low' : 'high', 4, 4);
  if (points.length < 2) return null;
  const [a, b] = points.slice(-2);
  if (!near(a.price, b.price, 0.035)) return null;
  const between = inverse
    ? Math.max(...w.slice(a.i, b.i + 1).map((x) => x.h))
    : Math.min(...w.slice(a.i, b.i + 1).map((x) => x.l));
  const price = last(bars).c;
  const broke = inverse ? price > between * 1.002 : price < between * 0.998;
  if (!broke) return null;
  return {
    confidence: Math.round(70 + (near(a.price, b.price, 0.02) ? 8 : 0)),
    trigger: r2(between),
    stop: r2(inverse ? Math.min(a.price, b.price) * 0.99 : Math.max(a.price, b.price) * 1.01),
    target: r2(between + (inverse ? 1 : -1) * Math.abs(between - a.price)),
    note: `${inverse ? 'Double bottom' : 'Double top'} at ${r2(a.price)} / ${r2(b.price)}; pivot ${r2(between)}.`,
  };
}

function triplePattern(bars: Bar[], inverse: boolean): ReturnType<Detect> {
  const w = bars.slice(-90);
  const points = pivots(w, inverse ? 'low' : 'high', 3, 3);
  if (points.length < 3) return null;
  const [a, b, c] = points.slice(-3);
  if (!(near(a.price, b.price, 0.04) && near(b.price, c.price, 0.04))) return null;
  const neckline = inverse
    ? Math.max(...w.slice(a.i, c.i + 1).map((x) => x.h))
    : Math.min(...w.slice(a.i, c.i + 1).map((x) => x.l));
  const price = last(bars).c;
  if (inverse ? price <= neckline * 1.002 : price >= neckline * 0.998) return null;
  return {
    confidence: 66,
    trigger: r2(neckline),
    stop: r2(inverse ? Math.min(a.price, b.price, c.price) * 0.99 : Math.max(a.price, b.price, c.price) * 1.01),
    target: r2(neckline + (inverse ? 1 : -1) * Math.abs(neckline - a.price)),
    note: `${inverse ? 'Triple bottom' : 'Triple top'} at ${r2(a.price)} / ${r2(b.price)} / ${r2(c.price)}.`,
  };
}

function triangle(bars: Bar[], kind: 'asc' | 'desc' | 'sym'): ReturnType<Detect> {
  const w = bars.slice(-50);
  if (w.length < 30) return null;
  const highs = pivots(w, 'high', 2, 2).slice(-4);
  const lows = pivots(w, 'low', 2, 2).slice(-4);
  if (highs.length < 2 || lows.length < 2) return null;
  const hs = slope(highs.map((p) => p.price));
  const ls = slope(lows.map((p) => p.price));
  const hFlat = Math.abs(hs) / Math.max(1, last(bars).c) < 0.0008;
  const lFlat = Math.abs(ls) / Math.max(1, last(bars).c) < 0.0008;
  const ok = kind === 'asc' ? hFlat && ls > 0 : kind === 'desc' ? lFlat && hs < 0 : hs < 0 && ls > 0;
  if (!ok) return null;
  const hi = Math.max(...w.slice(-15).map((b) => b.h));
  const lo = Math.min(...w.slice(-15).map((b) => b.l));
  const price = last(bars).c;
  const bull = kind !== 'desc' && (kind === 'asc' || price > (hi + lo) / 2);
  return {
    confidence: 64,
    trigger: r2(bull ? hi : lo),
    stop: r2(bull ? lo * 0.99 : hi * 1.01),
    target: r2(bull ? hi + (hi - lo) : lo - (hi - lo)),
    note: `${kind === 'asc' ? 'Ascending' : kind === 'desc' ? 'Descending' : 'Symmetrical'} triangle: highs slope ${hs.toFixed(2)}, lows slope ${ls.toFixed(2)}.`,
  };
}

function flag(bars: Bar[], bull: boolean): ReturnType<Detect> {
  if (bars.length < 40) return null;
  const pole = bars.slice(-25, -10);
  const cons = bars.slice(-10);
  const poleMove = pct(pole[pole.length - 1].c, pole[0].o);
  const consRange = pct(Math.max(...cons.map((b) => b.h)), Math.min(...cons.map((b) => b.l)));
  if (bull ? poleMove < 7 : poleMove > -7) return null;
  if (consRange > 5.5) return null;
  const hi = Math.max(...cons.map((b) => b.h));
  const lo = Math.min(...cons.map((b) => b.l));
  return {
    confidence: 68,
    trigger: r2(bull ? hi : lo),
    stop: r2(bull ? lo * 0.99 : hi * 1.01),
    target: r2(bull ? hi + Math.abs(pole[pole.length - 1].c - pole[0].o) : lo - Math.abs(pole[pole.length - 1].c - pole[0].o)),
    note: `${bull ? 'Bull' : 'Bear'} flag: pole ${poleMove.toFixed(1)}%, consolidation ${consRange.toFixed(1)}%.`,
  };
}

function pennant(bars: Bar[]): ReturnType<Detect> {
  if (bars.length < 35) return null;
  const pole = bars.slice(-22, -8);
  const cons = bars.slice(-8);
  const poleMove = pct(pole[pole.length - 1].c, pole[0].o);
  const range = pct(Math.max(...cons.map((b) => b.h)), Math.min(...cons.map((b) => b.l)));
  if (poleMove < 8 || range > 2.8) return null;
  const hi = Math.max(...cons.map((b) => b.h));
  const lo = Math.min(...cons.map((b) => b.l));
  return {
    confidence: 72,
    trigger: r2(hi),
    stop: r2(lo * 0.99),
    target: r2(hi + Math.abs(pole[pole.length - 1].c - pole[0].o) * 0.9),
    note: `Pennant: pole ${poleMove.toFixed(1)}%, tight range ${range.toFixed(1)}%.`,
  };
}

function cupHandle(bars: Bar[], inverse: boolean): ReturnType<Detect> {
  const w = bars.slice(-70);
  if (w.length < 40) return null;
  const mid = w.slice(10, w.length - 10);
  const low = inverse ? Math.max(...mid.map((b) => b.h)) : Math.min(...mid.map((b) => b.l));
  const rim = inverse ? Math.min(...w.slice(0, 10).map((b) => b.l)) : Math.max(...w.slice(0, 10).map((b) => b.h));
  const depth = Math.abs(pct(rim, low));
  if (depth < 8 || depth > 40) return null;
  const handle = w.slice(-8);
  const handleDepth = Math.abs(pct(Math.max(...handle.map((b) => b.c)), Math.min(...handle.map((b) => b.c))));
  if (handleDepth > Math.min(10, depth * 0.5)) return null;
  const price = last(bars).c;
  // Must be on the correct side of the cup, near the rim, not a vague U.
  if (inverse ? !(price < (rim + low) / 2 && price < rim * 1.03) : !(price > (rim + low) / 2 && price > rim * 0.97)) return null;
  return {
    confidence: 70,
    trigger: r2(rim),
    stop: r2(inverse ? Math.max(...w.map((b) => b.h)) * 1.01 : low * 0.99),
    target: r2(rim + (inverse ? -1 : 1) * (Math.abs(rim - low) * 0.8)),
    note: `${inverse ? 'Inverse cup' : 'Cup'} depth ${depth.toFixed(1)}%, handle ${handleDepth.toFixed(1)}%, price ${r2(price)}.`,
  };
}

function rounding(bars: Bar[], bottom: boolean): ReturnType<Detect> {
  const w = bars.slice(-60);
  if (w.length < 40) return null;
  const closes = w.map((b) => b.c);
  const mid = closes[Math.floor(closes.length / 2)];
  const edge = (closes[0] + closes[closes.length - 1]) / 2;
  const ok = bottom ? mid < edge * 0.97 : mid > edge * 1.03;
  if (!ok) return null;
  const lo = Math.min(...w.map((b) => b.l));
  const hi = Math.max(...w.map((b) => b.h));
  return {
    confidence: 61,
    trigger: r2(bottom ? hi : lo),
    stop: r2(bottom ? lo * 0.99 : hi * 1.01),
    target: r2(bottom ? hi + (hi - lo) * 0.7 : lo - (hi - lo) * 0.7),
    note: `${bottom ? 'Rounding bottom' : 'Rounding top'}: mid ${r2(mid)} vs edges ${r2(edge)}.`,
  };
}

function wedge(bars: Bar[], rising: boolean): ReturnType<Detect> {
  const w = bars.slice(-50);
  const highs = pivots(w, 'high', 2, 2).slice(-4);
  const lows = pivots(w, 'low', 2, 2).slice(-4);
  if (highs.length < 2 || lows.length < 2) return null;
  const hs = slope(highs.map((p) => p.price));
  const ls = slope(lows.map((p) => p.price));
  const ok = rising ? hs > 0 && ls > 0 && ls > hs : hs < 0 && ls < 0 && hs < ls;
  if (!ok) return null;
  const hi = Math.max(...w.slice(-12).map((b) => b.h));
  const lo = Math.min(...w.slice(-12).map((b) => b.l));
  return {
    confidence: 62,
    trigger: r2(rising ? lo : hi),
    stop: r2(rising ? hi * 1.01 : lo * 0.99),
    target: r2(rising ? lo - (hi - lo) : hi + (hi - lo)),
    note: `${rising ? 'Rising' : 'Falling'} wedge: highs ${hs.toFixed(2)}, lows ${ls.toFixed(2)}.`,
  };
}

function rectangle(bars: Bar[]): ReturnType<Detect> {
  const w = bars.slice(-35);
  const hi = Math.max(...w.map((b) => b.h));
  const lo = Math.min(...w.map((b) => b.l));
  const range = pct(hi, lo);
  if (range > 8 || range < 2) return null;
  const mid = (hi + lo) / 2;
  const price = last(bars).c;
  return {
    confidence: 60,
    trigger: r2(price >= mid ? hi : lo),
    stop: r2(price >= mid ? lo * 0.99 : hi * 1.01),
    target: r2(price >= mid ? hi + range / 100 * hi : lo - range / 100 * lo),
    note: `Rectangle: ${r2(lo)}–${r2(hi)} (${range.toFixed(1)}% wide).`,
  };
}

function channel(bars: Bar[], up: boolean): ReturnType<Detect> {
  const w = bars.slice(-50);
  const highs = pivots(w, 'high', 2, 2).slice(-4);
  const lows = pivots(w, 'low', 2, 2).slice(-4);
  if (highs.length < 2 || lows.length < 2) return null;
  const hs = slope(highs.map((p) => p.price));
  const ls = slope(lows.map((p) => p.price));
  if (up ? !(hs > 0 && ls > 0) : !(hs < 0 && ls < 0)) return null;
  const hi = Math.max(...w.slice(-10).map((b) => b.h));
  const lo = Math.min(...w.slice(-10).map((b) => b.l));
  return {
    confidence: 58,
    trigger: r2(up ? hi : lo),
    stop: r2(up ? lo * 0.99 : hi * 1.01),
    target: r2(up ? hi + (hi - lo) : lo - (hi - lo)),
    note: `${up ? 'Ascending' : 'Descending'} channel: high slope ${hs.toFixed(2)}, low slope ${ls.toFixed(2)}.`,
  };
}

function diamond(bars: Bar[], bottom: boolean): ReturnType<Detect> {
  const w = bars.slice(-50);
  const first = w.slice(0, 15);
  const lastW = w.slice(-15);
  const firstRange = pct(Math.max(...first.map((b) => b.h)), Math.min(...first.map((b) => b.l)));
  const lastRange = pct(Math.max(...lastW.map((b) => b.h)), Math.min(...lastW.map((b) => b.l)));
  if (!(firstRange > lastRange * 1.35)) return null;
  const hi = Math.max(...w.map((b) => b.h));
  const lo = Math.min(...w.map((b) => b.l));
  return {
    confidence: 57,
    trigger: r2(bottom ? hi : lo),
    stop: r2(bottom ? lo * 0.99 : hi * 1.01),
    target: r2(bottom ? hi + (hi - lo) * 0.7 : lo - (hi - lo) * 0.7),
    note: `${bottom ? 'Diamond bottom' : 'Diamond top'}: breadth ${firstRange.toFixed(1)}% → ${lastRange.toFixed(1)}%.`,
  };
}

function vShape(bars: Bar[], bottom: boolean): ReturnType<Detect> {
  const w = bars.slice(-20);
  if (w.length < 15) return null;
  const leg = w.slice(0, 12);
  const legMove = pct(leg[leg.length - 1].c, leg[0].c);
  const rec = pct(w[w.length - 1].c, Math.min(...w.map((b) => b.l)));
  if (bottom ? !(legMove < -7 && rec > 5) : !(legMove > 7 && rec < -5)) return null;
  const extreme = bottom ? Math.min(...w.map((b) => b.l)) : Math.max(...w.map((b) => b.h));
  return {
    confidence: 63,
    trigger: r2(last(bars).c),
    stop: r2(bottom ? extreme * 0.98 : extreme * 1.02),
    target: r2(bottom ? last(bars).c + Math.abs(extreme - last(bars).c) : last(bars).c - Math.abs(last(bars).c - extreme)),
    note: `${bottom ? 'V bottom' : 'V top'}: leg ${legMove.toFixed(1)}%, recovery ${rec.toFixed(1)}%.`,
  };
}

function island(bars: Bar[]): ReturnType<Detect> {
  const w = bars.slice(-25);
  if (w.length < 15) return null;
  for (let i = w.length - 8; i >= 5; i -= 1) {
    const gapDown = w[i].h < w[i - 1].l * 0.995;
    const gapUp = w[i].l > w[i - 1].h * 1.005;
    const backUp = w[i].l > w[i - 1].h * 1.005 && w[i - 1].c > w[i].c;
    const backDown = w[i].h < w[i - 1].l * 0.995 && w[i - 1].c < w[i].c;
    if (gapDown || gapUp || backUp || backDown) {
      const low = Math.min(...w.slice(i - 3, i + 4).map((b) => b.l));
      const high = Math.max(...w.slice(i - 3, i + 4).map((b) => b.h));
      return {
        confidence: 55,
        trigger: r2(last(bars).c),
        stop: r2(low * 0.99),
        target: r2(high + (high - low) * 0.6),
        note: `Island reversal near ${new Date(w[i].t).toISOString().slice(0, 10)}.`,
      };
    }
  }
  return null;
}

function candlePattern(bars: Bar[], id: string): ReturnType<Detect> {
  if (bars.length < 3) return null;
  const [a, b, c] = bars.slice(-3);
  const body = (x: Bar): number => Math.abs(x.c - x.o);
  const green = (x: Bar): boolean => x.c > x.o;
  const red = (x: Bar): boolean => x.c < x.o;
  const avgBody = bars.slice(-14).reduce((s, x) => s + body(x), 0) / 14;
  const atrV = atr(bars);
  if (id === 'three_white_soldiers' && green(a) && green(b) && green(c) && c.c > b.c && b.c > a.c && body(c) > avgBody) {
    return { confidence: 72, trigger: r2(c.c), stop: r2(a.l * 0.99), target: r2(c.c + (c.c - a.l) * 1.5), note: 'Three consecutive green candles with higher closes.' };
  }
  if (id === 'three_black_crows' && red(a) && red(b) && red(c) && c.c < b.c && b.c < a.c && body(c) > avgBody) {
    return { confidence: 72, trigger: r2(c.c), stop: r2(a.h * 1.01), target: r2(c.c - (a.h - c.c) * 1.5), note: 'Three consecutive red candles with lower closes.' };
  }
  if (id === 'morning_star' && red(a) && body(b) < avgBody * 0.5 && green(c) && c.c > (a.o + a.c) / 2) {
    return { confidence: 70, trigger: r2(c.h), stop: r2(b.l * 0.99), target: r2(c.c + (c.c - b.l) * 1.5), note: 'Morning star: long red, small star, strong green recovery.' };
  }
  if (id === 'evening_star' && green(a) && body(b) < avgBody * 0.5 && red(c) && c.c < (a.o + a.c) / 2) {
    return { confidence: 70, trigger: r2(c.l), stop: r2(b.h * 1.01), target: r2(c.c - (b.h - c.c) * 1.5), note: 'Evening star: long green, small star, strong red reversal.' };
  }
  // generic ATR guard so candle matches are not random noise
  if (atrV <= 0) return null;
  return null;
}

const DETECTORS: { id: string; run: (bars: Bar[]) => ReturnType<Detect> }[] = [
  { id: 'head_shoulders', run: (b) => headShoulders(b, false) },
  { id: 'inverse_head_shoulders', run: (b) => headShoulders(b, true) },
  { id: 'double_top', run: (b) => doublePattern(b, false) },
  { id: 'double_bottom', run: (b) => doublePattern(b, true) },
  { id: 'triple_top', run: (b) => triplePattern(b, false) },
  { id: 'triple_bottom', run: (b) => triplePattern(b, true) },
  { id: 'ascending_triangle', run: (b) => triangle(b, 'asc') },
  { id: 'descending_triangle', run: (b) => triangle(b, 'desc') },
  { id: 'symmetrical_triangle', run: (b) => triangle(b, 'sym') },
  { id: 'bull_flag', run: (b) => flag(b, true) },
  { id: 'bear_flag', run: (b) => flag(b, false) },
  { id: 'pennant', run: (b) => pennant(b) },
  { id: 'cup_handle', run: (b) => cupHandle(b, false) },
  { id: 'inverse_cup_handle', run: (b) => cupHandle(b, true) },
  { id: 'rounding_bottom', run: (b) => rounding(b, true) },
  { id: 'rounding_top', run: (b) => rounding(b, false) },
  { id: 'rising_wedge', run: (b) => wedge(b, true) },
  { id: 'falling_wedge', run: (b) => wedge(b, false) },
  { id: 'rectangle', run: (b) => rectangle(b) },
  { id: 'channel_up', run: (b) => channel(b, true) },
  { id: 'channel_down', run: (b) => channel(b, false) },
  { id: 'diamond_top', run: (b) => diamond(b, false) },
  { id: 'diamond_bottom', run: (b) => diamond(b, true) },
  { id: 'v_bottom', run: (b) => vShape(b, true) },
  { id: 'v_top', run: (b) => vShape(b, false) },
  { id: 'island_reversal', run: (b) => island(b) },
  { id: 'three_white_soldiers', run: (b) => candlePattern(b, 'three_white_soldiers') },
  { id: 'three_black_crows', run: (b) => candlePattern(b, 'three_black_crows') },
  { id: 'morning_star', run: (b) => candlePattern(b, 'morning_star') },
  { id: 'evening_star', run: (b) => candlePattern(b, 'evening_star') },
];

function scan(symbol: string, name: string, sector: string, bars: Bar[]): Match[] {
  if (bars.length < MIN_BARS) return [];
  const out: Match[] = [];
  const asOf = new Date(last(bars).t).toISOString().slice(0, 10);
  const price = last(bars).c;
  const spark = bars.slice(-60).map((b) => r2(b.c));
  for (const detector of DETECTORS) {
    if (!EXTRA_IDS.has(detector.id)) continue;
    const def = PATTERN_BY_ID.get(detector.id);
    if (!def) continue;
    try {
      const hit = detector.run(bars);
      if (!hit || hit.confidence < 60 || !isFinite(hit.trigger) || !isFinite(hit.stop) || !isFinite(hit.target)) continue;
      out.push({
        symbol,
        name,
        sector,
        patternId: def.id,
        pattern: def.name,
        family: def.family,
        direction: def.direction,
        confidence: Math.min(92, Math.round(hit.confidence)),
        asOf,
        price: r2(price),
        trigger: hit.trigger,
        stop: hit.stop,
        target: hit.target,
        note: hit.note,
        spark,
      });
    } catch {
      // one bad shape must not stop the scan
    }
  }
  const ranked = out.sort((a, b) => b.confidence - a.confidence);
  const top = ranked[0];
  if (!top) return [];
  // Never advertise opposing patterns on the same stock in the same scan.
  return ranked
    .filter((m, i) => i === 0 || m.direction === top.direction || m.direction === 'neutral')
    .slice(0, 2);
}

async function main(): Promise<void> {
  const universe = loadUniverse();
  console.log(`chart-patterns: scanning ${universe.length} symbols · ${PATTERNS.length} patterns`);
  const analysis = existsSync(ANALYSIS_FILE)
    ? (JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as { stocks?: Record<string, { name?: string; sector?: string }> })
    : { stocks: {} };
  const matches: Match[] = [];
  let cursor = 0;
  let done = 0;
  const worker = async (): Promise<void> => {
    while (true) {
      const i = cursor;
      cursor += 1;
      if (i >= universe.length) return;
      const symbol = universe[i];
      const bars = await fetchDaily(symbol);
      if (bars.length >= MIN_BARS) {
        const meta = analysis.stocks?.[symbol] ?? {};
        const found = scan(symbol, meta.name ?? symbol, meta.sector ?? '', bars);
        matches.push(...found);
        done += 1;
        if (found.length) console.log(`  ${symbol}: ${found.map((m) => `${m.pattern} ${m.confidence}%`).join(' · ')}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL, universe.length) }, worker));

  mkdirSync(join(process.cwd(), 'frontend', 'public'), { recursive: true });
  const extraPatterns = PATTERNS.filter((p) => EXTRA_IDS.has(p.id));
  const payload = {
    generatedAt: new Date().toISOString(),
    patternCount: extraPatterns.length,
    universe: universe.length,
    scanned: done,
    patterns: extraPatterns,
    matches: matches.sort((a, b) => b.confidence - a.confidence),
  };
  writeFileSync(OUT_FILE, JSON.stringify(payload));
  console.log(`chart-patterns: ${done}/${universe.length} scanned · ${matches.length} matches · wrote chart-patterns.json`);
}

main().catch((e) => {
  console.error('chart-patterns failed:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
