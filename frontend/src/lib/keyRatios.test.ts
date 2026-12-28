import assert from 'node:assert/strict';
import { deriveKeyRatios, fiscalYearLabel } from './keyRatios.ts';
import type { StockAnalysis } from '../types.ts';

assert.equal(fiscalYearLabel('2026-03-31'), 'FY26');
assert.equal(fiscalYearLabel('2026-12-31'), 'FY27');
assert.equal(fiscalYearLabel('TTM'), 'TTM');
assert.equal(fiscalYearLabel(null), null);

const annual = {
  symbol: 'TEST',
  price: 1000,
  marketCap: 10000000000,
  metrics: {
    eps: 110,
    bookValue: 500,
    earningsGrowth: 12,
    revenueGrowth: 8,
    debtToEquity: 0.4,
  },
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        kind: 'consolidated',
        exists: true,
        snapshot: { bookValue: 500 },
        pl: {
          years: ['2024-03-31', '2025-03-31', '2026-03-31', 'TTM'],
          rows: [{ label: 'EPS in Rs', key: 'eps', unit: 'rs', values: [80, 100, 110, 120] }],
        },
        derived: {
          latestYear: '2026-03-31',
          debtToEquity: 0.4,
          eps: 110,
          byYear: [],
        },
      },
    },
  },
} as unknown as StockAnalysis;

const ctx = deriveKeyRatios(annual, { r14: 56.78 });
assert.equal(ctx.latestFy, 'FY26');
assert.equal(ctx.hasAnnualStatements, true);
assert.equal(ctx.growthBasis, 'FY26 YoY');
assert.equal(ctx.statementBasis, 'FY26');
assert.equal(ctx.returnBasis, 'TTM');
assert.equal(ctx.epsBasis, 'FY26');
assert.equal(ctx.bookValueBasis, 'FY26');
assert.equal(ctx.debtToEquityBasis, 'FY26');
assert.equal(ctx.epsGrowth, 10, 'FY26 EPS growth uses latest two annual filings');
assert.equal(ctx.epsGrowthBasis, 'FY26 YoY');
assert.equal(ctx.grahamNumber, Math.sqrt(22.5 * 110 * 500));
assert.equal(ctx.grahamBasis, 'FY26 EPS × BV');
assert.equal(ctx.debtToEquity, 0.4);
assert.equal(ctx.rsi14, 56.78);
assert.equal(ctx.rsiBasis, '14D daily');

const quarterly = {
  symbol: 'YAHOO',
  price: 200,
  marketCap: 2000000000,
  metrics: {
    eps: 10,
    bookValue: 20,
    earningsGrowth: 15,
    revenueGrowth: 9,
    debtToEquity: 0.2,
  },
  financials: null,
} as unknown as StockAnalysis;

const qctx = deriveKeyRatios(quarterly, null);
assert.equal(qctx.hasAnnualStatements, false);
assert.equal(qctx.growthBasis, 'Quarterly YoY');
assert.equal(qctx.statementBasis, 'TTM');
assert.equal(qctx.returnBasis, 'TTM');
assert.equal(qctx.epsBasis, 'TTM');
assert.equal(qctx.bookValueBasis, 'Latest quarter');
assert.equal(qctx.debtToEquityBasis, 'Latest quarter');
assert.equal(deriveKeyRatios(annual, null).debtToEquityBasis, 'FY26');
assert.equal(qctx.epsGrowth, 15);
assert.equal(qctx.epsGrowthBasis, 'Quarterly YoY');
assert.equal(qctx.grahamNumber, Math.sqrt(22.5 * 10 * 20));
assert.equal(qctx.grahamBasis, 'TTM EPS × BV');
assert.equal(qctx.rsi14, null);

console.log('key ratios: ok');
