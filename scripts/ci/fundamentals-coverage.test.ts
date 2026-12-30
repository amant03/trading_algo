import assert from 'node:assert/strict';
import { selectCoverageCandidates, type CoverageRow } from './coverage-batch.ts';

const universe: CoverageRow[] = [
  { symbol: '08ABB', name: 'Nippon India Mutual Fund', mktCap: null, exchange: 'BSE', series: 'B' },
  { symbol: 'AAKASH', name: 'Aakash Exploration', mktCap: null, exchange: 'NSE', series: 'EQ' },
  { symbol: 'BSE', name: 'BSE Limited', mktCap: null, exchange: 'NSE', series: 'EQ' },
  { symbol: 'CDSL', name: 'Central Depository Services', mktCap: null, exchange: 'NSE', series: 'EQ' },
  { symbol: 'TCS', name: 'Tata Consultancy Services', mktCap: 900, exchange: 'NSE', series: 'EQ' },
  { symbol: 'SMALL', name: 'Small Cap', mktCap: 50, exchange: 'NSE', series: 'EQ' },
  { symbol: 'BSEONLY', name: 'BSE Only', mktCap: 100, exchange: 'BSE', series: 'B' },
  { symbol: 'ALREADY', name: 'Already Covered', mktCap: 500, exchange: 'NSE', series: 'EQ' },
  { symbol: 'DBSEED', name: 'DB Seed', mktCap: 600, exchange: 'NSE', series: 'EQ' },
];

const covered = new Set(['ALREADY']);
const dbRows = new Set(['DBSEED']);

// BSE / CDSL have null market cap because the BSE listing feed omits them.
// They are NSE main-board rows and must enter the next coverage batch rather
// than sitting behind every market-cap-ranked row and BSE-only shell forever.
const nextBatch = selectCoverageCandidates(universe, covered, dbRows, 2);
assert.deepEqual(
  nextBatch.map((row) => row.symbol),
  ['AAKASH', 'BSE'],
  'null-cap NSE main-board rows lead the batch in symbol order',
);

const fullBatch = selectCoverageCandidates(universe, covered, dbRows, 40);
const order = fullBatch.map((row) => row.symbol);
assert.ok(order.includes('BSE'), 'BSE enters the nightly coverage batch');
assert.ok(order.includes('CDSL'), 'CDSL enters the nightly coverage batch');
assert.ok(order.indexOf('BSE') < order.indexOf('TCS'), 'null-cap NSE EQ ranks ahead of capped rows');
assert.ok(order.indexOf('TCS') < order.indexOf('SMALL'), 'capped rows still rank by market cap desc');
assert.ok(order.indexOf('BSEONLY') < order.indexOf('SMALL'), 'capped rows rank by market cap regardless of exchange');
assert.ok(order.indexOf('SMALL') < order.indexOf('08ABB'), 'capped rows rank ahead of null-cap BSE-only rows');
assert.ok(!order.includes('ALREADY') && !order.includes('DBSEED'), 'covered and DB seed rows are excluded');

console.log('fundamentals-coverage: ok');
