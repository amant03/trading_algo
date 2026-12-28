import assert from 'node:assert/strict';
import {
  cleanSchemeQuery,
  fundPageHref,
  fundPerformance,
  isMutualFundName,
  lookupHoldings,
  matchesAmc,
  mutualFundHolders,
  sortFundHolders,
  type MutualFundHoldingsArtifact,
} from './funds.ts';
import type { OwnershipInvestor, OwnershipSnapshot } from './shareholding.ts';

assert.equal(isMutualFundName('Hdfc Trustee Company Limited-Hdfc Flexi Cap Fund'), true);
assert.equal(isMutualFundName('Sbi Nifty 50 Etf'), true);
assert.equal(isMutualFundName('SBI MUTUAL FUND'), true);
assert.equal(isMutualFundName('Sbi Life Insurance Co. Ltd'), false);
assert.equal(isMutualFundName('Nps Trust- A/C Sbi Pension Fund Scheme'), false);

assert.equal(cleanSchemeQuery('Hdfc Trustee Company Limited-Hdfc Flexi Cap Fund'), 'Hdfc Flexi Cap Fund');
assert.equal(
  cleanSchemeQuery('Nippon Life India Trustee Ltd-A/C Nippon India Etf Nifty 50 Bees'),
  'Nippon India Etf Nifty 50 Bees',
);
assert.equal(
  cleanSchemeQuery('Aditya Birla Sun Life Trustee Private Limited A/C - Aditya Birla Sun Life Large Cap Fund'),
  'Aditya Birla Sun Life Large Cap Fund',
);
assert.equal(cleanSchemeQuery('Hdfc Mutual Fund - Hdfc Mid-Cap Fund'), 'Hdfc Mid-Cap Fund');
assert.equal(cleanSchemeQuery('Kotak Flexicap Fund'), 'Kotak Flexicap Fund');

assert.equal(matchesAmc('Hdfc Trustee Company Limited-Hdfc Flexi Cap Fund', 'HDFC MUTUAL FUND'), true);
assert.equal(matchesAmc('Sbi Nifty 50 Etf', 'SBI MUTUAL FUND'), true);
assert.equal(matchesAmc('Kotak Flexicap Fund', 'SBI MUTUAL FUND'), false);
assert.equal(matchesAmc('Kotak Flexicap Fund', ''), true);

const href = fundPageHref({ symbol: 'eternal', fund: 'Hdfc Flexi Cap Fund', amc: 'HDFC MUTUAL FUND' });
assert.ok(href.startsWith('/funds?'));
const params = new URLSearchParams(href.split('?')[1]);
assert.equal(params.get('symbol'), 'ETERNAL');
assert.equal(params.get('fund'), 'Hdfc Flexi Cap Fund');
assert.equal(params.get('amc'), 'HDFC MUTUAL FUND');

function investor(name: string, kind: 'fii' | 'dii', latest: number | null, previous: number | null): OwnershipInvestor {
  const deltaPp = latest !== null && previous !== null ? Math.round((latest - previous) * 100) / 100 : null;
  return {
    name,
    kind,
    latest,
    previous,
    deltaPp,
    lastLabel: latest !== null ? 'Sep 2026' : null,
    lastValue: latest,
    series: [],
    url: null,
  };
}

const snapshot: OwnershipSnapshot = {
  symbol: 'ETERNAL',
  asOf: 'Sep 2026',
  quarters: [
    { date: '2026-06-30', label: 'Jun 2026' },
    { date: '2026-09-30', label: 'Sep 2026' },
  ],
  rows: [],
  pledge: { value: null, asOf: null, series: [] },
  fetchedAt: '2026-12-27T00:00:00Z',
  investors: [
    investor('HDFC Flexi Cap Fund', 'dii', 4.12, 4.31),
    investor('Sbi Life Insurance Co. Ltd', 'dii', 1.19, 1.14),
    investor('Some FII Fund', 'fii', 2.0, 1.5),
    investor('Old Mutual Fund Scheme', 'dii', null, 1.0),
  ],
};
assert.deepEqual(
  mutualFundHolders(snapshot).map((holder) => holder.name),
  ['HDFC Flexi Cap Fund', 'Old Mutual Fund Scheme'],
);

const ranked = [
  investor('Small Fund', 'dii', 1.1, 1.3),
  investor('Big Fund', 'dii', 8.2, 7.7),
  investor('Mid Fund', 'dii', 3.4, 3.1),
];
assert.deepEqual(
  sortFundHolders(ranked, 'latest', 'desc').map((holder) => holder.name),
  ['Big Fund', 'Mid Fund', 'Small Fund'],
);
assert.deepEqual(
  sortFundHolders(ranked, 'latest', 'asc').map((holder) => holder.name),
  ['Small Fund', 'Mid Fund', 'Big Fund'],
);
assert.deepEqual(
  sortFundHolders(ranked, 'name', 'asc').map((holder) => holder.name),
  ['Big Fund', 'Mid Fund', 'Small Fund'],
);
assert.deepEqual(
  sortFundHolders(ranked, 'delta', 'desc').map((holder) => holder.name),
  ['Big Fund', 'Mid Fund', 'Small Fund'],
);

const holdings: MutualFundHoldingsArtifact = {
  generatedAt: '2026-12-27T00:00:00Z',
  source: 'test',
  monthEnd: '2026-11-30',
  funds: {
    'HDFC Flexi Cap Fund': {
      fundCode: 'HDFCFLEXI',
      category: 'flexicap',
      monthEnd: '2026-11-30',
      holdings: [{ symbol: 'ETERNAL', name: 'Eternal', pct: 4.1, valueCr: 500 }],
    },
  },
};
assert.equal(lookupHoldings(holdings, 'hdfc flexi cap fund')?.monthEnd, '2026-11-30');
assert.equal(lookupHoldings(holdings, 'Missing Fund'), null);

// NAV performance: 1/3/5-year points around exact anniversary dates.
const nav = [
  { date: '2021-12-24', nav: 100 },
  { date: '2022-12-24', nav: 110 },
  { date: '2023-12-24', nav: 121 },
  { date: '2024-12-24', nav: 133.1 },
  { date: '2025-12-24', nav: 146.41 },
  { date: '2026-12-24', nav: 161.051 },
];
const perf = fundPerformance(nav);
assert.ok(Math.abs((perf.oneYearPct ?? 0) - 10) < 1e-6);
assert.ok(Math.abs((perf.threeYearPct ?? 0) - 33.1) < 1e-6);
assert.ok(Math.abs((perf.fiveYearPct ?? 0) - 61.051) < 1e-6);
assert.ok(Math.abs((perf.fiveYearCagr ?? 0) - 10) < 0.01);
const shortNav = nav.slice(-3);
const shortPerf = fundPerformance(shortNav);
assert.equal(shortPerf.fiveYearPct, null, 'a short history cannot report a 5-year return');
assert.ok(shortPerf.oneYearPct != null);

console.log('funds: ok');
