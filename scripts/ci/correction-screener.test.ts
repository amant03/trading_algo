import assert from 'node:assert/strict';
import { computeCorrectionSignal, type Bar } from './correction-screener.ts';

function makeBaseBars(): Bar[] {
  const bars: Bar[] = [];
  const start = 1_700_000_000;
  let t = start;
  const push = (c: number, h: number, l: number, v = 1000) => {
    bars.push({ t, o: c, h, l, c, v });
    t += 86_400;
  };
  // 100 bars advance to a peak at 200.
  for (let i = 0; i < 100; i += 1) {
    const c = 100 + i;
    push(c, c + 1, c - 1);
  }
  // 100 bars corrective decline to ~120.
  for (let i = 0; i < 100; i += 1) {
    const c = 200 - i * 0.8;
    push(c, c + 1, c - 1);
  }
  // 80 bars base between ~123 and ~132, with the final bar pressing resistance.
  for (let i = 0; i < 80; i += 1) {
    const c = 127 + Math.sin(i / 5) * 4;
    const volume = i >= 75 ? 1600 : 900;
    push(c, c + 1.2, c - 1.2, volume);
  }
  // Last close near the 20-day high with stronger volume.
  const last = bars[bars.length - 1];
  last.c = 131.6;
  last.h = 132.2;
  last.l = 129.8;
  last.v = 2200;
  return bars;
}

const signal = computeCorrectionSignal(makeBaseBars());
assert(signal, 'a completed correction + base should produce a signal');
assert(signal.qualifies, `expected a qualifying setup, got confidence ${signal.confidence} stage ${signal.stage}`);
assert(signal.drawdownPct >= 8 && signal.drawdownPct <= 60);
assert(signal.correctionWeeks >= 6);
assert(signal.baseRangePct > 0);
assert(signal.confidence >= 55 && signal.confidence <= 100);
assert(['breakout', 'near_breakout', 'basing'].includes(signal.stage));
assert(signal.reasons.length >= 3);
assert(signal.scores.momentum >= 0 && signal.scores.momentum <= 100);

// A stock stuck at its high (no price correction) is excluded.
const highOnly = makeBaseBars().slice(180);
const atHigh = highOnly.map((b) => ({ ...b, o: b.o * 1.6, h: b.h * 1.6, l: b.l * 1.6, c: b.c * 1.6 }));
assert.equal(computeCorrectionSignal(atHigh), null);

// Too little history is excluded.
assert.equal(computeCorrectionSignal(makeBaseBars().slice(0, 60)), null);

console.log('correction-screener: ok');
