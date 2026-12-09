import assert from 'node:assert/strict';
import {
  buildInstitutionalActivity,
  latestMove,
  type SectorAnalysisArtifact,
  type ShareholdingRow,
} from './institutional-activity.ts';

const rows: Record<string, ShareholdingRow> = {
  AAA: {
    symbol: 'AAA',
    asOf: 'Sep 2026',
    fii: 12,
    dii: 19,
    fiiSeries: [
      { date: '2026-06-30', label: 'Jun 2026', value: 10 },
      { date: '2026-09-30', label: 'Sep 2026', value: 12 },
    ],
    diiSeries: [
      { date: '2026-06-30', label: 'Jun 2026', value: 20 },
      { date: '2026-09-30', label: 'Sep 2026', value: 19 },
    ],
    ratios: { marketCapCr: 10000 },
  },
  BBB: {
    symbol: 'BBB',
    asOf: 'Sep 2026',
    fii: 4,
    dii: 12,
    fiiSeries: [
      { date: '2026-06-30', label: 'Jun 2026', value: 5 },
      { date: '2026-09-30', label: 'Sep 2026', value: 4 },
    ],
    diiSeries: [
      { date: '2026-06-30', label: 'Jun 2026', value: 10 },
      { date: '2026-09-30', label: 'Sep 2026', value: 12 },
    ],
    ratios: { marketCapCr: 5000 },
  },
  CCC: {
    symbol: 'CCC',
    asOf: 'Sep 2026',
    fii: 7,
    dii: 3,
    // A single quarter is not enough to show a change.
    fiiSeries: [{ date: '2026-09-30', label: 'Sep 2026', value: 7 }],
    ratios: { marketCapCr: 1000 },
  },
};

const sector: SectorAnalysisArtifact = {
  sectors: [
    { slug: 'it', name: 'IT' },
    { slug: 'banks', name: 'Private Banks' },
  ],
  members: {
    it: [{ symbol: 'AAA', name: 'Alpha Ltd' }],
    banks: [{ symbol: 'BBB', name: 'Beta Bank' }],
  },
  symbolSectors: { AAA: 'it', BBB: 'banks' },
};

const activity = buildInstitutionalActivity(rows, sector, '2026-12-06T00:00:00.000Z', {
  AAA: 100,
  BBB: 50,
});

assert.equal(activity.coverage, 2);
assert.equal(activity.from, 'Jun 2026');
assert.equal(activity.asOf, 'Sep 2026');
assert.equal(activity.stocks.length, 2);

const aaa = activity.stocks.find((s) => s.symbol === 'AAA');
assert(aaa);
assert.equal(aaa.name, 'Alpha Ltd');
assert.equal(aaa.sectorName, 'IT');
assert.equal(aaa.fiiDeltaPp, 2);
assert.equal(aaa.diiDeltaPp, -1);
assert.equal(aaa.fiiValueCr, 200);
assert.equal(aaa.diiValueCr, -100);
assert.equal(aaa.price, 100);
assert.equal(aaa.fiiQty, 20_000_000);
assert.equal(aaa.diiQty, -10_000_000);

const bbb = activity.stocks.find((s) => s.symbol === 'BBB');
assert(bbb);
assert.equal(bbb.fiiValueCr, -50);
assert.equal(bbb.diiValueCr, 100);
assert.equal(bbb.fiiQty, -10_000_000);
assert.equal(bbb.diiQty, 20_000_000);

const it = activity.sectors.find((s) => s.slug === 'it');
assert(it);
assert.equal(it.stocks, 1);
assert.equal(it.fiiDeltaPp, 2);
assert.equal(it.diiDeltaPp, -1);
assert.equal(it.fiiValueCr, 200);
assert.equal(it.diiValueCr, -100);

// Each sector has one covered stock here; the weighted delta is that stock's.
const banks = activity.sectors.find((s) => s.slug === 'banks');
assert(banks);
assert.equal(banks.fiiDeltaPp, -1);
assert.equal(banks.diiDeltaPp, 2);

assert.equal(latestMove(undefined), null);
assert.deepEqual(latestMove(rows.AAA.fiiSeries), {
  from: 'Jun 2026',
  to: 'Sep 2026',
  delta: 2,
  latest: 12,
});

console.log('institutional-activity: ok');
