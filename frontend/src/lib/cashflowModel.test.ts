import assert from 'node:assert/strict';
import {
  cashflowForSymbol,
  cashflowFromAnalysis,
  findCashflowRow,
  statementFromTable,
  yearLabel,
  type CashflowArtifact,
} from './cashflowModel.ts';
import type { StockAnalysis } from '../types.ts';

const statement = statementFromTable(
  'TCS',
  'consolidated',
  ['2024-03-31', '2025-03-31', '2026-03-31'],
  [
    { label: 'Cash from Operating Activity', key: 'cash from operating activity', values: [100, 120, 140] },
    { label: 'Free Cash Flow', key: 'free cash flow', unit: 'cr', values: [80, 95, 110] },
  ],
  { fetchedAt: '2026-12-29T00:00:00Z', source: 'test' },
);
assert.ok(statement);
assert.equal(statement.asOf, '2026-03-31');
assert.equal(findCashflowRow(statement, [/free cash flow/i])?.values[2], 110);
assert.equal(yearLabel('2026-03-31'), 'FY26');

const artifact: CashflowArtifact = {
  generatedAt: '2026-12-29T00:00:00Z',
  source: 'test',
  data: { TCS: statement },
};
assert.equal(cashflowForSymbol(artifact, null, 'TCS')?.symbol, 'TCS');
assert.equal(cashflowForSymbol(artifact, null, 'INFY'), null);

// Fallback straight from analysis.financials keeps the overview populated
// even before the dedicated cash-flow artifact refresh lands.
const analysis = {
  symbol: 'INFY',
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        cf: {
          years: ['2025-03-31', '2026-03-31'],
          rows: [{ label: 'Cash from Operating Activity', key: 'cash from operating activity', unit: 'number', values: [50, 60] }],
        },
      },
    },
  },
} as unknown as StockAnalysis;
const fallback = cashflowFromAnalysis(analysis);
assert.equal(fallback?.rows.length, 1);
assert.equal(cashflowForSymbol(artifact, analysis, 'INFY')?.asOf, '2026-03-31');

console.log('cashflow model: ok');
