import assert from 'node:assert/strict';
import { applyScreenerRatios } from './screener-reconcile.ts';

const analysis = {
  stocks: {
    TCS: {
      symbol: 'TCS',
      price: 2546,
      metrics: { pe: 17.85, roe: 45.6, roce: 35.3, pb: 8.49 } as Record<string, number | null>,
      screener: undefined as { asOf: string; source: string } | undefined,
    },
  },
};

const shareholding = {
  data: {
    TCS: {
      asOf: 'Sep 2026',
      ratios: {
        pe: 16.9,
        bookValue: 329,
        dividendYield: 2.51,
        roce: 63,
        roe: 51.8,
        high: 3350,
        low: 1976.8,
      },
    },
  },
};

const result = applyScreenerRatios(analysis, shareholding, 'https://www.screener.in/company/TCS/consolidated/');
assert.equal(result.updated, 1);
assert.equal(analysis.stocks.TCS.metrics?.pe, 16.9);
assert.equal(analysis.stocks.TCS.metrics?.roe, 51.8);
assert.equal(analysis.stocks.TCS.metrics?.roce, 63);
assert.equal(analysis.stocks.TCS.metrics?.bookValue, 329);
assert.equal(analysis.stocks.TCS.metrics?.pb, Math.round((2546 / 329) * 100) / 100);
assert.equal(analysis.stocks.TCS.screener?.asOf, 'Sep 2026');

console.log('screener-reconcile: ok');
