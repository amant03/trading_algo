import assert from 'node:assert/strict';
import type { NamedDealsArtifact, NamedDeal } from './namedDeals.ts';
import { pageDeals, recentDealWindow, selectNamedDeals } from './institutionalDeals.ts';

function deal(partial: Partial<NamedDeal>): NamedDeal {
  return {
    symbol: 'ABC',
    date: '2026-12-10',
    client: 'Test Fund',
    side: 'BUY',
    qty: 1000,
    price: 100,
    valueCr: 10,
    type: 'bulk',
    category: 'FII',
    ...partial,
  };
}

const artifact: NamedDealsArtifact = {
  generatedAt: '2026-12-16T00:00:00Z',
  source: 'test',
  sourceUrl: 'https://example.com',
  window: { from: '2026-10-17', to: '2026-12-15', days: 60 },
  stats: { deals: 6, symbols: 3, fii: 3, dii: 2, other: 1 },
  note: 'test',
  deals: {
    ABC: [
      deal({ date: '2026-12-10', category: 'FII', side: 'BUY', valueCr: 5 }),
      deal({ date: '2026-12-14', category: 'FII', side: 'BUY', valueCr: 25, client: 'Large FII' }),
    ],
    XYZ: [
      deal({ symbol: 'XYZ', date: '2026-12-15', category: 'FII', side: 'SELL', valueCr: 18, client: 'Seller FII' }),
      deal({ symbol: 'XYZ', date: '2026-11-20', category: 'FII', side: 'BUY', valueCr: 90, client: 'Old FII' }),
    ],
    DEF: [
      deal({ symbol: 'DEF', date: '2026-12-15', category: 'DII', side: 'BUY', valueCr: 12, client: 'Domestic MF' }),
      deal({ symbol: 'DEF', date: '2026-12-14', category: 'DII', side: 'SELL', valueCr: 3, client: 'Domestic MF' }),
    ],
  },
};

assert.deepEqual(recentDealWindow(artifact, 3), {
  dates: ['2026-12-10', '2026-12-14', '2026-12-15'],
  from: '2026-12-10',
  to: '2026-12-15',
}, 'window picks the latest distinct sessions');

const fiiBuy = selectNamedDeals(artifact, 'fii', 'buy', 3);
assert.equal(fiiBuy.window.from, '2026-12-10');
assert.equal(fiiBuy.deals.length, 2, 'old deal outside the five-session window is excluded');
assert.equal(fiiBuy.deals[0].client, 'Large FII', 'sorted by date desc then value desc');
assert.equal(fiiBuy.totalCount, 2);
assert.equal(fiiBuy.totalValueCr, 30);

const fiiSell = selectNamedDeals(artifact, 'fii', 'sell', 3);
assert.equal(fiiSell.deals.length, 1);
assert.equal(fiiSell.deals[0].symbol, 'XYZ');

const diiBuy = selectNamedDeals(artifact, 'dii', 'buy', 3);
assert.equal(diiBuy.totalCount, 1);
assert.equal(diiBuy.totalValueCr, 12);
assert.equal(diiBuy.deals[0].client, 'Domestic MF');

const empty = selectNamedDeals(null, 'fii', 'buy');
assert.equal(empty.deals.length, 0);
assert.equal(empty.totalValueCr, 0);

// ---- pagination: every deal is reachable --------------------------------

const allRows = Array.from({ length: 19 }, (_, index) => index + 1);
const firstPage = pageDeals(allRows, 1, 8);
assert.deepEqual(firstPage.rows, [1, 2, 3, 4, 5, 6, 7, 8]);
assert.equal(firstPage.pageCount, 3);
assert.equal(firstPage.from, 1);
assert.equal(firstPage.to, 8);

const lastPage = pageDeals(allRows, 3, 8);
assert.deepEqual(lastPage.rows, [17, 18, 19]);
assert.equal(lastPage.from, 17);
assert.equal(lastPage.to, 19);

const clamped = pageDeals(allRows, 99, 8);
assert.equal(clamped.page, 3, 'page number clamps to the last page');
assert.deepEqual(clamped.rows, [17, 18, 19]);

const noRows = pageDeals([], 1, 8);
assert.equal(noRows.pageCount, 1);
assert.equal(noRows.from, 0);
assert.equal(noRows.to, 0);

console.log('institutional-deals: ok');
