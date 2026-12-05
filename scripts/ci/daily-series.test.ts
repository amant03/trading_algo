// The dashboard Day column was a zigzag because each session stored two
// closes: the real NSE print at 03:45:00Z and a synthetic backfill print
// on another clock. This locks the symptom on the shipped analysis.json.
import { readFileSync } from 'fs';
import { sessionDailyCloses } from '../../frontend/src/lib/dailySeries.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

function maxJump(closes: number[]): number {
  let jump = 0;
  for (let i = 1; i < closes.length; i++) {
    jump = Math.max(jump, Math.abs(closes[i] / closes[i - 1] - 1));
  }
  return jump;
}

const analysis = JSON.parse(readFileSync(new URL('../../frontend/public/analysis.json', import.meta.url), 'utf8')) as {
  sparklines: Record<string, [number, number][]>;
};

const expectBand: Record<string, { lo: number; hi: number; jump: number; rawJump: number }> = {
  TCS: { lo: 2000, hi: 3200, jump: 0.08, rawJump: 0.4 },
  DIVISLAB: { lo: 7000, hi: 14000, jump: 0.15, rawJump: 0.4 },
  BPCL: { lo: 200, hi: 340, jump: 0.08, rawJump: 0.12 },
  ADANIPORTS: { lo: 1600, hi: 2200, jump: 0.1, rawJump: 0.12 },
  BRITANNIA: { lo: 4200, hi: 5200, jump: 0.08, rawJump: 0.1 },
};

for (const [symbol, band] of Object.entries(expectBand)) {
  const raw = analysis.sparklines[symbol];
  assert(raw?.length > 2, `${symbol} fixture missing`);
  const rawCloses = raw.map((p) => p[1]);
  // The raw zigzag (the upstream backfill bug) may or may not still be present
  // in the shipped analysis.json — when CI publishes clean sparklines there is
  // no red case to observe. The session collapse below must hold either way,
  // and the synthetic-only case at the bottom keeps the fix under test.
  const redCasePresent = maxJump(rawCloses) > band.rawJump;
  if (!redCasePresent) console.log(`note: ${symbol} fixture is clean upstream — no red case in this snapshot`);

  const closes = sessionDailyCloses(raw);
  assert(closes.length >= 10, `${symbol} daily series too short: ${closes.length}`);
  assert(closes.every((c) => c >= band.lo && c <= band.hi), `${symbol} daily closes left the real band: ${closes.join(',')}`);
  const jump = maxJump(closes);
  assert(jump < band.jump, `${symbol} daily chart still jumps ${(jump * 100).toFixed(1)}% between sessions`);
}

const syntheticOnly: [number, number][] = [
  [Date.parse('2026-10-20T13:38:48.138Z'), 100],
  [Date.parse('2026-10-21T13:38:48.138Z'), 110],
  [Date.parse('2026-10-21T18:00:00.500Z'), 90],
];
const kept = sessionDailyCloses(syntheticOnly);
assert(kept.length === 2 && kept[0] === 100 && kept[1] === 90, `simulator-only book collapsed wrong: ${kept.join(',')}`);

console.log('daily-series: real session closes, no zigzag');
