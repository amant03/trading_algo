import assert from 'node:assert/strict';
import { parseFinologyPledge, parseScreenerShareholding } from './shareholding.ts';

const screener = `
<div id="quarterly-shp">
  <table class="data-table">
    <thead>
      <tr>
        <th class="text"></th>
        <th data-date-key="2026-06-30">Jun 2026</th>
        <th data-date-key="2026-09-30">Sep 2026</th>
      </tr>
    </thead>
    <tbody>
      <tr><td class="text">Promoters +</td><td>71.77%</td><td>71.77%</td></tr>
      <tr><td class="text">FIIs +</td><td>9.07%</td><td>9.01%</td></tr>
      <tr><td class="text">DIIs +</td><td>13.41%</td><td>13.57%</td></tr>
      <tr><td class="text">Government +</td><td>0.06%</td><td>0.00%</td></tr>
      <tr><td class="text">Public +</td><td>5.69%</td><td>5.66%</td></tr>
      <tr><td class="text">No. of Shareholders</td><td>26,05,182</td><td>25,79,099</td></tr>
    </tbody>
  </table>
</div>`;

const parsed = parseScreenerShareholding(screener);
assert(parsed, 'screener table should parse');
assert.equal(parsed.asOf, 'Sep 2026');
assert.equal(parsed.asOfDate, '2026-09-30');
assert.equal(parsed.promoter, 71.77);
assert.equal(parsed.fii, 9.01);
assert.equal(parsed.dii, 13.57);
assert.equal(parsed.public, 5.66);
assert.equal(parsed.shareholders, 2579099);
assert.deepEqual(
  parsed.fiiSeries?.map((point) => point.value),
  [9.07, 9.01],
);
assert.deepEqual(
  parsed.diiSeries?.map((point) => point.value),
  [13.41, 13.57],
);
assert.deepEqual(
  parsed.fiiSeries?.map((point) => point.label),
  ['Jun 2026', 'Sep 2026'],
);

const finology = `
<h4>Promoter Pledging %</h4>
<table class="table">
  <tr><th>Date</th><th>Promoter %</th><th>Pledge %</th></tr>
  <tr><td>Sep 2026</td><td>71.77</td><td>0.00</td></tr>
  <tr><td>Jun 2026</td><td>71.77</td><td>0.00</td></tr>
</table>`;

const pledge = parseFinologyPledge(finology);
assert.equal(pledge.pledge, 0);
assert.equal(pledge.asOf, 'Sep 2026');

assert.equal(parseScreenerShareholding('<p>no table</p>'), null);
assert.equal(parseFinologyPledge('<p>no pledge table</p>').pledge, null);

console.log('shareholding: ok');
