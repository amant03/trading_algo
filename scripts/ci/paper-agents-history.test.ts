import assert from 'node:assert/strict';
import { patternBandOk, retainHistory } from './paper-agents.ts';

const archived = retainHistory(
  [
    { date: '2026-12-08', totalPnl: 1 },
    { date: '2026-12-04', totalPnl: 2 },
    { date: '2026-12-09', totalPnl: 3 },
  ],
  [{ date: '2026-12-10', totalPnl: 4 }, { date: '2026-12-09', totalPnl: 9 }],
  10,
);

assert.deepEqual(archived.map((d) => d.date), ['2026-12-10', '2026-12-09', '2026-12-08', '2026-12-04']);
assert.equal(archived[1].totalPnl, 9);

const capped = retainHistory(
  [{ date: '2026-12-01' }, { date: '2026-12-02' }, { date: '2026-12-03' }],
  [{ date: '2026-12-04' }],
  2,
);
assert.deepEqual(capped.map((d) => d.date), ['2026-12-04', '2026-12-03']);

// Pattern trigger band: forming patterns sit BELOW trigger at detection.
assert.equal(patternBandOk(null, 99, 100), false, 'below trigger never enters');
assert.equal(patternBandOk(null, 100, 100), true, 'at trigger enters');
assert.equal(patternBandOk(null, 105, 100), true, 'within +6% enters');
assert.equal(patternBandOk(101, 108, 100), false, 'already above yesterday, +8%: chase, no entry');
assert.equal(patternBandOk(99, 108, 100), true, 'crossing bar up to +10% enters');
assert.equal(patternBandOk(99, 111, 100), false, 'crossing bar beyond +10% is a chase');
assert.equal(patternBandOk(null, 108, 100), false, 'no prev bar and +8% is a chase');
assert.equal(patternBandOk(null, 100, 0), false, 'bad trigger never enters');

console.log('paper-agents history ok');
