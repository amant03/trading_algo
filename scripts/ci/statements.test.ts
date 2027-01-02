import assert from 'node:assert/strict';
import {
  attachScreenerSchedule,
  parseScreenerSchedule,
  parseScreenerScheduleTargets,
  parseScreenerViewFromHtml,
  unitFromLabel,
} from '../../frontend/src/lib/funda.ts';
import {
  latestPeriod,
  latestValue,
  statementsFromAnalysis,
  statementsViewFor,
  statementsViews,
  withDerivedGrowth,
} from '../../frontend/src/lib/statementsModel.ts';

assert.equal(unitFromLabel('Profit before tax'), 'number', 'PBT is an absolute rupee row');
assert.equal(unitFromLabel('Tax %'), 'pct', 'tax rate stays a percent row');
assert.equal(unitFromLabel('EPS in Rs'), 'rs', 'EPS is per-share rupees');
assert.equal(unitFromLabel('OPM %'), 'pct', 'operating margin is a percent');

const html = `
<section id="profit-loss">
  <table>
    <thead><tr><th>Label</th><th data-date-key="2025-03-31">Mar 2025</th><th data-date-key="2026-03-31">Mar 2026</th></tr></thead>
    <tbody>
      <tr><td>Sales +</td><td><span class="number">100</span></td><td><span class="number">120</span></td></tr>
      <tr><td>Profit before tax</td><td><span class="number">20</span></td><td><span class="number">25</span></td></tr>
    </tbody>
  </table>
</section>
<section id="cash-flow">
  <table>
    <thead><tr><th>Label</th><th data-date-key="2026-03-31">Mar 2026</th></tr></thead>
    <tbody><tr><td>Cash from Operating Activity</td><td><span class="number">30</span></td></tr></tbody>
  </table>
</section>
<section id="quarters">
  <table>
    <thead><tr><th>Label</th><th data-date-key="2026-06-30">Jun 2026</th><th data-date-key="2026-09-30">Sep 2026</th></tr></thead>
    <tbody>
      <tr><td>Sales +</td><td><span class="number">28</span></td><td><span class="number">31</span></td></tr>
      <tr><td>Net Profit</td><td><span class="number">4</span></td><td><span class="number">5</span></td></tr>
    </tbody>
  </table>
</section>
`;

const parsed = parseScreenerViewFromHtml(html, 'consolidated');
assert.equal(parsed.pl?.years.length, 2, 'annual P&L parses');
assert.equal(parsed.cf?.rows.length, 1, 'annual cash flow parses');
assert.equal(parsed.quarters?.years.length, 2, 'quarterly table parses alongside annual statements');
assert.equal(parsed.quarters?.rows.find((r) => r.key === 'net profit')?.values[1], 5);

const analysis = {
  symbol: 'TEST',
  name: 'Test Ltd',
  financials: {
    symbol: 'TEST',
    name: 'Test Ltd',
    defaultView: 'consolidated' as const,
    views: {
      consolidated: { ...parsed },
    },
  },
} as unknown as Parameters<typeof statementsFromAnalysis>[0];

const entry = statementsFromAnalysis(analysis);
assert.ok(entry, 'analysis financials become a statements entry');
assert.equal(entry?.views.consolidated?.quarters?.rows.length, 2);
assert.deepEqual(statementsViews(entry), ['consolidated']);
assert.equal(statementsViewFor(entry, 'standalone')?.pl?.years.length, 2, 'missing view falls back to default');
assert.equal(latestPeriod(entry?.views.consolidated?.pl), '2026-03-31');
assert.equal(latestValue(entry?.views.consolidated?.cf, ['cash from operating activity']), 30);

// Screener prints growth values with a leading "+"; they must parse as numbers.
const growthHtml = `
<section id="quarters">
  <table>
    <thead><tr><th>Label</th><th data-date-key="2026-06-30">Jun 2026</th><th data-date-key="2026-09-30">Sep 2026</th></tr></thead>
    <tbody>
      <tr><td><button onclick="Company.toggleSalesGrowth()">Sales&nbsp;<span>+</span></button></td><td>28</td><td>31</td></tr>
      <tr><td>YoY Sales growth</td><td class="up">+8%</td><td class="down">-2%</td></tr>
    </tbody>
  </table>
</section>`;
const growthView = parseScreenerViewFromHtml(growthHtml, 'consolidated');
const growthRow = growthView.quarters?.rows.find((row) => row.key === 'yoy sales growth');
assert.deepEqual(growthRow?.values, [8, -2], 'signed Screener growth rows parse');

// A stored artifact can have null growth values; the UI derives them from Sales.
const stale = {
  years: ['2025-03-31', '2026-03-31', 'TTM'],
  rows: [
    { label: 'Sales', key: 'sales', unit: 'number' as const, values: [100, 125, 130] },
    { label: 'Sales growth', key: 'sales growth', unit: 'pct' as const, values: [null, null, null] },
  ],
};
const derived = withDerivedGrowth(stale, 1);
assert.equal(derived?.rows.find((row) => row.key === 'sales growth')?.values[1], 25);
assert.equal(derived?.rows.find((row) => row.key === 'sales growth')?.values[2], null, 'TTM is not compared with a full year');

// Screener "+" schedules: expense percentages keep the rupee tooltip split.
const scheduleInfo = parseScreenerScheduleTargets(`
  <div data-company-id="3365" data-consolidated="true"></div>
  <button onclick="Company.showSchedule('Expenses', 'quarters', this)">Expenses</button>
  <button onclick="Company.showSchedule('Cash from Operating Activity', 'cash-flow', this)">CFO</button>
  <button onclick="Company.showSchedule('Borrowings', 'balance-sheet', this)">Borrowings</button>
`);
assert.equal(scheduleInfo.companyId, '3365');
assert.equal(scheduleInfo.consolidated, true);
assert.deepEqual(scheduleInfo.targets, [
  { section: 'quarters', parent: 'Expenses' },
  { section: 'cash-flow', parent: 'Cash from Operating Activity' },
]);
const scheduleJson = JSON.stringify({
  'Employee Cost %': {
    'Sep 2025': '50%',
    'Sep 2026': '57%',
    tooltips: { 'Sep 2025': '₹1,000 Cr', 'Sep 2026': '₹1,200 Cr' },
  },
  'NPM %': { 'Sep 2025': '18%', 'Sep 2026': '19%' },
});
const scheduleRows = parseScreenerSchedule(scheduleJson, ['2025-09-30', '2026-09-30']);
assert.equal(scheduleRows[0].label, 'Employee Cost');
assert.equal(scheduleRows[0].unit, 'number');
assert.deepEqual(scheduleRows[0].values, [1000, 1200]);
assert.equal(scheduleRows[1].unit, 'pct');
const withChildren = attachScreenerSchedule(parsed.quarters, 'Net Profit', JSON.stringify({
  'Exceptional items': { 'Jun 2026': '0', 'Sep 2026': '-50' },
}));
assert.equal(withChildren?.rows.find((row) => row.key === 'net profit')?.children?.[0].values[1], -50);

console.log('statements model: ok');
