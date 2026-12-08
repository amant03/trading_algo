import assert from 'node:assert/strict';
import {
  fmtCr,
  fmtPp,
  topSectors,
  topStocks,
  type InstitutionalActivity,
  type InstitutionalSector,
  type InstitutionalStock,
} from './institutionalActivity.ts';

const stock = (symbol: string, fiiValueCr: number, diiValueCr: number): InstitutionalStock => ({
  symbol,
  name: symbol,
  sector: 'it',
  sectorName: 'IT',
  marketCapCr: 10_000,
  fiiPct: 10,
  diiPct: 10,
  fiiDeltaPp: fiiValueCr / 100,
  diiDeltaPp: diiValueCr / 100,
  fiiValueCr,
  diiValueCr,
  from: 'Jun 2026',
  to: 'Sep 2026',
});

const sector = (slug: string, fiiValueCr: number, diiValueCr: number): InstitutionalSector => ({
  slug,
  name: slug,
  stocks: 1,
  fiiDeltaPp: fiiValueCr / 200,
  diiDeltaPp: diiValueCr / 200,
  fiiValueCr,
  diiValueCr,
  marketCapCr: 20_000,
});

const activity: InstitutionalActivity = {
  generatedAt: '2026-12-06T00:00:00.000Z',
  asOf: 'Sep 2026',
  from: 'Jun 2026',
  basis: 'test',
  coverage: 4,
  stocks: [stock('A', 500, -20), stock('B', -300, 120), stock('C', 100, 40), stock('D', 0, -60)],
  sectors: [sector('it', 500, -20), sector('banks', -300, 120), sector('pharma', 100, 40)],
};

assert.deepEqual(
  topStocks(activity, 'fii', 'buy', 2).map((s) => s.symbol),
  ['A', 'C'],
);
assert.deepEqual(
  topStocks(activity, 'fii', 'sell', 2).map((s) => s.symbol),
  ['B'],
);
assert.deepEqual(
  topStocks(activity, 'dii', 'buy', 3).map((s) => s.symbol),
  ['B', 'C'],
);
assert.deepEqual(
  topStocks(activity, 'dii', 'sell', 2).map((s) => s.symbol),
  ['D', 'A'],
);
assert.deepEqual(
  topSectors(activity, 'fii', 'buy', 2).map((s) => s.slug),
  ['it', 'pharma'],
);
assert.deepEqual(
  topSectors(activity, 'dii', 'sell', 1).map((s) => s.slug),
  ['it'],
);

assert.equal(fmtCr(1234.5), '+₹1,235 cr');
assert.equal(fmtCr(-98.4), '−₹98 cr');
assert.equal(fmtCr(null), '—');
assert.equal(fmtPp(1.236), '+1.24 pp');
assert.equal(fmtPp(-0.5), '−0.50 pp');

console.log('institutional-activity-ui: ok');
