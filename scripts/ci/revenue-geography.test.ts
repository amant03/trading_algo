import assert from 'node:assert/strict';
import { indiaShareFromParts, parseRegionHistory, splitSocketFrames } from './revenue-geography.ts';

const history = [
  {
    date: 2024,
    segments: [
      { label: 'North America', value: 40_000 },
      { label: 'India', value: 60_000 },
    ],
  },
  {
    date: 2025,
    segments: [
      { label: 'India', value: 242_143_600 },
      { label: 'North America', value: 109_615_900 },
      { label: 'Europe', value: 65_128_400 },
      { label: 'Other', value: 0 },
    ],
  },
];

const parsed = parseRegionHistory(history);
assert.equal(parsed?.period, '2025', 'latest annual period wins');
assert.equal(parsed?.parts.length, 3, 'zero-value segments are dropped');
assert.deepEqual(
  parsed?.parts.map((part) => part.label),
  ['India', 'North America', 'Europe'],
  'parts are sorted by share, largest first',
);
assert.ok(Math.abs((parsed?.parts[0].pct ?? 0) - 58.08) < 0.02, 'India share normalised to 100%');
const total = parsed?.parts.reduce((sum, part) => sum + part.pct, 0) ?? 0;
assert.ok(Math.abs(total - 100) < 0.05, `shares total 100% (got ${total})`);

assert.deepEqual(indiaShareFromParts(parsed?.parts ?? []), {
  indiaPct: 58.08,
  outsidePct: 41.92,
});

const domestic = parseRegionHistory([
  {
    date: 2025,
    segments: [
      { label: 'Domestic', value: 100 },
      { label: 'Exports', value: 0 },
    ],
  },
]);
assert.deepEqual(indiaShareFromParts(domestic?.parts ?? []), { indiaPct: 100, outsidePct: 0 });
assert.deepEqual(
  indiaShareFromParts([
    { label: 'USA', pct: 60 },
    { label: 'Europe', pct: 40 },
  ]),
  { indiaPct: null, outsidePct: null },
  'no India line leaves the old India/outside fields null',
);

// Same label with different casing is one slice; an older row never beats a newer one.
const merged = parseRegionHistory([
  {
    date: 2025,
    segments: [
      { label: 'India', value: 50 },
      { label: 'INDIA', value: 50 },
    ],
  },
  { date: 2024, segments: [{ label: 'India', value: 100 }] },
]);
assert.equal(merged?.period, '2025');
assert.deepEqual(merged?.parts, [{ label: 'India', pct: 100 }]);

assert.equal(parseRegionHistory([]), null);
assert.equal(parseRegionHistory([{ date: 2025, segments: [] }]), null);
assert.equal(parseRegionHistory(null), null);

const frame = (payload: string) => `~m~${payload.length}~m~${payload}`;
const wire = frame('~h~1') + frame('{"m":"qsd"}');
assert.deepEqual(splitSocketFrames(wire), ['~h~1', '{"m":"qsd"}']);
assert.deepEqual(splitSocketFrames(''), []);

console.log('revenue-geography: ok');
