import assert from 'node:assert/strict';
import { ownershipChange, type OwnershipSnapshot } from './shareholding.ts';

const full: OwnershipSnapshot = {
  symbol: 'ABC',
  asOf: 'Sep 2026',
  quarters: [
    { date: '2026-06-30', label: 'Jun 2026' },
    { date: '2026-09-30', label: 'Sep 2026' },
  ],
  rows: [
    { key: 'promoter', label: 'Promoters', values: [50.1, 48.6] },
    { key: 'fii', label: 'FIIs', values: [10, 12.5] },
    { key: 'dii', label: 'DIIs', values: [20.25, 18.4] },
    { key: 'government', label: 'Government', values: [0.1, 0.1] },
    { key: 'public', label: 'Public', values: [19.55, 20.4] },
    { key: 'shareholders', label: 'No. of Shareholders', values: [100000, 105000] },
  ],
  pledge: { value: 0, asOf: 'Sep 2026', series: [] },
  fetchedAt: '2026-11-20T00:00:00Z',
};
const change = ownershipChange(full);
assert.ok(change);
assert.equal(change.from, 'Jun 2026');
assert.equal(change.to, 'Sep 2026');
assert.deepEqual(change.fii, { key: 'fii', label: 'FIIs', fromPct: 10, toPct: 12.5, deltaPp: 2.5 });
assert.deepEqual(change.dii, { key: 'dii', label: 'DIIs', fromPct: 20.25, toPct: 18.4, deltaPp: -1.85 });
assert.equal(change.moves.length, 5, 'shareholder count is not an ownership category');
assert.equal(change.moves.find((move) => move.key === 'promoter')?.deltaPp, -1.5);

const fallback: OwnershipSnapshot = {
  symbol: 'ABC',
  asOf: 'Sep 2026',
  quarters: [{ date: '2026-09-30', label: 'Sep 2026' }],
  rows: [
    { key: 'fii', label: 'FIIs', values: [12.5] },
    { key: 'dii', label: 'DIIs', values: [18.4] },
  ],
  pledge: { value: null, asOf: null, series: [] },
  fetchedAt: '2026-11-20T00:00:00Z',
  fiiSeries: [
    { date: '2026-06-30', label: 'Jun 2026', value: 10 },
    { date: '2026-09-30', label: 'Sep 2026', value: 12.5 },
  ],
  diiSeries: [
    { date: '2026-06-30', label: 'Jun 2026', value: 20.25 },
    { date: '2026-09-30', label: 'Sep 2026', value: 18.4 },
  ],
};
const fallbackChange = ownershipChange(fallback);
assert.ok(fallbackChange, 'artifact series powers the change when only one quarter is in rows');
assert.equal(fallbackChange.from, 'Jun 2026');
assert.equal(fallbackChange.to, 'Sep 2026');
assert.equal(fallbackChange.fii?.deltaPp, 2.5);
assert.equal(fallbackChange.dii?.deltaPp, -1.85);

const noHistory: OwnershipSnapshot = {
  ...fallback,
  rows: [{ key: 'fii', label: 'FIIs', values: [12.5] }],
  fiiSeries: undefined,
  diiSeries: undefined,
};
assert.equal(ownershipChange(noHistory), null, 'one quarter with no series has no change');

console.log('shareholding ownership change: ok');
