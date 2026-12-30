import assert from 'node:assert/strict';
import { extractLocationTables, parseRevenueGeography } from './revenue-geography.ts';

const table = (title: string, caption: string, rows: [string, string][]) => `
<div class="rmix_graph_block" company-id="1">
  <div class="charts_cont">
    <h3>${title}</h3>
    <div id="rmix-table-1" class="rmix_data_table">
      <table><caption>${caption}</caption>
        <thead><tr><th>Break-up</th><th>Share (%)</th></tr></thead>
        <tbody>${rows.map(([label, value]) => `<tr><th scope="row">${label}</th><td>${value}</td></tr>`).join('')}</tbody>
      </table>
    </div>
  </div>
</div>`;

const tcs = table('Location Wise Break-Up ', 'Location Wise Break-Up, Sep 2026', [
  ['North America', '48.30'],
  ['UK', '17.80'],
  ['Europe Ex UK', '15.20'],
  ['Asia Pacific Ex India &amp; Middle East', '8.60'],
  ['India', '5.50'],
  ['Middle East &amp; Africa', '2.50'],
  ['Latin America', '2.10'],
]);
const parsed = parseRevenueGeography(tcs);
assert.equal(parsed?.period, 'Sep 2026');
assert.equal(parsed?.indiaPct, 5.5, 'India share is read from the disclosure');
assert.equal(parsed?.outsidePct, 94.5, 'outside India is the remainder');
assert.equal(parsed?.parts.length, 7, 'all geographic parts are stored');

// Segment-level location charts must not replace the whole-company chart;
// with no base chart in the disclosure, the value stays unavailable.
const segmentOnly = table('Location Wise Break-Up - CRAMS', 'Location Wise Break-Up - CRAMS, Sep 2026', [
  ['Rest of the World', '97.00'],
  ['India', '3.00'],
]);
assert.equal(parseRevenueGeography(segmentOnly), null, 'sub-segment charts are not used as the company split');

const baseWithSegments =
  segmentOnly +
  table('Location Wise Break-Up', 'Location Wise Break-Up, Mar 2026', [
    ['Rest of the World', '66.50'],
    ['India', '33.50'],
  ]);
assert.equal(parseRevenueGeography(baseWithSegments)?.indiaPct, 33.5, 'the base company chart wins');
assert.equal(parseRevenueGeography(baseWithSegments)?.outsidePct, 66.5);
assert.equal(extractLocationTables(baseWithSegments).length, 1, 'only the base chart qualifies');

// No explicit India row means the split is unknown; do not invent 0%.
const regionsOnly = table('Location Wise Break-Up', 'Location Wise Break-Up, Sep 2026', [
  ['USA', '83.50'],
  ['Others', '16.50'],
]);
const unknown = parseRevenueGeography(regionsOnly);
assert.equal(unknown?.indiaPct, null);
assert.equal(unknown?.outsidePct, null);

// Country-presence tables (values are periods, not shares) are rejected.
const presence = table('Location Wise Break-Up', 'Location Wise Break-Up', [
  ['India', 'Mar 2026'],
  ['UAE', 'Mar 2026'],
]);
assert.equal(parseRevenueGeography(presence), null);

console.log('revenue-geography: ok');
