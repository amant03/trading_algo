import assert from 'node:assert/strict';
import { parsePledgeHtml, parseShareholdingPattern } from '../../frontend/api/macro.ts';

const screener = `
<div id="quarterly-shp">
  <table class="data-table">
    <thead>
      <tr>
        <th class="text"></th>
        <th data-date-key="2026-03-31">Mar 2026</th>
        <th data-date-key="2026-06-30">Jun 2026</th>
        <th data-date-key="2026-09-30">Sep 2026</th>
      </tr>
    </thead>
    <tbody>
      <tr><td class="text">Promoters&nbsp;<span class="blue-icon">+</span></td><td>71.77%</td><td>71.77%</td><td>71.77%</td></tr>
      <tr><td class="text">FIIs&nbsp;<span class="blue-icon">+</span></td><td>9.66%</td><td>9.07%</td><td>9.01%</td></tr>
      <tr><td class="text">DIIs&nbsp;<span class="blue-icon">+</span></td><td>13.34%</td><td>13.41%</td><td>13.57%</td></tr>
      <tr><td class="text">Government&nbsp;<span class="blue-icon">+</span></td><td>0.06%</td><td>0.06%</td><td>0.00%</td></tr>
      <tr><td class="text">Public&nbsp;<span class="blue-icon">+</span></td><td>5.16%</td><td>5.69%</td><td>5.66%</td></tr>
      <tr><td class="text">No. of Shareholders</td><td>24,50,090</td><td>26,05,182</td><td>25,79,099</td></tr>
    </tbody>
  </table>
</div>`;

const pattern = parseShareholdingPattern(screener);
assert(pattern, 'shareholding pattern should parse');
assert.deepEqual(
  pattern.quarters.map((q) => q.label),
  ['Mar 2026', 'Jun 2026', 'Sep 2026'],
);
assert.deepEqual(
  pattern.rows.map((r) => r.key),
  ['promoter', 'fii', 'dii', 'government', 'public', 'shareholders'],
);
assert.deepEqual(pattern.rows[0].values, [71.77, 71.77, 71.77]);
assert.deepEqual(pattern.rows[1].values, [9.66, 9.07, 9.01]);
assert.deepEqual(pattern.rows[5].values, [2450090, 2605182, 2579099]);

// A company without a promoter row (for example a bank with no identified
// promoter) keeps the rows the page actually publishes.
const noPromoter = screener.replace(
  /<tr><td class="text">Promoters[\s\S]*?<\/tr>/,
  '',
);
const bank = parseShareholdingPattern(noPromoter);
assert(bank);
assert.equal(bank.rows.some((row) => row.key === 'promoter'), false);
assert.equal(bank.rows.find((row) => row.key === 'fii')?.values[2], 9.01);

assert.equal(parseShareholdingPattern('<p>no table</p>'), null);

const pledgeHtml = `<div id="mainContent_DivShp">
  <h4>Promoter Pledging %</h4>
  <table class="table">
    <thead><tr><th scope="col">Date</th><th scope="col">Promoter %</th><th scope="col">Pledge %</th></tr></thead>
    <tbody>
      <tr><td>Sep 2026</td><td>3.99</td><td>5.38</td></tr>
      <tr><td>Jun 2026</td><td>3.99</td><td>5.38</td></tr>
      <tr><td>Mar 2026</td><td>3.99</td><td>4.90</td></tr>
    </tbody>
  </table>
</div>`;

const pledge = parsePledgeHtml(pledgeHtml);
assert.equal(pledge.value, 5.38);
assert.equal(pledge.asOf, 'Sep 2026');
assert.deepEqual(
  pledge.series.map((point) => point.pledge),
  [5.38, 5.38, 4.9],
);
assert.equal(parsePledgeHtml('<p>no pledge table</p>').value, null);

console.log('ownership: ok');
