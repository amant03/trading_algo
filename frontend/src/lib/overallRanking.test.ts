import assert from 'node:assert/strict';
import { buildOverallBreakdown, buildOverallRanking } from './overallRanking.ts';
import { technicalRatingFromRow } from './ratings.ts';
import type { StockAnalysis } from '../types.ts';
import type { TechRow } from './lenses.ts';
import type { SectorAnalysis } from './sectorAnalysis.ts';

const analysis = (symbol: string, score: number, extra: Record<string, unknown> = {}) => ({
  symbol,
  name: `${symbol} Ltd`,
  sector: 'Industrials',
  price: 100,
  verdict: { score, rating: 'Hold', grade: 'B' },
  screens: {},
  metrics: {},
  management: null,
  ...extra,
}) as unknown as StockAnalysis;

const tech = (symbol: string, techScore: number): TechRow => ({
  symbol,
  name: `${symbol} Ltd`,
  sector: 'Industrials',
  price: 100,
  changePct: 1,
  techScore,
}) as TechRow;

const sectorAnalysis = {
  sectors: [{ slug: 'industrials', rotationScore: 40 }],
  symbolSectors: { HIGH: 'industrials' },
} as unknown as SectorAnalysis;

const rows = buildOverallRanking({
  fundamentals: {
    HIGH: analysis('HIGH', 90, {
      metrics: { debtToEquity: 0.1 },
      management: { score: 90, grade: 'A' },
    }),
    LOW: analysis('LOW', 30),
    MID: analysis('MID', 60),
  },
  techRows: [tech('HIGH', 80), tech('LOW', 20), tech('MID', 60)],
  sectorAnalysis,
  newsBySymbol: { HIGH: [{ title: 'Profit jumps on strong demand' }] },
});

assert.equal(rows.length, 3, 'every stock with a score is ranked');
assert.deepEqual(rows.map((r) => r.symbol), ['HIGH', 'MID', 'LOW'], 'sorted by descending overall score');
assert.equal(rows[0].overall, 84, 'insights weights and missing-input reweighting apply');
assert.equal(rows[0].sectorScore, 70, 'sector rotation maps to 50 + rotation / 2');
assert.equal(rows[0].credit, 70, 'credit uses the balance-sheet fallback');
assert.equal(rows.find((r) => r.symbol === 'LOW')?.overall, 26);
assert.equal(buildOverallRanking({
  fundamentals: {},
  techRows: [],
  sectorAnalysis: null,
  newsBySymbol: {},
}).length, 0);

const enriched = buildOverallRanking({
  fundamentals: {
    AMP: analysis('AMP', 60, {
      name: 'A &amp; B Ltd',
      sector: 'Metals &amp; Mining',
      marketCap: 123000000000,
    }),
    FALLBACK: analysis('FALLBACK', 50, { marketCap: null }),
  },
  techRows: [],
  sectorAnalysis: null,
  newsBySymbol: {},
  marketCapBySymbol: { FALLBACK: 45600000000 },
});
assert.equal(enriched.find((r) => r.symbol === 'AMP')?.name, 'A & B Ltd', 'company names decode HTML entities');
assert.equal(enriched.find((r) => r.symbol === 'AMP')?.sector, 'Metals & Mining', 'sectors decode HTML entities');
assert.equal(enriched.find((r) => r.symbol === 'AMP')?.marketCap, 123000000000, 'market cap comes from the analysis');
assert.equal(enriched.find((r) => r.symbol === 'FALLBACK')?.marketCap, 45600000000, 'universe market cap fills a missing analysis value');

