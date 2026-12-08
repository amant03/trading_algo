import assert from 'node:assert/strict';
import type { HistoryRow } from '../types';
import { applyLiveQuote } from './liveSeries';

function bar(t: number, c: number, extras: Partial<HistoryRow> = {}): HistoryRow {
  return { t, o: c, h: c, l: c, c, v: 100, ...extras };
}

const minute = (iso: string) => Math.floor(Date.parse(iso) / 1000);

const rows = [
  bar(minute('2026-12-08T03:45:00Z'), 100),
  bar(minute('2026-12-08T03:46:00Z'), 101, { h: 102, l: 99 }),
];

assert.equal(applyLiveQuote(rows, 101, Date.parse('2026-12-08T03:46:20Z'), '1d'), rows, 'unchanged print keeps the same series');

const lifted = applyLiveQuote(rows, 104, Date.parse('2026-12-08T03:46:40Z'), '1d');
assert.equal(lifted.length, 2);
assert.equal(lifted[1].c, 104);
assert.equal(lifted[1].h, 104);
assert.equal(lifted[1].l, 99);
assert.equal(lifted[0], rows[0], 'earlier bars stay put');

const appended = applyLiveQuote(rows, 98, Date.parse('2026-12-08T03:47:10Z'), '1d');
assert.equal(appended.length, 3);
assert.equal(appended[2].t, rows[1].t + 60);
assert.equal(appended[2].o, 101);
assert.equal(appended[2].c, 98);
assert.equal(appended[2].l, 98);

assert.equal(
  applyLiveQuote(rows, 90, Date.parse('2026-12-08T03:40:00Z'), '1d'),
  rows,
  'a quote older than the last bar does not rewrite history',
);

assert.equal(
  applyLiveQuote(rows, 101, Date.parse('2026-12-08T03:48:00Z'), '1d'),
  rows,
  'an unchanged print does not append a flat bar',
);

const yahoo = [bar(1_700_000_000, 1323, { c: 1327.0999755859375, o: 1327.0999755859375, h: 1327.0999755859375, l: 1327.0999755859375, v: 0 })];
assert.equal(
  applyLiveQuote(yahoo, 1327.1, (1_700_000_000 + 600) * 1000, '1d'),
  yahoo,
  'a sub-paisa difference is the same print',
);

const fiveMin = [
  bar(minute('2026-12-08T03:45:00Z'), 200),
  bar(minute('2026-12-08T03:50:00Z'), 202),
];
const stillFive = applyLiveQuote(fiveMin, 203, Date.parse('2026-12-08T03:52:00Z'), '1d');
assert.equal(stillFive.length, 2);
assert.equal(stillFive[1].c, 203);

const daily = [
  bar(minute('2026-12-05T03:45:00Z'), 500),
  bar(minute('2026-12-08T03:45:00Z'), 510),
];
const sameSession = applyLiveQuote(daily, 514, Date.parse('2026-12-08T10:00:00Z'), '1y');
assert.equal(sameSession.length, 2);
assert.equal(sameSession[1].c, 514);
assert.equal(sameSession[1].h, 514);

const nextSession = applyLiveQuote(daily, 520, Date.parse('2026-12-09T04:00:00Z'), '1y');
assert.equal(nextSession.length, 3);
assert.equal(nextSession[2].c, 520);

const noStamp = applyLiveQuote(rows, 107, null, '1y');
assert.equal(noStamp.length, 2);
assert.equal(noStamp[1].c, 107);
