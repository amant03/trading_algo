import assert from 'node:assert/strict';
import { decodeEntities, fmtMarketCap } from '../format.ts';
import { defaultSortDir, sortInsightRows } from './insightTable.ts';
import type { OverallRankRow } from './overallRanking.ts';

const row = (
  symbol: string,
  name: string,
  extra: Partial<OverallRankRow> = {},
): OverallRankRow => ({
  symbol,
  name,
  sector: 'Industrials',
  price: 100,
  changePct: 0,
  marketCap: 1e10,
  overall: 50,
  label: 'Hold',
  technical: 50,
  fundamental: 50,
  credit: null,
  news: null,
  guidance: null,
  sectorScore: null,
  ...extra,
});

const rows = [
  row('ZETA', 'Zeta Ltd', { marketCap: 3e12, price: 900, overall: 70, fundamental: 80, technical: 40, changePct: 2 }),
  row('ALPHA', 'Alpha Ltd', { marketCap: 1e12, price: 300, overall: 60, fundamental: 50, technical: 90, changePct: -1 }),
  row('MID', 'Mid Ltd', { marketCap: null, price: null, overall: 55, fundamental: null, technical: 60, changePct: null }),
];

assert.equal(defaultSortDir('name'), 'asc');
assert.equal(defaultSortDir('marketCap'), 'desc');
assert.equal(defaultSortDir('price'), 'desc');
assert.equal(defaultSortDir('rating'), 'desc');

assert.deepEqual(
  sortInsightRows(rows, 'marketCap', 'desc', 'overall').map((r) => r.symbol),
  ['ZETA', 'ALPHA', 'MID'],
  'market cap sorts high to low with missing values last',
);
assert.deepEqual(
  sortInsightRows(rows, 'marketCap', 'asc', 'overall').map((r) => r.symbol),
  ['ALPHA', 'ZETA', 'MID'],
  'market cap asc reverses values but keeps missing values last',
);
assert.deepEqual(
  sortInsightRows(rows, 'name', 'asc', 'overall').map((r) => r.symbol),
  ['ALPHA', 'MID', 'ZETA'],
  'name sorts A to Z',
);
assert.deepEqual(
  sortInsightRows(rows, 'price', 'desc', 'overall').map((r) => r.symbol),
  ['ZETA', 'ALPHA', 'MID'],
  'price sorts high to low',
);
assert.deepEqual(
  sortInsightRows(rows, 'fundamental', 'desc', 'fundamental').map((r) => r.symbol),
  ['ZETA', 'ALPHA', 'MID'],
  'fundamental column sorts by its own score',
);
assert.deepEqual(
  sortInsightRows(rows, 'technical', 'desc', 'overall').map((r) => r.symbol),
  ['ALPHA', 'MID', 'ZETA'],
  'technical column sorts by its own score',
);
assert.deepEqual(
  sortInsightRows(rows, 'changePct', 'desc', 'overall').map((r) => r.symbol),
  ['ZETA', 'ALPHA', 'MID'],
  'day change sorts with missing last',
);
assert.deepEqual(
  sortInsightRows(rows, 'rating', 'desc', 'fundamental').map((r) => r.symbol),
  ['ZETA', 'ALPHA', 'MID'],
  'rating follows the active horizon score',
);
assert.deepEqual(
  sortInsightRows(rows, 'symbol', 'asc', 'overall').map((r) => r.symbol),
  ['ALPHA', 'MID', 'ZETA'],
  'symbol sorts A to Z',
);
assert.deepEqual(
  sortInsightRows(rows, 'sector', 'asc', 'overall').map((r) => r.symbol),
  ['ZETA', 'ALPHA', 'MID'],
  'sector sorting is stable through the overall score tie-breaker',
);

assert.equal(decodeEntities('Commercial Services &amp; Supplies'), 'Commercial Services & Supplies');
assert.equal(decodeEntities('M&amp;M &#39;Ltd&#39;'), "M&M 'Ltd'");
assert.equal(fmtMarketCap(18155250000000), '₹18.2L cr');
assert.equal(fmtMarketCap(450399900000), '₹45,040 cr');
assert.equal(fmtMarketCap(null), '—');

console.log('insight-table: ok');
