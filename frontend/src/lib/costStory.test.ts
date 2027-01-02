import assert from 'node:assert/strict';
import type { HistoryRow, StockAnalysis } from '../types';
import {
  buildEarningsImpact,
  buildExpenseStory,
  buildMarginReaction,
  buildScenario,
  fallbackCostSplit,
  marginHistory,
  profitBridgeContext,
} from './costStory';

const story = buildExpenseStory({
  revenue: 132847,
  expenses: 112524,
  costSplit: [
    { label: 'Raw materials', pct: 52 },
    { label: 'Employee costs', pct: 3 },
    { label: 'Other Expenses', pct: 29 },
  ],
  costLink: true,
});
assert.ok(story);
assert.ok(Math.abs(story.expensePer100 - 84.7018) < 0.01, String(story.expensePer100));
assert.ok(Math.abs(story.profitPer100 - 15.2982) < 0.01, String(story.profitPer100));
assert.ok(Math.abs(story.rawMaterialSharePct! - 61.9048) < 0.05, String(story.rawMaterialSharePct));
assert.ok(Math.abs(story.rawMaterialPer100! - 52.433) < 0.05, String(story.rawMaterialPer100));
assert.equal(story.linkedLineLabel, 'Raw materials');
assert.ok(Math.abs(story.lines.reduce((sum, line) => sum + line.sharePct, 0) - 100) < 0.001);

// Incomplete filed split keeps listed lines intact and shows the balance.
const partial = buildExpenseStory({
  revenue: 100,
  expenses: 60,
  costSplit: [
    { label: 'Employee costs', pct: 2 },
    { label: 'Other Expenses', pct: 44 },
  ],
  costLink: true,
});
assert.ok(partial);
assert.equal(partial.rawMaterialSharePct, null);
assert.ok(partial.lines.some((line) => line.isResidual && Math.abs(line.per100Revenue - 14) < 0.001));
assert.ok(!partial.lines.some((line) => line.linked));

// +10% raw-material cost squeezes operating profit and margin.
const up = buildScenario(story, 'cost', 10);
assert.ok(up);
assert.ok(Math.abs(up.materialScenarioPer100! - story.rawMaterialPer100! * 1.1) < 0.001);
assert.ok(Math.abs(up.expenseScenarioPer100 - (story.expensePer100 + story.rawMaterialPer100! * 0.1)) < 0.001);
assert.ok(up.profitScenarioPer100 < story.profitPer100);
assert.ok(up.profitChangePct != null && up.profitChangePct < -30, String(up.profitChangePct));
assert.equal(up.profitScenario, story.revenue - up.expenseScenario);

// Vice versa: -10% raw-material cost expands the margin.
const down = buildScenario(story, 'cost', -10);
assert.ok(down);
assert.ok(Math.abs(down.profitScenarioPer100 - (100 - (story.expensePer100 - story.rawMaterialPer100! * 0.1))) < 0.001);
assert.ok(down.profitScenarioPer100 > story.profitPer100);

// Revenue-linked commodities move revenue and margin together.
const energy = buildExpenseStory({
  revenue: 100,
  expenses: 60,
  costSplit: [
    { label: 'Raw materials', pct: 20 },
    { label: 'Employee costs', pct: 10 },
    { label: 'Other Expenses', pct: 30 },
  ],
});
assert.ok(energy);
const revUp = buildScenario(energy, 'revenue', 10);
assert.ok(revUp);
assert.ok(Math.abs(revUp.revenueScenarioPer100 - 110) < 0.001);
assert.ok(Math.abs(revUp.expenseScenarioPer100 - 60) < 0.001);
assert.ok(Math.abs(revUp.profitScenarioPer100 - 50) < 0.001);
assert.ok(Math.abs(revUp.marginScenarioPct - (50 / 110) * 100) < 0.001);

// Earnings impact applies the tax rate to the operating delta.
const impact = buildEarningsImpact(up, 6522, 0.26);
assert.ok(impact);
assert.ok(impact.netScenarioCr < 6522);
assert.ok(impact.netChangePct != null && impact.netChangePct < -50, String(impact.netChangePct));

const ctx = profitBridgeContext([
  { label: 'Revenue', value: 132847, kind: 'total' },
  { label: 'Expenses', value: -112524, kind: 'down' },
  { label: 'Op. profit', value: 20323, kind: 'total' },
  { label: 'Other inc.', value: 1121, kind: 'up' },
  { label: 'Interest', value: -6517, kind: 'down' },
  { label: 'Deprec.', value: -6120, kind: 'down' },
  { label: 'Net income', value: 6522, kind: 'total' },
]);
assert.ok(ctx);
assert.ok(Math.abs(ctx.taxRate! - (1 - 6522 / 8807)) < 0.001);

