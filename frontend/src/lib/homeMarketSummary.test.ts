import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanQuotes,
  formatMarketInsightsSummary,
  formatQuoteSessionStamp,
  resolveBreadth,
  selectHomeMovers,
  selectMovers,
  summarizeBreadth,
} from './homeMarketSummary.ts';

interface Row {
  symbol: string;
  price: number;
  changePct: number;
}

const row = (symbol: string, price: number, changePct: number): Row => ({ symbol, price, changePct });

test('cleanQuotes drops invalid quotes and deduplicates symbols', () => {
  const cleaned = cleanQuotes<Row>([
    row('RELIANCE', 1230.5, -0.02),
    null,
    undefined,
    row('BADPRICE', 0, 4),
    row('NANPRICE', Number.NaN, 2),
    row('BADPCT', 100, Number.POSITIVE_INFINITY),
    row('', 100, 1),
    { symbol: '   ', price: 100, changePct: 1 },
    row('RELIANCE', 9999, 99), // duplicate symbol ignored after first valid row
    row('TCS', 2506, -0.51),
  ]);

  assert.deepEqual(cleaned, [
    row('RELIANCE', 1230.5, -0.02),
    row('TCS', 2506, -0.51),
  ]);
});

test('summarizeBreadth counts advances, declines and unchanged with exact reconciliation', () => {
  const breadth = summarizeBreadth([
    row('A', 10, 1.2),
    row('B', 10, 0.01),
    row('C', 10, -0.4),
    row('D', 10, 0),
    null,
    row('BAD', 0, 5),
  ]);
  assert.deepEqual(breadth, { advancing: 2, declining: 1, unchanged: 1, total: 4 });
  assert.equal(breadth.advancing + breadth.declining + breadth.unchanged, breadth.total);
  assert.deepEqual(summarizeBreadth([]), { advancing: 0, declining: 0, unchanged: 0, total: 0 });
});

test('resolveBreadth prefers loaded snapshots and safely falls back to overview market', () => {
  const fromSnaps = resolveBreadth(
    { A: row('A', 10, 1), B: row('B', 10, -1) },
    { advancers: 90, decliners: 5, unchanged: 5, total: 100 },
  );
  assert.deepEqual(fromSnaps, { advancing: 1, declining: 1, unchanged: 0, total: 2 });

  // CI snapshot.json market objects omit `total` — must never yield NaN.
  const fromOverview = resolveBreadth(
    {},
    { advancers: 24, decliners: 27, unchanged: 0 },
  );
  assert.deepEqual(fromOverview, { advancing: 24, declining: 27, unchanged: 0, total: 51 });

  const messy = resolveBreadth({}, { advancers: -4, decliners: Number.NaN, unchanged: undefined });
  assert.deepEqual(messy, { advancing: 0, declining: 0, unchanged: 0, total: 0 });
});

test('selectMovers never lists falling stocks as gainers or rising stocks as losers', () => {
  const allFalling = [row('D', 10, -1.2), row('C', 10, -0.4), row('B', 10, -3.5), row('A', 10, 0)];
  const downOnly = selectMovers(allFalling, 5);
  assert.deepEqual(downOnly.gainers, []);
  assert.deepEqual(downOnly.losers.map((r) => r.symbol), ['B', 'D', 'C']);
  assert.deepEqual(downOnly.breadth, { advancing: 0, declining: 3, unchanged: 1, total: 4 });

  const upOnly = selectMovers([row('B', 10, 2), row('C', 10, 2), row('A', 10, 5), row('D', 10, -1)], 2);
  assert.deepEqual(upOnly.gainers.map((r) => r.symbol), ['A', 'B']); // tie broken by symbol
  assert.deepEqual(upOnly.losers.map((r) => r.symbol), ['D']);
});