// The stock Insights page uses the same breakdown as the ranking row, so the
// number cannot change when the user opens a stock from the table.
const HIGH_ANALYSIS = analysis('HIGH', 90, {
  metrics: { debtToEquity: 0.1 },
  management: { score: 90, grade: 'A' },
});
const HIGH_TECH = tech('HIGH', 80);
const HIGH_NEWS = { HIGH: [{ title: 'Profit jumps on strong demand' }] };
const breakdown = buildOverallBreakdown({
  symbol: 'HIGH',
  analysis: HIGH_ANALYSIS,
  techRow: HIGH_TECH as TechRow,
  sectorAnalysis,
  newsArticles: HIGH_NEWS.HIGH,
});
assert.equal(breakdown.overall, rows[0].overall, 'stock breakdown overall matches the ranking row');
assert.equal(breakdown.technical, rows[0].technical, 'stock breakdown technical matches the ranking row');
assert.equal(breakdown.fundamental, rows[0].fundamental);
assert.equal(breakdown.credit, rows[0].credit);
assert.equal(breakdown.news, rows[0].news);
assert.equal(breakdown.guidance, rows[0].guidance);
assert.equal(breakdown.sectorScore, rows[0].sectorScore);

const noTech = buildOverallBreakdown({
  symbol: 'LOW',
  analysis: analysis('LOW', 30),
  techRow: null,
  sectorAnalysis,
  newsArticles: [],
});
assert.equal(noTech.technical, null, 'a symbol with no published technical row does not invent a score');
assert.equal(noTech.overall, 30, 'missing technical weight is redistributed, not replaced by a local chart score');
const withChartFallback = buildOverallBreakdown({
  symbol: 'BSE',
  analysis: analysis('BSE', 40),
  techRow: null,
  sectorAnalysis: null,
  newsArticles: [],
  fallbackTechnicalScore: 60,
});
assert.equal(withChartFallback.technical, 60, 'a stock page with chart history can fill its short-term score when the scan row is missing');

const rated = technicalRatingFromRow({
  symbol: 'HIGH',
  techScore: 82,
  rating: 'Strong Buy',
  buy: 17,
  neutral: 9,
  sell: 0,
  points: [
    { group: 'oscillator', label: 'RSI (14)', value: '64.3', signal: 'Neutral' },
    { group: 'ma', label: 'SMA (200)', value: '6,973.71', signal: 'Buy' },
  ],
} as TechRow);
assert.equal(rated.label, 'Strong buy');
assert.equal(rated.buy, 17);
assert.equal(rated.oscillators[0]?.signal, 'neutral');
assert.equal(rated.movingAverages[0]?.signal, 'buy');
assert(Math.abs(rated.score - 0.64) < 1e-9);

// Published agency ratings take precedence over the balance-sheet proxy for
// the credit input, and flow identically into the ranking row.
const agencyRatings = {
  AUBANK: {
    score: 0.5,
    confidence: 'high' as const,
    items: [
      { agency: 'CARE', rating: 'AA', outlook: 'Positive', action: 'Reaffirmed' },
      { agency: 'CRISIL', rating: null, outlook: null, action: 'Assigned' },
    ],
  },
};
const aubank = analysis('AUBANK', 76, {
  metrics: { debtToEquity: null, currentRatio: null },
  management: { score: 78, grade: 'A' },
});
const bankBreakdown = buildOverallBreakdown({
  symbol: 'AUBANK',
  analysis: aubank,
  techRow: tech('AUBANK', 70),
  sectorAnalysis: {
    sectors: [{ slug: 'private-banks', rotationScore: 30 }],
    symbolSectors: { AUBANK: 'private-banks' },
  } as unknown as SectorAnalysis,
  newsArticles: [],
  creditRating: agencyRatings.AUBANK,
});
assert.equal(bankBreakdown.credit, 75, 'positive agency rating maps to 50 + 0.5 * 50');
assert.match(bankBreakdown.creditNote, /CARE AA · Positive/);
const bankRanking = buildOverallRanking({
  fundamentals: { AUBANK: aubank },
  techRows: [tech('AUBANK', 70)],
  sectorAnalysis: {
    sectors: [{ slug: 'private-banks', rotationScore: 30 }],
    symbolSectors: { AUBANK: 'private-banks' },
  } as unknown as SectorAnalysis,
  newsBySymbol: {},
  creditRatings: agencyRatings,
});
assert.equal(bankRanking[0]?.credit, bankBreakdown.credit, 'ranking and stock page use the same agency credit score');
assert.equal(bankRanking[0]?.overall, bankBreakdown.overall);

console.log('overall-ranking: ok');
