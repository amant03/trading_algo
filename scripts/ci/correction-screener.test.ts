import assert from 'node:assert/strict';
import {
  buildHistoryStats,
  computeCorrectionSignal,
  evaluatePrediction,
  type Bar,
  type BreakoutPrediction,
  type PredictionSnapshot,
} from './correction-screener.ts';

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

// ---- Verification evaluator ------------------------------------------------
function istDay(epochSec: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(epochSec * 1000));
}

function forwardBars(base: Bar[], closes: number[], volumes: number[] = []): Bar[] {
  const out = [...base];
  const last = base[base.length - 1];
  let t = last.t + 86_400;
  for (let i = 0; i < closes.length; i += 1) {
    const c = closes[i];
    out.push({ t, o: c, h: c * 1.01, l: c * 0.99, c, v: volumes[i] ?? 1000 });
    t += 86_400;
  }
  return out;
}

function snapshotFrom(bars: Bar[], overrides: Partial<PredictionSnapshot> = {}): PredictionSnapshot {
  const sig = computeCorrectionSignal(bars);
  assert(sig, 'base bars should yield a signal');
  const last = bars[bars.length - 1];
  const predictedDate = istDay(last.t);
  return {
    ...sig,
    symbol: 'TEST',
    name: 'Test Ltd',
    sector: 'Test',
    exchange: 'NSE',
    marketCap: null,
    cap: 'small',
    overallScore: null,
    shortTermScore: null,
    longTermScore: null,
    overallLabel: null,
    technicalScore: null,
    technicalRating: null,
    analystRating: null,
    analystScore: null,
    id: `TEST-${predictedDate}`,
    predictedDate,
    predictedAt: `${predictedDate}T10:00:00.000Z`,
    source: 'backfill',
    firstSeenDate: predictedDate,
    lastSeenDate: predictedDate,
    seenCount: 1,
    ...overrides,
  };
}

const base = makeBaseBars();
const snap = snapshotFrom(base);
const level = snap.breakoutLevel;
const now = '2026-01-15T00:00:00.000Z';

// Pending before the horizon is reached.
const pending = evaluatePrediction(snap, forwardBars(base, [snap.price * 0.99, snap.price * 1.01]), {
  horizonSessions: 20,
  now,
});
assert.equal(pending.status, 'pending');
assert.equal(pending.sessionsTracked, 2);
assert(pending.why.length > 0);

// Volume-confirmed close above the breakout level -> breakout.
const breakoutBars = forwardBars(
  base,
  [snap.price * 0.99, level * 1.03, level * 1.04],
  [900, 6000, 1500],
);
const breakout = evaluatePrediction(snap, breakoutBars, { horizonSessions: 20, now });
assert.equal(breakout.status, 'breakout');
assert.equal(breakout.daysToBreakout, 2);
assert.equal(breakout.breakoutDate, istDay(breakoutBars[base.length + 1].t));
assert((breakout.breakoutVolumeRatio ?? 0) >= 1.15);
assert(breakout.why.some((line) => line.includes('volume')));

// Low-volume close above the level is not a confirmed breakout.
const lowVolCloses = [level * 1.03, ...Array.from({ length: 19 }, () => snap.price * 0.99)];
const lowVolBars = forwardBars(base, lowVolCloses, [100, ...Array.from({ length: 19 }, () => 900)]);
const noVol = evaluatePrediction(snap, lowVolBars, { horizonSessions: 20, now });
assert.equal(noVol.status, 'no_breakout');
assert.equal(noVol.levelBrokenDate, istDay(lowVolBars[base.length].t));

// Staying below the level for the full horizon -> no breakout.
const flatCloses = Array.from({ length: 20 }, () => snap.price * 0.99);
const noBreakout = evaluatePrediction(snap, forwardBars(base, flatCloses), {
  horizonSessions: 20,
  now,
});
assert.equal(noBreakout.status, 'no_breakout');
assert.equal(noBreakout.sessionsTracked, 20);

// Closing below the base low -> failed setup.
const failBars = forwardBars(base, [snap.baseLow * 0.95]);
const failed = evaluatePrediction(snap, failBars, { horizonSessions: 20, now });
assert.equal(failed.status, 'failed');
assert(failed.why.some((line) => line.includes('base low')));

// Already-confirmed breakout stage is recorded immediately.
const already = snapshotFrom(base, { stage: 'breakout' });
const alreadyOutcome = evaluatePrediction(already, base, { horizonSessions: 20, now });
assert.equal(alreadyOutcome.status, 'breakout');
assert.equal(alreadyOutcome.daysToBreakout, 0);

// Stats: pre-breakout hit rate excludes pending records.
const pred = (outcomeStatus: BreakoutPrediction['outcome']['status'], stage: BreakoutPrediction['stage']): BreakoutPrediction => ({
  ...snap,
  stage,
  outcome: { ...pending, status: outcomeStatus, returnPct: outcomeStatus === 'breakout' ? 5 : -1 },
});
const stats = buildHistoryStats([
  pred('breakout', 'near_breakout'),
  pred('no_breakout', 'near_breakout'),
  pred('pending', 'basing'),
  pred('breakout', 'breakout'),
]);
assert.equal(stats.total, 4);
assert.equal(stats.hitRatePct, 50);
assert.equal(stats.preBreakout.hitRatePct, 50);
assert.equal(stats.pending, 1);

console.log('correction-screener: ok');
