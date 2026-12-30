import assert from 'node:assert/strict';
import type { CorrectionRow } from './correctionBreakout.ts';
import {
  correctionDefaultDir,
  sortCorrectionRows,
} from './correctionBreakoutSort.ts';

const row = (symbol: string, patch: Partial<CorrectionRow> = {}): CorrectionRow => ({
  symbol,
  name: `${symbol} Ltd`,
  sector: 'Industrials',
  exchange: 'NSE',
  marketCap: 1000,
  cap: 'small',
  qualifies: true,
  confidence: 50,
  stage: 'basing',
  price: 100,
  peak: 120,
  peakDate: '2026-01-01',
  drawdownPct: 10,
  correctionWeeks: 4,
  baseWeeks: 2,
  baseRangePct: 10,
  breakoutLevel: 110,
  breakoutDistancePct: 5,
  offLowPct: 10,
  volumeRatio: 1,
  rsi14: 50,
  rsiChange5d: 0,
  macdHist: 0,
  aboveSma20: false,
  aboveSma50: false,
  aboveSma200: false,
  atrPct: 2,
  scores: { price: 0, time: 0, base: 0, momentum: 0, proximity: 0 },
  reasons: [],
  risks: [],
  overallScore: 50,
  shortTermScore: 50,
  longTermScore: 50,
  overallLabel: 'Hold',
  technicalScore: 50,
  technicalRating: 'Hold',
  analystRating: 'Hold',
  analystScore: 50,
  ...patch,
});

const rows = [
  row('CCC', { confidence: 70, marketCap: null, breakoutDistancePct: 4, stage: 'basing', risks: ['r1'] }),
  row('AAA', { confidence: 90, marketCap: 5000, breakoutDistancePct: -1, stage: 'breakout', risks: [] }),
  row('BBB', { confidence: 80, marketCap: 2000, breakoutDistancePct: 1, stage: 'near_breakout', risks: ['r1', 'r2'] }),
];

assert.equal(correctionDefaultDir('symbol'), 'asc');
assert.equal(correctionDefaultDir('toBreakout'), 'asc');
assert.equal(correctionDefaultDir('baseRange'), 'asc');
assert.equal(correctionDefaultDir('confidence'), 'desc');
assert.equal(correctionDefaultDir('risks'), 'desc');

assert.deepEqual(sortCorrectionRows(rows, 'symbol', 'asc').map((r) => r.symbol), ['AAA', 'BBB', 'CCC']);
assert.deepEqual(sortCorrectionRows(rows, 'symbol', 'desc').map((r) => r.symbol), ['CCC', 'BBB', 'AAA']);
assert.deepEqual(sortCorrectionRows(rows, 'confidence', 'desc').map((r) => r.symbol), ['AAA', 'BBB', 'CCC']);
assert.deepEqual(
  sortCorrectionRows(rows, 'toBreakout', 'asc').map((r) => r.symbol),
  ['AAA', 'BBB', 'CCC'],
  'closest / above breakout comes first ascending',
);
assert.deepEqual(
  sortCorrectionRows(rows, 'marketCap', 'desc').map((r) => r.symbol),
  ['AAA', 'BBB', 'CCC'],
  'missing market cap stays last',
);
assert.deepEqual(
  sortCorrectionRows(rows, 'marketCap', 'asc').map((r) => r.symbol),
  ['BBB', 'AAA', 'CCC'],
  'missing market cap stays last even when ascending',
);
assert.deepEqual(
  sortCorrectionRows(rows, 'stage', 'desc').map((r) => r.symbol),
  ['AAA', 'BBB', 'CCC'],
  'stage descending puts breakout before near breakout and basing',
);
assert.deepEqual(
  sortCorrectionRows(rows, 'risks', 'desc').map((r) => r.symbol),
  ['BBB', 'CCC', 'AAA'],
  'risks sorts by count of flagged risks',
);

console.log('correction-breakout-sort: ok');
