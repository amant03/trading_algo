import assert from 'node:assert/strict';
import { formatChartDateLabel, chartDateShowsYear } from './chartDates.ts';

const dec24 = Date.UTC(2026, 11, 24, 10, 0, 0) / 1000; // 24 Dec 2026, 15:30 IST

assert.equal(formatChartDateLabel(dec24, '1d'), '15:30');
assert.equal(formatChartDateLabel(dec24, '1y'), '24 Dec');
assert.equal(formatChartDateLabel(dec24, '5y'), '24 Dec 2026');
assert.equal(formatChartDateLabel(dec24, '10y'), '24 Dec 2026');
assert.equal(formatChartDateLabel(dec24, 'max'), '24 Dec 2026');

assert.equal(chartDateShowsYear('1y'), false);
assert.equal(chartDateShowsYear('3y'), true);
assert.equal(chartDateShowsYear('5y'), true);
assert.equal(chartDateShowsYear('10y'), true);
assert.equal(chartDateShowsYear('max'), true);

console.log('chart dates: ok');
