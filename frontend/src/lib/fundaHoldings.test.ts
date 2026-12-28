import assert from 'node:assert/strict';
import { applyYahoo, buildEntry, emptyMetrics } from './funda.ts';

// Yahoo's heldPercentInsiders is not the Indian promoter group: HINDCOPPER
// returns ~0.01 (1%) there while its NSE filing reports 60.14%. Never let the
// proxy reach promoterHolding/fiiHolding or the "Promoter holding only 1%"
// risk line; authoritative values come from shareholding reconciliation.
const m = emptyMetrics('HINDCOPPER', { name: 'Hindustan Copper Limited', price: 532 });
applyYahoo(m, {
  quoteSummary: {
    result: [
      {
        summaryDetail: { trailingPE: 25.4, marketCap: 391790000000 },
        defaultKeyStatistics: {
          heldPercentInsiders: 0.01,
          heldPercentInstitutions: 0.15,
          trailingEps: 9.5,
          bookValue: 43.6,
        },
        financialData: {},
        summaryProfile: {},
        price: { regularMarketPrice: 532 },
      },
    ],
  },
});
assert.equal(m.promoterHolding, null, 'Yahoo insiders proxy is not promoter holding');
assert.equal(m.fiiHolding, null, 'Yahoo institutions proxy is not FII holding');

const entry = buildEntry({ symbol: 'HINDCOPPER', name: 'Hindustan Copper Limited', m, price: 532 });
assert.equal(entry.metrics?.promoterHolding, null);
assert.equal(entry.metrics?.fiiHolding, null);
assert.equal(
  entry.opinion?.risks?.some((r) => /Promoter holding only/i.test(r)),
  false,
  'no fabricated weak-promoter risk from the Yahoo proxy',
);

// A reconciled authoritative value still flows through buildEntry unchanged.
const withPattern = emptyMetrics('POWERGRID', { name: 'Power Grid Corporation', price: 262 });
withPattern.promoterHolding = 51.34;
withPattern.fiiHolding = 24.03;
const entry2 = buildEntry({ symbol: 'POWERGRID', name: 'Power Grid Corporation', m: withPattern, price: 262 });
assert.equal(entry2.metrics?.promoterHolding, 51);
assert.equal(entry2.metrics?.fiiHolding, 24);
assert.equal(entry2.opinion?.risks?.some((r) => /Promoter holding only/i.test(r)), false);

console.log('fundaHoldings: ok');