test('selectHomeMovers uses snapshots first and falls back to overview lists honestly', () => {
  const empty = selectHomeMovers({}, null, 5);
  assert.deepEqual(empty.gainers, []);
  assert.deepEqual(empty.losers, []);
  assert.deepEqual(empty.breadth, { advancing: 0, declining: 0, unchanged: 0, total: 0 });

  const fromOverview = selectHomeMovers(
    {},
    {
      market: { advancers: 30, decliners: 20, unchanged: 2 },
      gainers: [row('INFY', 1500, 3.2), row('TCS', 2400, -0.4)], // overview pools may be dirty
      losers: [row('ITC', 410, -2.1), row('SBIN', 800, 0.5)],
    },
    5,
  );
  // Entries are classified by their actual sign, so a +0.5% row that arrived in
  // an `overview.losers` pool is never shown as a loser.
  assert.deepEqual(fromOverview.gainers.map((r) => r.symbol), ['INFY', 'SBIN']);
  assert.deepEqual(fromOverview.losers.map((r) => r.symbol), ['ITC', 'TCS']);
  assert.deepEqual(fromOverview.breadth, { advancing: 30, declining: 20, unchanged: 2, total: 52 });

  const fromSnaps = selectHomeMovers(
    { REL: row('RELIANCE', 1230.7, 1.4), INF: row('INFY', 1500, 2.1) },
    { gainers: [row('FAKE', 1, 99)], losers: [], market: { advancers: 99, decliners: 0, unchanged: 0 } },
    5,
  );
  assert.deepEqual(fromSnaps.gainers.map((r) => r.symbol), ['INFY', 'RELIANCE']);
  assert.deepEqual(fromSnaps.losers, []);
  assert.deepEqual(fromSnaps.breadth, { advancing: 2, declining: 0, unchanged: 0, total: 2 });
});

test('formatMarketInsightsSummary writes factual sentences with no NaN or mood slogans', () => {
  const full = formatMarketInsightsSummary({
    niftyPrice: 25275.5,
    niftyChangePct: 0.784729,
    breadth: { advancing: 62, declining: 58, unchanged: 5, total: 125 },
  });
  assert.equal(
    full,
    'Nifty 50 is at 25,275.50 (+0.78%), with 62 of 125 tracked stocks advancing, 58 declining and 5 unchanged.',
  );
  assert.ok(!/leaning|mood|strong uptrend|NaN/i.test(full));

  const neg = formatMarketInsightsSummary({
    niftyPrice: 24800,
    niftyChangePct: -0.456,
    breadth: { advancing: 31, declining: 90, unchanged: 4, total: 125 },
  });
  assert.ok(neg.includes('(-0.46%)'), neg);
  assert.ok(neg.includes('31 of 125 tracked stocks advancing, 90 declining and 4 unchanged'), neg);

  const breadthOnly = formatMarketInsightsSummary({
    niftyPrice: null,
    niftyChangePct: null,
    breadth: { advancing: 20, declining: 30, unchanged: 10, total: 60 },
  });
  assert.equal(breadthOnly, 'Of 60 tracked stocks, 20 are advancing, 30 declining and 10 unchanged.');

  const indexOnly = formatMarketInsightsSummary({
    niftyPrice: 25275.5,
    niftyChangePct: 0.78,
    breadth: { advancing: 0, declining: 0, unchanged: 0, total: 0 },
  });
  assert.ok(indexOnly.includes('25,275.50 (+0.78%)'), indexOnly);
  assert.ok(!indexOnly.includes('0 of 0'), indexOnly);

  const empty = formatMarketInsightsSummary({
    niftyPrice: Number.NaN,
    niftyChangePct: Number.NaN,
    breadth: { advancing: Number.NaN, declining: -5, unchanged: 0, total: Number.NaN },
  });
  assert.equal(empty, 'Waiting for index and breadth quotes.');
  assert.ok(!/NaN|Infinity/.test(empty));
});

test('formatQuoteSessionStamp formats IST session timestamps and rejects bad values', () => {
  assert.equal(formatQuoteSessionStamp(Date.UTC(2026, 11, 31, 10, 0)), '31 Dec 2026, 15:30');
  assert.equal(formatQuoteSessionStamp(Date.UTC(2027, 0, 1, 18, 30)), '02 Jan 2027, 00:00');
  assert.equal(formatQuoteSessionStamp(null), null);
  assert.equal(formatQuoteSessionStamp(undefined), null);
  assert.equal(formatQuoteSessionStamp(0), null);
  assert.equal(formatQuoteSessionStamp(Number.NaN), null);
});
