import assert from 'node:assert/strict';
import type { StockAnalysis } from '../types';
import { overviewModel } from './overviewModel';

const analysis = {
  marketCap: 1_489_550_000_000,
  metrics: { pe: 56, ps: null, dividendYield: 0.53 },
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        snapshot: { pe: 56, dividendYield: 0.53 },
        derived: {
          sales: 20035,
          byYear: [
            { year: '2024-03-31', sales: 16700, netProfit: 1800, netMargin: 10.8, operatingMargin: 12, roe: 15, eps: 610, totalDebt: 90, totalAssets: 18000, netWorth: 12000 },
            { year: '2025-03-31', sales: 18200, netProfit: 2300, netMargin: 12.6, operatingMargin: 13, roe: 17, eps: 780, totalDebt: 100, totalAssets: 20000, netWorth: 13500 },
            { year: '2026-03-31', sales: 20035, netProfit: 2773, netMargin: 13.8, operatingMargin: 13, roe: 18.7, eps: 940.27, totalDebt: 119, totalAssets: 21680, netWorth: 14846 },
            { year: 'TTM', sales: 25273, netProfit: 2757, netMargin: 10.9, operatingMargin: 12, roe: 36, eps: 934.62, totalDebt: 119, totalAssets: 21680, netWorth: 7668 },
          ],
        },
        pl: {
          years: ['2024-03-31', '2025-03-31', '2026-03-31', 'TTM'],
          rows: [
            { label: 'Sales +', key: 'sales', unit: 'cr', values: [16700, 18200, 20035, 25273] },
            { label: 'Sales growth', key: 'sg', unit: 'pct', values: [10, 9, 10, 8] },
            { label: 'Expenses', key: 'exp', unit: 'cr', values: [14500, 15600, 17400, 22000] },
            { label: 'Operating Profit', key: 'op', unit: 'cr', values: [2200, 2600, 2635, 3273] },
            { label: 'Other Income', key: 'oi', unit: 'cr', values: [400, 450, 500, 480] },
            { label: 'Interest', key: 'int', unit: 'cr', values: [20, 18, 15, 12] },
            { label: 'Depreciation', key: 'dep', unit: 'cr', values: [300, 320, 340, 350] },
            { label: 'Net Profit', key: 'np', unit: 'cr', values: [1800, 2300, 2773, 2757] },
            { label: 'Dividend Payout %', key: 'dp', unit: 'pct', values: [30, 32, 49.4, 40] },
          ],
        },
        cf: {
          years: ['2026-03-31'],
          rows: [{ label: 'Free Cash Flow', key: 'fcf', unit: 'cr', values: [2100] }],
        },
      },
    },
  },
} as unknown as StockAnalysis;

const model = overviewModel(analysis);
assert.ok(model);
assert.deepEqual(model.years.map((y) => y.label), ['2024', '2025', '2026']);
assert.equal(model.years[2].sales, 20035);
assert.equal(model.years[2].fcf, 2100);
assert.ok(Math.abs((model.years[2].dps ?? 0) - 940.27 * 0.494) < 0.2);
assert.ok(model.ps != null && model.ps > 5 && model.ps < 9, String(model.ps));
assert.equal(model.flow[0].label, 'Revenue');
assert.equal(model.flow.at(-1)?.label, 'Net income');
assert.equal(model.flow.find((s) => s.label === 'Expenses')?.value, -17400);
assert.ok(!model.years.some((y) => y.label === 'TTM'));

console.log('overviewModel ok', { ps: model.ps?.toFixed(2), dps: model.years[2].dps?.toFixed(1) });
