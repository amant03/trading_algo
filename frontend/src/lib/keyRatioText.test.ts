import assert from 'node:assert/strict';
import {
  canonicalRatioLabel,
  finologyRatioBasis,
  formatRatioCrore,
  formatRatioNumber,
  formatRatioPercent,
  normalizeBasisText,
  normalizeEssentialRow,
  ratioMetricKey,
} from './keyRatioText.ts';

assert.equal(ratioMetricKey('Div. Yield'), 'dividend yield');
assert.equal(ratioMetricKey('Dividend yield'), 'dividend yield');
assert.equal(ratioMetricKey('Book Value (TTM)'), 'book value');
assert.equal(ratioMetricKey('Debt/Equity'), 'debt to equity');
assert.equal(canonicalRatioLabel('CASH'), 'Cash');

assert.equal(normalizeBasisText('TTM book value'), 'TTM');
assert.equal(normalizeBasisText('FY26 EPS × BV'), 'FY26');
assert.equal(normalizeBasisText('FY26 yoy'), 'FY26 YoY');
assert.equal(normalizeBasisText('14D daily'), '14D daily');
assert.equal(finologyRatioBasis('CASA %'), 'Latest');

assert.equal(formatRatioNumber(11.13), '11.13');
assert.equal(formatRatioNumber(2.8), '2.80');
assert.equal(formatRatioNumber(-1234.5), '-1,234.50');
assert.equal(formatRatioPercent(0.55), '0.55%');
assert.equal(formatRatioPercent(41.4), '41.40%');
assert.equal(formatRatioPercent(536.75, { signed: true }), '+536.75%');
assert.equal(formatRatioPercent(-9.76, { signed: true }), '-9.76%');
assert.equal(formatRatioCrore(316564.02), '₹3,16,564.02 Cr');
assert.equal(formatRatioCrore(244.55, { currency: false }), '244.55 Cr');

assert.deepEqual(normalizeEssentialRow('Market Cap', '₹ 316564.02 Cr.'), {
  label: 'Market cap',
  value: '₹3,16,564.02 Cr',
  basis: 'Current',
});
assert.deepEqual(normalizeEssentialRow('Enterprise Value', '₹ 374692.02 Cr.'), {
  label: 'Enterprise value',
  value: '₹3,74,692.02 Cr',
  basis: 'Latest',
});
assert.deepEqual(normalizeEssentialRow('No. of Shares', '244.55 Cr.'), {
  label: 'No. of shares',
  value: '244.55 Cr',
  basis: 'Latest',
});
assert.deepEqual(normalizeEssentialRow('P/B', '2.8'), {
  label: 'P/B',
  value: '2.80',
  basis: 'TTM',
});
assert.deepEqual(normalizeEssentialRow('Div. Yield', '0.55 %'), {
  label: 'Dividend yield',
  value: '0.55%',
  basis: 'TTM',
});
assert.deepEqual(normalizeEssentialRow('Book Value (TTM)', '₹ 463.09'), {
  label: 'Book value',
  value: '₹463.09',
  basis: 'TTM',
});
assert.deepEqual(normalizeEssentialRow('CASH', '₹ 20714 Cr.'), {
  label: 'Cash',
  value: '₹20,714.00 Cr',
  basis: 'Latest FY',
});
assert.deepEqual(normalizeEssentialRow('DEBT', '₹ 0 Cr.'), {
  label: 'Debt',
  value: '₹0.00 Cr',
  basis: 'Latest FY',
});
assert.deepEqual(normalizeEssentialRow('Promoter Holding', '44.3 %'), {
  label: 'Promoter holding',
  value: '44.30%',
  basis: 'Latest quarter',
});
assert.deepEqual(normalizeEssentialRow('EPS (TTM)', '₹ 116.29'), {
  label: 'EPS',
  value: '₹116.29',
  basis: 'TTM',
});
assert.deepEqual(normalizeEssentialRow('EPS (TTM)', '₹ -2.46'), {
  label: 'EPS',
  value: '-₹2.46',
  basis: 'TTM',
});
assert.deepEqual(normalizeEssentialRow('Sales Growth', '9.86 %', 'FY26 YoY'), {
  label: 'Sales growth',
  value: '+9.86%',
  basis: 'FY26 YoY',
});
assert.deepEqual(normalizeEssentialRow('Sales Growth', '19.15', 'FY26 YoY'), {
  label: 'Sales growth',
  value: '+19.15%',
  basis: 'FY26 YoY',
});
assert.deepEqual(normalizeEssentialRow('Profit Growth', '-9.76 %', 'FY26 YoY'), {
  label: 'Profit growth',
  value: '-9.76%',
  basis: 'FY26 YoY',
});
assert.deepEqual(normalizeEssentialRow('CASA %', '34.07'), {
  label: 'CASA',
  value: '34.07%',
  basis: 'Latest',
});
assert.deepEqual(normalizeEssentialRow('Cost To Income %', '58.45'), {
  label: 'Cost to income',
  value: '58.45%',
  basis: 'Latest',
});
assert.deepEqual(normalizeEssentialRow('CAR %', '0'), {
  label: 'CAR',
  value: '0.00%',
  basis: 'Latest',
});

assert.equal(normalizeEssentialRow('Promoter Holding', '-'), null);
assert.equal(normalizeEssentialRow('EPS (TTM)', '₹'), null);
assert.equal(normalizeEssentialRow('EPS (TTM)', ''), null);
