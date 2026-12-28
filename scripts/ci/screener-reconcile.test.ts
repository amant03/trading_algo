import assert from 'node:assert/strict';
import { applyScreenerRatios } from './screener-reconcile.ts';
import type { MgmtAnalysis } from './management.ts';

const analysis = {
  stocks: {
    TCS: {
      symbol: 'TCS',
      price: 2546,
      metrics: { pe: 17.85, roe: 45.6, roce: 35.3, pb: 8.49 } as Record<string, number | null>,
      screener: undefined as { asOf: string; source: string } | undefined,
    },
  },
};

const shareholding = {
  data: {
    TCS: {
      asOf: 'Sep 2026',
      ratios: {
        pe: 16.9,
        bookValue: 329,
        dividendYield: 2.51,
        roce: 63,
        roe: 51.8,
        high: 3350,
        low: 1976.8,
      },
    },
  },
};

const result = applyScreenerRatios(analysis, shareholding, 'https://www.screener.in/company/TCS/consolidated/');
assert.equal(result.updated, 1);
assert.equal(analysis.stocks.TCS.metrics?.pe, 16.9);
assert.equal(analysis.stocks.TCS.metrics?.roe, 51.8);
assert.equal(analysis.stocks.TCS.metrics?.roce, 63);
assert.equal(analysis.stocks.TCS.metrics?.bookValue, 329);
assert.equal(analysis.stocks.TCS.metrics?.pb, Math.round((2546 / 329) * 100) / 100);
assert.equal(analysis.stocks.TCS.screener?.asOf, 'Sep 2026');

// Promoter/FII holdings come from the Screener shareholding row (the same
// artifact the shareholding panel renders). Yahoo insiders is a proxy and is
// 0/missing for names like Lupin — Screener must win or the peer table
// shows a fabricated 0% while the pattern panel shows the real figure.
const lupinAnalysis = {
  stocks: {
    LUPIN: {
      symbol: 'LUPIN',
      price: 2100,
      metrics: { pe: 15.8, promoterHolding: 0, fiiHolding: 0 } as Record<string, number | null>,
      opinion: { risks: ['Promoter holding only 1%', 'Elevated leverage (D/E 2.50)'] },
      screener: undefined as { asOf: string; source: string } | undefined,
    },
    HDFCBANK: {
      symbol: 'HDFCBANK',
      price: 900,
      metrics: { pe: 20, promoterHolding: 1, fiiHolding: 5 } as Record<string, number | null>,
      opinion: { risks: ['Promoter holding only 1%'] },
      screener: undefined as { asOf: string; source: string } | undefined,
    },
    BAJAJHLDNG: {
      symbol: 'BAJAJHLDNG',
      price: 11078,
      metrics: { pe: 14.4, promoterHolding: 1, fiiHolding: 18 } as Record<string, number | null>,
      opinion: { risks: ['Promoter holding only 1%'] },
      screener: undefined as { asOf: string; source: string } | undefined,
    },
  },
};
const lupinShareholding = {
  data: {
    LUPIN: { asOf: 'Sep 2026', promoter: 46.84, fii: 23.28, ratios: null },
    HDFCBANK: { asOf: 'Sep 2026', promoter: null, fii: 14.5, ratios: null },
    // Bajaj Holdings: Yahoo insiders said 1%, the shareholding pattern says 51.46%.
    BAJAJHLDNG: { asOf: 'Sep 2026', promoter: 51.46, fii: 9.57, ratios: null },
  },
};
const lupinResult = applyScreenerRatios(lupinAnalysis, lupinShareholding);
assert.equal(lupinResult.updated, 3, 'holding-only rows still count as updated');
assert.equal(lupinAnalysis.stocks.LUPIN.metrics?.promoterHolding, 46.84, 'Lupin promoter comes from Screener, not Yahoo 0');
assert.equal(lupinAnalysis.stocks.LUPIN.metrics?.fiiHolding, 23.28);
assert.equal(lupinAnalysis.stocks.HDFCBANK.metrics?.promoterHolding, null, 'genuine zero promoter becomes null, never a fabricated 0%');
assert.equal(lupinAnalysis.stocks.HDFCBANK.metrics?.fiiHolding, 14.5);

// The opinion risk line follows the reconciled figure, not the proxy it was built from.
assert.deepEqual(lupinAnalysis.stocks.LUPIN.opinion?.risks, ['Elevated leverage (D/E 2.50)'], 'stale promoter risk removed at 46.84%');
assert.deepEqual(lupinAnalysis.stocks.HDFCBANK.opinion?.risks, [], 'promoter risk removed when promoter is null');
assert.deepEqual(lupinAnalysis.stocks.BAJAJHLDNG.opinion?.risks, [], 'BAJAJHLDNG risk removed at 51.46%');

