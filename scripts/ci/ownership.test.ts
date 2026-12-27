import assert from 'node:assert/strict';
import {
  normalizeMutualFundTracker,
  parsePledgeHtml,
  parseScreenerCompanyId,
  parseShareholdingInvestors,
  parseShareholdingPattern,
} from '../../frontend/api/macro.ts';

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

assert.equal(
  parseScreenerCompanyId('<div data-company-id="1274894" id="company-info"></div>'),
  '1274894',
);
assert.equal(parseScreenerCompanyId('<div id="company-info"></div>'), null);

const investors = parseShareholdingInvestors(
  {
    'Hdfc Trustee Company Limited-Hdfc Flexi Cap Fund': {
      'Jun 2026': '4.31',
      'Sep 2026': '4.12',
      setAttributes: { 'data-person-url': '/people/145464/hdfc-flexic-cap-fund/' },
    },
    'New Fund': { 'Sep 2026': '1.05' },
    'Stale Fund': { 'Mar 2026': '1.50' },
  },
  'dii',
  ['Mar 2026', 'Jun 2026', 'Sep 2026'],
);
assert.equal(investors.length, 3);
const hdfc = investors.find((investor) => investor.name.includes('Hdfc'));
assert.ok(hdfc);
assert.equal(hdfc.latest, 4.12);
assert.equal(hdfc.previous, 4.31);
assert.equal(hdfc.deltaPp, -0.19);
assert.equal(hdfc.lastLabel, 'Sep 2026');
assert.equal(hdfc.url, 'https://www.screener.in/people/145464/hdfc-flexic-cap-fund/');
assert.deepEqual(hdfc.series.map((point) => point.label), ['Jun 2026', 'Sep 2026']);
const newFund = investors.find((investor) => investor.name === 'New Fund');
assert.equal(newFund?.latest, 1.05);
assert.equal(newFund?.previous, null);
assert.equal(newFund?.deltaPp, null);
assert.equal(parseShareholdingInvestors(null, 'fii', ['Sep 2026']).length, 0);

const tracker = normalizeMutualFundTracker(
  'ETERNAL',
  {
    first_month_end: '2026-11-30',
    month_name_1: 'Nov-26',
    month_name_2: 'Oct-26',
    month_name_3: 'Sep-26',
    month_name_4: 'Aug-26',
    stock_data: [
      {
        s_name1: 'HDFC Flexi Cap Fund(G)',
        fund_house: 'HDFC Mutual Fund',
        fund_mgr1: 'Amit Ganatra',
        aum: 124983.04,
        percent_aum: 3.6,
        month_name_1: 117835391,
        month_name_2: 120845940,
        month_name_3: 117248952,
        month_name_4: 117248952,
      },
      {
        s_name1: 'SBI Nifty 50 ETF',
        fund_house: 'SBI Mutual Fund',
        fund_mgr1: 'Viral Chhadva',
        aum: 234452.66,
        percent_aum: 2.29,
        month_name_1: 140582818,
        month_name_2: 140761145,
        month_name_3: 140542473,
        month_name_4: 140229585,
      },
      { s_name1: 'Exited Fund', fund_house: 'Test MF', aum: null, percent_aum: null, month_name_1: null, month_name_2: 1000 },
      { s_name1: 'No holdings', month_name_1: null, month_name_2: null, month_name_3: null, month_name_4: null },
    ],
  },
  '2026-12-01T00:00:00.000Z',
);
assert.ok(tracker);
assert.equal(tracker.symbol, 'ETERNAL');
assert.equal(tracker.asOf, '2026-11-30');
assert.equal(tracker.funds.length, 3);
assert.equal(tracker.funds[0].name, 'SBI Nifty 50 ETF');
assert.equal(tracker.funds[0].aumCr, 234452.66);
assert.equal(tracker.fundCount, 2);
assert.equal(tracker.totalShares, 140582818 + 117835391);
assert.equal(tracker.previousTotalShares, 140761145 + 120845940 + 1000);
assert.equal(tracker.funds[0].changeShares, 140582818 - 140761145);
assert.equal(normalizeMutualFundTracker('X', { stock_data: [] }), null);
assert.equal(normalizeMutualFundTracker('X', null), null);

console.log('ownership: ok');
