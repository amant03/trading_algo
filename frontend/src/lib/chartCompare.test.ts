import assert from 'node:assert/strict';
import { compareSeries, correlationLabel } from './chartCompare.ts';

function row(date: string, close: number) {
  return { t: Date.parse(`${date}T00:00:00Z`) / 1000, o: close, h: close, l: close, c: close, v: 1 };
}

const a = [row('2026-01-01', 100), row('2026-01-02', 110), row('2026-01-05', 99), row('2026-01-06', 118.8)];
const b = [row('2026-01-01', 50), row('2026-01-02', 55), row('2026-01-05', 49.5), row('2026-01-06', 59.4)];
const perfect = compareSeries(a, b);
assert.ok(perfect);
assert.equal(perfect.points.length, 4);
assert.equal(perfect.points[0].primary, 100);
assert.equal(perfect.points[2].primary, 99);
assert.equal(perfect.points[2].secondary, 99);
assert.ok((perfect.correlation ?? 0) > 0.999, 'identical percentage moves give perfect positive correlation');
assert.ok(Math.abs((perfect.primaryReturnPct ?? 0) - 18.8) < 1e-6);

const inverse = compareSeries(a, [
  row('2026-01-01', 50),
  row('2026-01-02', 45),
  row('2026-01-05', 49.5),
  row('2026-01-06', 39.6),
]);
assert.ok(inverse);
assert.ok((inverse.correlation ?? 0) < -0.9, 'inverse moves show negative correlation');
assert.equal(correlationLabel(0.7), 'strong positive correlation');
assert.equal(correlationLabel(-0.4), 'moderate negative correlation');
assert.equal(compareSeries([], []), null);
