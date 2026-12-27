// Regression: the Kite CLI bot needs every terminal confirmation together
// (trend, MACD, RSI, VWAP, volume, candle colour) and its short mirror.
import { signalForDir, type Bar } from './paper-agents.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const series = (closes: number[], lastOpen: number, lastVol = 1500): Bar[] =>
  closes.map((c, i) => ({
    ts: 1_700_000_000_000 + i * 300_000,
    o: i === closes.length - 1 ? lastOpen : c,
    h: c + 0.1,
    l: c - 0.1,
    c,
    v: i === closes.length - 1 ? lastVol : 1000,
  }));

const up: number[] = [];
for (let i = 0; i < 45; i += 1) {
  const base = 100 + i * 0.12;
  const wobble = [0, 0.6, 1.0, 0.3, -0.5, -0.2, 0.4][i % 7];
  up.push(Number((base + wobble).toFixed(2)));
}
const down = up.map((v) => Number((200 - v).toFixed(2)));

const longBars = series(up, up[up.length - 1] - 0.2);
const long = signalForDir('kite_cli', longBars, {}, 1);
assert(long?.dir === 'BUY' && long.why.includes('Kite CLI checklist'), `expected Kite CLI buy, got ${JSON.stringify(long)}`);
assert(signalForDir('kite_cli', longBars, {}, -1) == null, 'no short signal on the bullish checklist');

const shortBars = series(down, down[down.length - 1] + 0.2);
const short = signalForDir('kite_cli', shortBars, {}, -1);
assert(short?.dir === 'SELL' && short.why.includes('Kite CLI short checklist'), `expected Kite CLI short, got ${JSON.stringify(short)}`);
assert(signalForDir('kite_cli', shortBars, {}, 1) == null, 'no buy signal on the bearish checklist');

// Volume and a green/red candle are part of the confirmation.
const thinVolume = series(up, up[up.length - 1] - 0.2, 100);
assert(signalForDir('kite_cli', thinVolume, {}, 1) == null, 'thin volume must not trigger a buy');
const redCandle = series(up, up[up.length - 1] + 0.5);
assert(signalForDir('kite_cli', redCandle, {}, 1) == null, 'a red signal candle must not trigger a buy');

// Flat tape has no edge.
const flat = Array.from({ length: 45 }, () => 100);
assert(signalForDir('kite_cli', series(flat, 100), {}, 1) == null, 'flat tape should stay idle');
assert(signalForDir('kite_cli', series(flat, 100), {}, -1) == null, 'flat tape should stay idle short');

console.log('paper-agents Kite CLI signals: ok');
