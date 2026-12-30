import assert from 'node:assert/strict';
import {
  parseScreenerTtm,
  parseScreenerQuarterTtm,
  finologyCompanySlug,
  parseFinologyRatios,
  hasUsableFinologyRatios,
  hasUsableFinologyCharts,
  mergeFinologyChartFallback,
} from '../../frontend/api/macro.ts';

// Empty compounded-growth tables fall back to the last 4 quarters vs prior 4.
const quarters = `
<section id="quarters">
  <table class="data-table">
    <thead><tr><th class="text"></th><th data-date-key="2024-12-31">Dec 2024</th><th data-date-key="2025-03-31">Mar 2025</th><th data-date-key="2025-06-30">Jun 2025</th><th data-date-key="2025-09-30">Sep 2025</th><th data-date-key="2025-12-31">Dec 2025</th><th data-date-key="2026-03-31">Mar 2026</th><th data-date-key="2026-06-30">Jun 2026</th><th data-date-key="2026-09-30">Sep 2026</th></tr></thead>
    <tbody>
      <tr><td class="text">Sales</td><td>100</td><td>110</td><td>120</td><td>130</td><td>150</td><td>160</td><td>170</td><td>180</td></tr>
      <tr><td class="text">Net Profit</td><td>10</td><td>11</td><td>12</td><td>13</td><td>15</td><td>16</td><td>17</td><td>18</td></tr>
    </tbody>
  </table>
</section>
<table class="ranges-table"><tr><th colspan="2">Compounded Sales Growth</th></tr><tr><td>TTM:</td><td>%</td></tr></table>
`;
const q = parseScreenerQuarterTtm(quarters);
assert.equal(q.salesGrowth, 43.5);
assert.equal(q.profitGrowth, 43.5);
const ttm = parseScreenerTtm(quarters);
assert.equal(ttm.salesGrowth, 43.5);
assert.equal(ttm.profitGrowth, 43.5);

// Ampersand symbols use Finology's SCRIP-<code> page.
assert.equal(finologyCompanySlug('GVT&D'), 'SCRIP-122275');
assert.equal(finologyCompanySlug('M&M'), 'SCRIP-100520');
assert.equal(finologyCompanySlug('TCS'), 'TCS');

// A consolidated page with zero market cap / repeated placeholder tiles is rejected.
const brokenConsolidated = `
<div id="mainContent_updAddRatios">
  <div class="col-6 col-md-4 compess"><small>Market Cap</small><p>₹ 0 Cr.</p></div>
  <div class="col-6 col-md-4 compess"><small>P/E</small><p>0</p></div>
</div>
<div class="row ratiorow" id="ratios">
  <div><h4>Sales Growth</h4><div class="sparkchartwrapper"><canvas data-chart_values="[10.12,9.46,5.77]" data-chart_labels="[2023,2024,2025]"></canvas></div></div>
  <div><h4>Profit Growth</h4><div class="sparkchartwrapper"><canvas data-chart_values="[10.12,9.46,5.77]" data-chart_labels="[2023,2024,2025]"></canvas></div></div>
  <div><h4>ROE%</h4><div class="sparkchartwrapper"><canvas data-chart_values="[10.12,9.46,5.77]" data-chart_labels="[2023,2024,2025]"></canvas></div></div>
  <div><h4>ROCE %</h4><div class="sparkchartwrapper"><canvas data-chart_values="[10.12,9.46,5.77]" data-chart_labels="[2023,2024,2025]"></canvas></div></div>
</div>`;
const parsedBroken = parseFinologyRatios(brokenConsolidated);
assert(parsedBroken, 'broken page still parses structurally');
assert.equal(hasUsableFinologyRatios(parsedBroken), false, 'zero market cap placeholder page is rejected');
// Growth cards must not use absolute chart values as percentages when labels are NA.
assert.equal(parsedBroken.cards.find((c) => c.key === 'sales growth')?.value, null);
// Consolidated page with a stub single-year chart falls back to the default
// page's multi-year charts while keeping consolidated essentials.
const stub = `
<div id="mainContent_updAddRatios"><div class="col-6 col-md-4 compess"><small>Market Cap</small><p>₹ 99858 Cr.</p></div><div class="col-6 col-md-4 compess"><small>P/E</small><p>534.74</p></div></div>
<div class="row ratiorow" id="ratios">
  <div><h4>Sales Growth</h4><div class="sparkchartwrapper"><canvas data-chart_values="[4020.04]" data-chart_labels="[ 2010]"></canvas></div><div><span class="duration">1 Year</span><span class="durationvalue">NA</span></div></div>
  <div><h4>ROE%</h4><div class="sparkchartwrapper"><canvas data-chart_values="[18.64]" data-chart_labels="[ 2010]"></canvas></div><div><span class="duration">1 Year</span><span class="durationvalue">18.64%</span></div></div>
</div>`;
const charts = `
<div id="mainContent_updAddRatios"><div class="col-6 col-md-4 compess"><small>Market Cap</small><p>₹ 99858 Cr.</p></div><div class="col-6 col-md-4 compess"><small>P/E</small><p>69.49</p></div></div>
<div class="row ratiorow" id="ratios">
  <div><h4>Sales Growth</h4><div class="sparkchartwrapper"><canvas data-chart_values="[3065.95,2773.22,3167.91,4292.3,6206.31]" data-chart_labels="[ 2022, 2023, 2024, 2025, 2026]"></canvas></div><div><span class="duration">1 Year</span><span class="durationvalue">44.59%</span></div><div><span class="duration">3 Year</span><span class="durationvalue">30.8%</span></div><div><span class="duration">5 Year</span><span class="durationvalue">12.45%</span></div></div>
  <div><h4>ROE%</h4><div class="sparkchartwrapper"><canvas data-chart_values="[-4.5,-0.14,15.64,40.34,55.26]" data-chart_labels="[ 2022, 2023, 2024, 2025, 2026]"></canvas></div><div><span class="duration">1 Year</span><span class="durationvalue">55.26%</span></div></div>
</div>`;
const stubParsed = parseFinologyRatios(stub)!;
const chartsParsed = parseFinologyRatios(charts)!;
assert.equal(hasUsableFinologyCharts(stubParsed), false, 'single-point stub chart is not usable');
assert.equal(hasUsableFinologyCharts(chartsParsed), true, 'multi-year chart is usable');
const merged = mergeFinologyChartFallback(stubParsed, chartsParsed);
assert.equal(merged.asOf, '2026');
const mergedSales = merged.cards.find((c) => c.key === 'sales growth')!;
assert.equal(mergedSales.value, 44.59);
assert.equal(mergedSales.series.length, 5);
assert.equal(mergedSales.noTtm, true);
assert.equal(merged.essentials.find((e) => e.key === 'p e')?.value, '534.74', 'consolidated essentials are kept');

console.log('screener-ttm.test: all assertions passed');
