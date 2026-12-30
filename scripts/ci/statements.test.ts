import assert from 'node:assert/strict';
import { parseScreenerViewFromHtml, unitFromLabel } from '../../frontend/src/lib/funda.ts';
import {
  latestPeriod,
  latestValue,
  statementsFromAnalysis,
  statementsViewFor,
  statementsViews,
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

console.log('statements model: ok');