// Margin reaction pairs fiscal-year-end price with reported operating margin.
const mockAnalysis = {
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        derived: {
          byYear: [
            { year: '2022-03-31', operatingMargin: 20 },
            { year: '2023-03-31', operatingMargin: 15 },
            { year: '2024-03-31', operatingMargin: 18 },
            { year: 'TTM', operatingMargin: 19 },
          ],
        },
      },
    },
  },
} as unknown as StockAnalysis;
const history = marginHistory(mockAnalysis);
assert.deepEqual(history.map((row) => row.label), ['Mar 2022', 'Mar 2023', 'Mar 2024']);
assert.equal(history[1].opm, 15);
assert.equal(history[1].endTs, Date.UTC(2023, 2, 31) / 1000);

const priceRows: HistoryRow[] = [
  { t: Date.UTC(2022, 2, 31) / 1000, o: 100, h: 100, l: 100, c: 100, v: 1 },
  { t: Date.UTC(2023, 2, 31) / 1000, o: 110, h: 110, l: 110, c: 110, v: 1 },
  { t: Date.UTC(2024, 2, 31) / 1000, o: 132, h: 132, l: 132, c: 132, v: 1 },
];
const reaction = buildMarginReaction(history, priceRows);
assert.equal(reaction.length, 3);
assert.equal(reaction[0].stockIndex, 100);
assert.ok(Math.abs(reaction[1].stockReturnPct! - 10) < 0.001);
assert.equal(reaction[1].opmDelta, -5);
assert.equal(reaction[2].opmDelta, 3);
assert.ok(Math.abs(reaction[2].stockReturnPct! - 20) < 0.001);

// Gross-margin fallback: ENRIN-style missing filed cost schedule still gets a
// raw-material bucket and an impact estimate, clearly labelled as estimated.
const fallback = fallbackCostSplit({ revenue: 7827, expenses: 6295, grossMarginPct: 40.7 });
assert.ok(fallback);
assert.equal(fallback.estimated, true);
const fallbackStory = buildExpenseStory({
  revenue: 7827,
  expenses: 6295,
  costSplit: fallback.rows,
  costLink: true,
  estimated: fallback.estimated,
});
assert.ok(fallbackStory);
assert.ok(fallbackStory.estimated);
assert.ok(Math.abs(fallbackStory.rawMaterialPer100! - 59.3) < 0.05, String(fallbackStory.rawMaterialPer100));
assert.ok(Math.abs(fallbackStory.expensePer100 - 80.43) < 0.05, String(fallbackStory.expensePer100));
const fallbackUp = buildScenario(fallbackStory, 'cost', 10);
assert.ok(fallbackUp);
assert.ok(fallbackUp.marginScenarioPct < fallbackUp.marginBasePct);

// Off-calendar fiscal years keep distinct period labels and pair with the
// share price at each period end (ENRIN reports Feb and Sep 2025).
const offCalendar = {
  financials: {
    defaultView: 'standalone',
    views: {
      standalone: {
        derived: {
          byYear: [
            { year: '2024-09-30', sales: 0, operatingMargin: null },
            { year: '2025-02-28', sales: 2653, operatingMargin: 22 },
            { year: '2025-09-30', sales: 7827, operatingMargin: 20 },
            { year: 'TTM', sales: 9436, operatingMargin: 21 },
          ],
        },
      },
    },
  },
} as unknown as StockAnalysis;
const offHistory = marginHistory(offCalendar);
assert.deepEqual(offHistory.map((row) => row.label), ['Feb 2025', 'Sep 2025']);
const offPrices: HistoryRow[] = [
  { t: Date.UTC(2025, 1, 28) / 1000, o: 200, h: 200, l: 200, c: 200, v: 1 },
  { t: Date.UTC(2025, 8, 30) / 1000, o: 300, h: 300, l: 300, c: 300, v: 1 },
];
const offReaction = buildMarginReaction(offHistory, offPrices);
assert.equal(offReaction.length, 2);
assert.equal(offReaction[0].stockIndex, 100);
assert.ok(Math.abs(offReaction[1].stockIndex - 150) < 0.001);
assert.equal(offReaction[1].opmDelta, -2);

console.log('costStory ok', {
  expensePer100: story.expensePer100.toFixed(2),
  rawShare: story.rawMaterialSharePct?.toFixed(1),
  plus10OpProfit: up.profitScenarioPer100.toFixed(2),
});
