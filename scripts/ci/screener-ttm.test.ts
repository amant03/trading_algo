import assert from 'node:assert/strict';
import { parseScreenerTtm } from '../../frontend/api/macro.ts';

const html = `
<ul id="top-ratios">
  <li><span class="name">Market Cap</span><span class="nowrap value"><span class="number">25175</span></span></li>
  <li><span class="name">ROCE</span><span class="nowrap value"><span class="number">30.2</span>%</span></li>
  <li><span class="name">ROE</span><span class="nowrap value"><span class="number">24.5</span>%</span></li>
  <li><span class="name">High / Low</span><span class="nowrap value"><span class="number">2845</span> / <span class="number">1595</span></span></li>
</ul>
<table class="ranges-table">
  <tr><th colspan="2">Compounded Sales Growth</th></tr>
  <tr><td>10 Years:</td><td>11%</td></tr>
  <tr><td>5 Years:</td><td>20%</td></tr>
  <tr><td>3 Years:</td><td>22%</td></tr>
  <tr><td>TTM:</td><td>4%</td></tr>
</table>
<table class="ranges-table">
  <tr><th colspan="2">Compounded Profit Growth</th></tr>
  <tr><td>10 Years:</td><td>25%</td></tr>
  <tr><td>5 Years:</td><td>36%</td></tr>
  <tr><td>3 Years:</td><td>34%</td></tr>
  <tr><td>TTM:</td><td>-2%</td></tr>
</table>
`;

const parsed = parseScreenerTtm(html);
assert.equal(parsed.salesGrowth, 4);
assert.equal(parsed.profitGrowth, -2);
assert.equal(parsed.ratios.roe, 24.5);
assert.equal(parsed.ratios.roce, 30.2);
assert.equal(parsed.ratios.marketcap, undefined, 'only ratio fields are kept');
assert.deepEqual(parseScreenerTtm('<p>no tables</p>'), { salesGrowth: null, profitGrowth: null, ratios: {} });

console.log('screener-ttm.test: all assertions passed');