// A genuinely low promoter holding gets the risk line exactly once.
const lowAnalysis = {
  stocks: {
    XYZ: {
      symbol: 'XYZ',
      price: 100,
      metrics: { pe: 10, promoterHolding: 1, fiiHolding: 5 } as Record<string, number | null>,
      opinion: { risks: [] as string[] },
      screener: undefined as { asOf: string; source: string } | undefined,
    },
  },
};
applyScreenerRatios(lowAnalysis, { data: { XYZ: { asOf: 'Sep 2026', promoter: 12.4, fii: 30, ratios: null } } });
assert.deepEqual(lowAnalysis.stocks.XYZ.opinion?.risks, ['Promoter holding only 12%']);
applyScreenerRatios(lowAnalysis, { data: { XYZ: { asOf: 'Dec 2026', promoter: 12.4, fii: 30, ratios: null } } });
assert.deepEqual(lowAnalysis.stocks.XYZ.opinion?.risks, ['Promoter holding only 12%'], 'risk line is not duplicated on re-run');

// The management panel's promoter check and score follow the reconciled
// pattern too, not the stale Yahoo 1% carried in older analysis.json builds.
const mgmtAnalysis = {
  stocks: {
    POWERGRID: {
      symbol: 'POWERGRID',
      price: 262,
      metrics: { promoterHolding: 1, fiiHolding: 1 } as Record<string, number | null>,
      management: {
        score: 78,
        grade: 'A',
        thesis: 'Management appears clean: no material litigation in public news, aligned promoter holdings.',
        founders: [],
        checks: [
          { key: 'no-litigation', label: 'No criminal/civil/regulatory action found in public news (45-day window)', severity: 'good' },
          { key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' },
        ],
        cases: [],
        updatedAt: '2026-12-05T07:47:18.679Z',
      } as MgmtAnalysis,
      screener: undefined as { asOf: string; source: string } | undefined,
    },
  },
};
applyScreenerRatios(mgmtAnalysis, { data: { POWERGRID: { asOf: 'Sep 2026', promoter: 51.34, fii: 24.03, ratios: null } } });
assert.equal(mgmtAnalysis.stocks.POWERGRID.metrics?.promoterHolding, 51.34);
assert.equal(mgmtAnalysis.stocks.POWERGRID.management?.checks[1]?.label, 'Promoter holding 51.34% — majority skin in the game');
assert.equal(mgmtAnalysis.stocks.POWERGRID.management?.score, 90);
assert.equal(mgmtAnalysis.stocks.POWERGRID.management?.grade, 'A+');

// A symbol with no shareholding row must never keep a Yahoo-proxy 1% figure:
// HINDCOPPER was absent from shareholding.json (only 290 rows published) so
// the old Yahoo insiders proxy shipped as "Promoter holding just 1% — weak
// insider alignment", contradicting the NSE filing's 60.14%. Clear both the
// metric and every sentence/check derived from it until a row is collected.
const missingRowAnalysis = {
  stocks: {
    HINDCOPPER: {
      symbol: 'HINDCOPPER',
      price: 532,
      metrics: { pe: 25.4, promoterHolding: 1, fiiHolding: 0 } as Record<string, number | null>,
      opinion: { risks: ['Promoter holding only 1%', 'Elevated leverage (D/E 2.50)'] },
      management: {
        score: 78,
        grade: 'A',
        thesis: 'Management appears clean: no material litigation in public news, aligned promoter holdings.',
        founders: [],
        checks: [
          { key: 'no-litigation', label: 'No criminal/civil/regulatory action found in public news (45-day window)', severity: 'good' },
          { key: 'promoter', label: 'Promoter holding just 1% — weak insider alignment', severity: 'warn' },
        ],
        cases: [],
        updatedAt: '2026-12-05T07:47:18.679Z',
      } as MgmtAnalysis,
      screener: undefined as { asOf: string; source: string } | undefined,
    },
  },
};
const cleared = applyScreenerRatios(missingRowAnalysis, { data: {} });
assert.equal(cleared.updated, 1, 'clearing a legacy proxy counts as a reconciliation update');
assert.equal(missingRowAnalysis.stocks.HINDCOPPER.metrics?.promoterHolding, null);
assert.equal(missingRowAnalysis.stocks.HINDCOPPER.metrics?.fiiHolding, null);
assert.deepEqual(missingRowAnalysis.stocks.HINDCOPPER.opinion?.risks, ['Elevated leverage (D/E 2.50)']);
assert.deepEqual(
  missingRowAnalysis.stocks.HINDCOPPER.management?.checks.map((c) => c.key),
  ['no-litigation'],
  'stale weak-alignment check removed until the pattern arrives',
);
assert.equal(missingRowAnalysis.stocks.HINDCOPPER.management?.score, 84, 'stale -6 penalty restored');
assert.equal(applyScreenerRatios(missingRowAnalysis, { data: {} }).updated, 0, 'idempotent on re-run');

console.log('screener-reconcile: ok');
