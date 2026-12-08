import assert from 'node:assert/strict';
import { parseFinologyRatios } from '../../frontend/api/macro.ts';

const html = `
<div id="mainContent_updAddRatios">
  <div class="col-6 col-md-4 compess"><small>Market Cap</small><p>9,21,165 Cr</p></div>
  <div class="col-6 col-md-4 compess"><small>Current Price</small><p>2,546.00</p></div>
  <div class="col-6 col-md-4 compess"><small>P/E</small><p>16.90</p></div>
  <div class="col-6 col-md-4 compess"><small>Div. Yield</small><p>2.51 %</p></div>
  <div class="col-6 col-md-4 compess"><small>Book Value (TTM)</small><p>329.00</p></div>
  <div class="col-6 col-md-4 compess"><small>Face Value</small><p>1.00</p></div>
  <div class="col-6 col-md-4 compess"><small>High / Low</small><p>3,350.00 / 1,976.00</p></div>
</div>
<div class="row ratiorow" id="ratios">
  <div id="mainContent_divSales" class="col-12 col-md-3">
    <div class="card cardscreen cardsmall">
      <h4> <span id="mainContent_lblSales">Sales Growth
        <span class="infolink" data-tooltip="tooltip" title="" data-original-title="It shows the compounded growth in Net sales for 1,3 and 5 years."><i class="fas fa-info-circle"></i></span>
      </span></h4>
      <div class="sparkchartwrapper"><canvas class="sparkline" data-chart_values="[160341,190354,202359]" data-chart_strokecolor="#0078ff" data-chart_labels="[ 2024, 2025, 2026]"></canvas></div>
      <div class="w-100">
        <div class="ratiosingle"><span class="duration">1 Year</span><span class="durationvalue">2.83%</span></div>
        <div class="ratiosingle"><span class="duration">3 Year</span><span class="durationvalue">5.09%</span></div>
        <div class="ratiosingle"><span class="duration">5 Year</span><span class="durationvalue">10.2%</span></div>
      </div>
    </div>
  </div>

  <div id="mainContent_divROE" class="col-12 col-md-3">
    <div class="card cardscreen cardsmall">
      <h4>ROE%
        <span class="infolink" data-tooltip="tooltip" title="" data-original-title="It measures the ability of a firm to generate profits from shareholders&#39; investments."><i class="fas fa-info-circle"></i></span>
      </h4>
      <div class="sparkchartwrapper"><canvas class="sparkline" data-chart_values="[50.76,51.8,61.55]" data-chart_labels="[ 2024, 2025, 2026]"></canvas></div>
      <div class="w-100">
        <div class="ratiosingle"><span class="duration">1 Year</span><span class="durationvalue">61.55%</span></div>
        <div class="ratiosingle"><span class="duration">3 Year</span><span class="durationvalue">62.24%</span></div>
        <div class="ratiosingle"><span class="duration">5 Year</span><span class="durationvalue">57.85%</span></div>
      </div>
    </div>
  </div>

  <div id="mainContent_divDebt" class="col-12 col-md-3">
    <div class="card cardscreen cardsmall">
      <h4>Debt/Equity
        <span class="infolink" data-tooltip="tooltip" title="Ideal D/E ratio should be less than 1."><i class="fas fa-info-circle"></i></span>
      </h4>
      <span class="h2"> <span class="Number" value="0">0</span></span>
    </div>
  </div>

  <div id="mainContent_divCFOPAT" class="col-12 col-md-3">
    <div class="card cardscreen cardsmall">
      <h4><span id="mainContent_lblEPSCFO">CFO/PAT<small> (5 Yr. Avg.)</small>
        <span class="infolink" data-tooltip="tooltip" title="" data-original-title="This ratio shows average of CFO by PAT for the last 5 years."><i class="fas fa-info-circle"></i></span>
      </span></h4>
      <span class="h2"> <span class="Number">0.91</span></span>
    </div>
  </div>

  <div id="mainContent_divROA" class="col-12 col-md-3">
    <div class="card cardscreen cardsmall">
      <h4>ROA%
        <span class="infolink" data-tooltip="tooltip" title="Return on assets."><i class="fas fa-info-circle"></i></span>
      </h4>
      <h2><span class="Number">4.4644</span></h2>
    </div>
  </div>

  <div id="mainContent_divPEG" class="col-12 col-md-3">
    <div class="card cardscreen cardsmall">
      <h4>PEG Ratio
        <span class="infolink" data-tooltip="tooltip" title="Price/earnings to growth."><i class="fas fa-info-circle"></i></span>
      </h4>
      <span class="h2">NA</span>
    </div>
  </div>

  <div id="mainContent_divEmpty" class="col-12 col-md-3">
    <div class="card cardscreen cardsmall">
      <h4>Nothing</h4>
    </div>
  </div>
</div>`;

