import assert from 'node:assert/strict';
import { retainHistory } from './paper-agents.ts';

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

console.log('paper-agents history ok');
