import assert from 'node:assert/strict';
import { buildFundamentalSeries } from './fundamentalSeries.ts';
import type { HistoryRow, StockAnalysis } from '../types';

const rows = (values: Record<string, number[]>) => ({
  rows: Object.entries(values).map(([key, vals]) => ({ key, label: key, values: vals })),
});

const bank = {
  symbol: 'BANKX',
  price: 120,
  marketCap: 120000000000,
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        exists: true,
        snapshot: { faceValue: 2, price: 120, marketCap: 120000 },
        pl: {
          years: ['2025-03-31', '2026-03-31', 'TTM'],
          ...rows({
            revenue: [1000, 1200, 1300],
            'financing profit': [200, 240, 260],
            'financing margin': [20, 20, 20],
            depreciation: [10, 12, 13],
            'net profit': [100, 120, 130],
            eps: [10, 12, 13],
          }),
        },
        bs: {
          years: ['2025-03-31', '2026-03-31', '2026-09-30'],
          ...rows({
            'equity capital': [100, 100, 100],
            reserves: [900, 1000, 1100],
            borrowing: [500, 600, 650],
          }),
        },
      },
    },
  },
} as unknown as StockAnalysis;

const priceRows: HistoryRow[] = [
  { t: Date.parse('2025-03-31T00:00:00Z') / 1000, c: 100 },
  { t: Date.parse('2026-03-31T00:00:00Z') / 1000, c: 120 },
  { t: Date.parse('2026-09-30T00:00:00Z') / 1000, c: 130 },
];

const series = buildFundamentalSeries(bank, priceRows);
assert(series, 'bank series should build');
assert.equal(series!.latest?.sales, 1300);
assert.equal(series!.latest?.operatingProfit, 260);
assert.equal(series!.latest?.opm, 20);
assert.equal(series!.latest?.debt, 650);
assert(series!.ratios.ps.points.length > 0, 'P/S should have points from Revenue');
assert(series!.ratios.mcapSales.points.length > 0, 'Mkt Cap / Sales should have points from Revenue');
assert(series!.ratios.evEbitda.points.length > 0, 'EV/EBITDA should have points from Financing profit');
assert(series!.ratios.pe.points.length > 0, 'P/E should have points');
assert(series!.ratios.pb.points.length > 0, 'P/B should have points');

console.log('fundamentalSeries: ok');
