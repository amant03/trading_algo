// Regression: shorts are first-class setups. Each method needs a bearish
// mirror that fires only on its own cross/breakdown, with the same buffer
// discipline as the long side — and the pattern band mirrors the +6% rule.
import { patternBandOkShort, signalForDir, type Bar } from './paper-agents.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const bars = (closes: number[]): Bar[] =>
  closes.map((c, i) => ({ ts: 1_700_000_000_000 + i * 300_000, o: c, h: c, l: c, c, v: 1000 }));

const flat = (n: number, v = 100): number[] => Array.from({ length: n }, () => v);
const ramp = (from: number, to: number, n: number): number[] =>
  Array.from({ length: n }, (_, i) => from + ((to - from) * i) / Math.max(1, n - 1));

// --- MA death cross -----------------------------------------------------------
const maDown = bars([...flat(35, 100), 98.5]);
const maShort = signalForDir('ma_cross', maDown, { fast: 7, slow: 18 }, -1);
assert(maShort?.dir === 'SELL' && maShort.why.includes('Death cross'), `expected death cross, got ${JSON.stringify(maShort)}`);
assert(signalForDir('ma_cross', maDown, { fast: 7, slow: 18 }, 1) == null, 'no golden cross on a falling series');

// --- MACD cross below zero -----------------------------------------------------
const macdDown = bars([...ramp(90, 120, 45), 119]);
const macdShort = signalForDir('macd_cross', macdDown, {}, -1);
assert(macdShort?.dir === 'SELL', `expected MACD cross down, got ${JSON.stringify(macdShort)}`);

// --- Donchian breakdown ----------------------------------------------------------
const donchDown = bars([...flat(35, 100), 98]);
const donchShort = signalForDir('donchian_breakout', donchDown, { period: 20 }, -1);
assert(donchShort?.dir === 'SELL' && donchShort.why.includes('breakdown'), `expected Donchian breakdown, got ${JSON.stringify(donchShort)}`);
assert(signalForDir('donchian_breakout', donchDown, { period: 20 }, 1) == null, 'no upside breakout on a breakdown close');

// --- RSI exits overbought ---------------------------------------------------------
const rsiDown = bars([...ramp(100, 140, 30), 138, 134, 130]);
const rsiShort = signalForDir('rsi_reversal', rsiDown, {}, -1);
assert(rsiShort?.dir === 'SELL', `expected RSI rollover short, got ${JSON.stringify(rsiShort)}`);

// --- Long side still intact ---------------------------------------------------------
const maUp = bars([...flat(35, 100), 101.5]);
const maLong = signalForDir('ma_cross', maUp, { fast: 7, slow: 18 }, 1);
assert(maLong?.dir === 'BUY', `expected golden cross, got ${JSON.stringify(maLong)}`);
assert(signalForDir('ma_cross', maUp, { fast: 7, slow: 18 }, -1) == null, 'no death cross on a rising series');

// --- Pattern band (mirror of the +6% long band) ---------------------------------------
assert(patternBandOkShort(101, 99, 100) === true, 'crossing bar through trigger counts');
assert(patternBandOkShort(100, 97, 100) === true, 'within -6% band counts');
assert(patternBandOkShort(100, 90, 100) === false, 'below the band does not count');
assert(patternBandOkShort(99, 98, 100) === true, 'already below trigger within band counts');
assert(patternBandOkShort(105, 102, 100) === false, 'still above trigger does not count');

console.log('paper-agents short signals: ok');
