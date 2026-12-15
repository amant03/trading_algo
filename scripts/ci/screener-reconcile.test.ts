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

// Promoter/FII holdings come from the Screener shareholding row (the same
// artifact the shareholding panel renders). Yahoo insiders is a proxy and is
// 0/missing for names like Lupin — Screener must win or the peer table
// shows a fabricated 0% while the pattern panel shows the real figure.
const lupinAnalysis = {
  stocks: {
    LUPIN: {
      symbol: 'LUPIN',
      price: 2100,
      metrics: { pe: 15.8, promoterHolding: 0, fiiHolding: 0 } as Record<string, number | null>,
      screener: undefined as { asOf: string; source: string } | undefined,
    },
    HDFCBANK: {
      symbol: 'HDFCBANK',
      price: 900,
      metrics: { pe: 20, promoterHolding: 1, fiiHolding: 5 } as Record<string, number | null>,
      screener: undefined as { asOf: string; source: string } | undefined,
    },
  },
};
const lupinShareholding = {
  data: {
    LUPIN: { asOf: 'Sep 2026', promoter: 46.84, fii: 23.28, ratios: null },
    HDFCBANK: { asOf: 'Sep 2026', promoter: null, fii: 14.5, ratios: null },
  },
};
const lupinResult = applyScreenerRatios(lupinAnalysis, lupinShareholding);
assert.equal(lupinResult.updated, 2, 'holding-only rows still count as updated');
assert.equal(lupinAnalysis.stocks.LUPIN.metrics?.promoterHolding, 46.84, 'Lupin promoter comes from Screener, not Yahoo 0');
assert.equal(lupinAnalysis.stocks.LUPIN.metrics?.fiiHolding, 23.28);
assert.equal(lupinAnalysis.stocks.HDFCBANK.metrics?.promoterHolding, null, 'genuine zero promoter becomes null, never a fabricated 0%');
assert.equal(lupinAnalysis.stocks.HDFCBANK.metrics?.fiiHolding, 14.5);

console.log('screener-reconcile: ok');
