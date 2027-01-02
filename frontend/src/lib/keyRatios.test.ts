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
assert.equal(ctx.epsGrowth1y, 10);
assert.equal(ctx.epsGrowth3y, null, '3Y growth needs a filing three years back');
assert.equal(ctx.epsGrowth5y, null, '5Y growth needs a filing five years back');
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
assert.equal(qctx.epsGrowth1y, 15);
assert.equal(qctx.epsGrowth3y, null);
assert.equal(qctx.epsGrowth5y, null);
assert.equal(qctx.grahamNumber, Math.sqrt(22.5 * 10 * 20));
assert.equal(qctx.grahamBasis, 'TTM EPS × BV');
assert.equal(qctx.rsi14, null);

const multiYear = {
  symbol: 'LONG',
  price: 500,
  marketCap: 5000000000,
  metrics: { eps: 220, bookValue: 100, earningsGrowth: 9, revenueGrowth: 8 },
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        kind: 'consolidated',
        exists: true,
        snapshot: { bookValue: 100 },
        pl: {
          years: [
            '2020-03-31',
            '2021-03-31',
            '2022-03-31',
            '2023-03-31',
            '2024-03-31',
            '2025-03-31',
            '2026-03-31',
          ],
          rows: [
            {
              label: 'EPS in Rs',
              key: 'eps',
              unit: 'rs',
              values: [100, 120, 140, 160, 180, 200, 220],
            },
          ],
        },
        derived: { latestYear: '2026-03-31', eps: 220, byYear: [] },
      },
    },
  },
} as unknown as StockAnalysis;
const mctx = deriveKeyRatios(multiYear, null);
assert.equal(mctx.epsGrowth1y, 10);
assert.ok(Math.abs((mctx.epsGrowth3y ?? 0) - ((Math.pow(220 / 160, 1 / 3) - 1) * 100)) < 1e-9);
assert.ok(Math.abs((mctx.epsGrowth5y ?? 0) - ((Math.pow(220 / 120, 1 / 5) - 1) * 100)) < 1e-9);

console.log('key ratios: ok');