const parsed = parseFinologyRatios(html);
assert(parsed, 'ratio section should parse');
assert.equal(parsed.asOf, '2026');
assert.equal(parsed.cards.length, 6);

const essentials = new Map(parsed.essentials.map((entry) => [entry.key, entry.value]));
assert.equal(essentials.get('market cap'), '9,21,165 Cr');
assert.equal(essentials.get('current price'), '2,546.00');
assert.equal(essentials.get('p e'), '16.90');
assert.equal(essentials.get('div yield'), '2.51 %');
assert.equal(essentials.get('book value ttm'), '329.00');
assert.equal(essentials.get('face value'), '1.00');
assert.equal(essentials.get('high low'), '3,350.00 / 1,976.00');

const sales = parsed.cards.find((card) => card.key === 'sales growth');
assert(sales, 'sales growth card should exist');
assert.equal(sales.unit, 'pct');
assert.equal(sales.chartUnit, 'cr');
assert.equal(sales.value, 2.83);
assert.equal(sales.y1, 2.83);
assert.equal(sales.y3, 5.09);
assert.equal(sales.y5, 10.2);
assert.deepEqual(sales.series, [
  { label: '2024', value: 160341 },
  { label: '2025', value: 190354 },
  { label: '2026', value: 202359 },
]);
assert.equal(sales.info, 'It shows the compounded growth in Net sales for 1,3 and 5 years.');

const roe = parsed.cards.find((card) => card.key === 'roe');
assert(roe);
assert.equal(roe.unit, 'pct');
assert.equal(roe.value, 61.55);
assert.equal(roe.series.at(-1)?.value, 61.55);
assert.equal(roe.info, "It measures the ability of a firm to generate profits from shareholders' investments.");

const debt = parsed.cards.find((card) => card.key === 'debt equity');
assert(debt);
assert.equal(debt.unit, 'x');
assert.equal(debt.value, 0);
assert.deepEqual(debt.series, []);
assert.equal(debt.info, 'Ideal D/E ratio should be less than 1.');

const cfo = parsed.cards.find((card) => card.key.startsWith('cfo pat'));
assert(cfo);
assert.equal(cfo.label, 'CFO/PAT (5 Yr. Avg.)');
assert.equal(cfo.value, 0.91);
assert.equal(cfo.series.length, 0);

const roa = parsed.cards.find((card) => card.key === 'roa');
assert(roa);
assert.equal(roa.value, 4.4644);
assert.equal(roa.unit, 'pct');

const peg = parsed.cards.find((card) => card.key === 'peg ratio');
assert(peg);
assert.equal(peg.value, null);
assert.equal(peg.na, true);
assert.equal(peg.unit, 'x');
assert.equal(peg.info, 'Price/earnings to growth.');

assert.equal(parsed.cards.some((card) => card.label === 'Nothing'), false);
assert.equal(parseFinologyRatios('<p>no ratios</p>'), null);
assert.equal(parseFinologyRatios('<div class="row ratiorow" id="ratios"></div>'), null);

console.log('finology-ratios: ok');
