import assert from 'node:assert/strict';
import {
  auditScoreInputs,
  concallRatingRecord,
  confidenceOf,
  hasUsableCreditRating,
  mergeCreditRatings,
  normalizeRatingItems,
  ratingRecordFromApi,
  type CreditRatingsFile,
} from './score-inputs.ts';

const stocks = {
  AUBANK: {
    symbol: 'AUBANK',
    metrics: { debtToEquity: null, currentRatio: null, promoterHolding: 22 },
    verdict: { score: 76 },
    management: { score: 78 },
  },
  HIGH: {
    symbol: 'HIGH',
    metrics: { debtToEquity: 0.1, promoterHolding: 50 },
    verdict: { score: 90 },
    management: { score: 90 },
  },
  NOINPUT: {
    symbol: 'NOINPUT',
    metrics: { debtToEquity: null, currentRatio: null, promoterHolding: null },
    verdict: { score: 55 },
    management: null,
  },
};

const baseAudit = auditScoreInputs({
  analysis: { stocks },
  tech: { rows: [{ symbol: 'AUBANK', techScore: 70 }, { symbol: 'HIGH', techScore: 80 }] },
  sectorAnalysis: {
    sectors: [{ slug: 'private-banks', rotationScore: 30 }, { slug: 'industrials', rotationScore: 40 }],
    symbolSectors: { AUBANK: 'private-banks', HIGH: 'industrials' },
  },
  creditRatings: null,
});
assert.equal(baseAudit.total, 3);
assert.equal(baseAudit.credit.covered, 1, 'only HIGH has a balance-sheet proxy');
assert.equal(baseAudit.credit.missing, 2);
assert.deepEqual(baseAudit.credit.missingSymbols, ['AUBANK', 'NOINPUT']);
assert.equal(baseAudit.sector.covered, 2);
assert.deepEqual(baseAudit.sector.missingSymbols, ['NOINPUT'], 'AUBANK has a sector basket mapping');
assert.deepEqual(baseAudit.missingBoth, ['NOINPUT']);
assert.equal(baseAudit.technical.covered, 2);

const ratings: CreditRatingsFile = {
  generatedAt: '2026-12-30T00:00:00Z',
  source: 'test',
  method: 'test',
  ratings: {
    AUBANK: {
      checkedAt: '2026-12-30T00:00:00Z',
      source: 'test',
      confidence: 'high',
      score: 0.5,
      items: [{ agency: 'CARE', rating: 'AA', outlook: 'Positive', action: 'Reaffirmed', sentiment: 'positive', date: '30 Nov', url: '', note: '' }],
    },
  },
};
const filledAudit = auditScoreInputs({
  analysis: { stocks },
  tech: { rows: [{ symbol: 'AUBANK', techScore: 70 }, { symbol: 'HIGH', techScore: 80 }] },
  sectorAnalysis: {
    sectors: [{ slug: 'private-banks', rotationScore: 30 }, { slug: 'industrials', rotationScore: 40 }],
    symbolSectors: { AUBANK: 'private-banks', HIGH: 'industrials' },
  },
  creditRatings: ratings,
});
assert.equal(filledAudit.credit.covered, 2);
assert.equal(filledAudit.credit.agency, 1);
assert.equal(filledAudit.credit.balanceSheet, 1);
assert.deepEqual(filledAudit.credit.missingSymbols, ['NOINPUT']);

// API normalisation keeps graded/action rows and derives missing sentiment.
const items = normalizeRatingItems([
  { agency: 'CARE', rating: 'AA', outlook: 'Positive', action: 'Reaffirmed', sentiment: 'positive', url: 'https://x' },
  { agency: 'CRISIL', rating: null, outlook: null, action: 'Assigned' },
  { agency: 'BOGUS' },
  null,
]);
assert.equal(items.length, 2);
assert.equal(items[1]?.sentiment, 'neutral');
assert.equal(confidenceOf(items), 'high');

const record = ratingRecordFromApi({
  symbol: 'AUBANK',
  score: 0.5,
  items: [{ agency: 'CARE', rating: 'AA', outlook: 'Positive', action: 'Reaffirmed', sentiment: 'positive' }],
});
assert.equal(record.score, 0.5);
assert.equal(record.confidence, 'high');
assert.equal(hasUsableCreditRating(record), true);
assert.throws(() => ratingRecordFromApi({ error: 'company page unavailable' }), /ratings endpoint error/);
const emptyRecord = ratingRecordFromApi({ symbol: 'X', score: 0, items: [] });
assert.equal(emptyRecord.confidence, 'none');
assert.equal(hasUsableCreditRating(emptyRecord), false);

const fallback = concallRatingRecord(
  {
    rating: {
      label: 'CARE rating',
      url: 'https://www.careratings.com/upload/CompanyFiles/PR/x.pdf',
      date: '30 Nov',
      action: 'affirmed',
      summary: 'CARE Ratings has reaffirmed the CARE AA/Positive rating.',
    },
  },
  'AUBANK',
  '2026-12-30T00:00:00Z',
);
assert.equal(fallback?.items[0]?.agency, 'CARE');
assert.equal(fallback?.items[0]?.rating, 'AA');
assert.equal(fallback?.items[0]?.outlook, 'Positive');
assert.equal(fallback?.confidence, 'high');
assert.equal(concallRatingRecord({ rating: null }, 'X', '2026-12-30T00:00:00Z'), null);

const merged = mergeCreditRatings(ratings, { HIGH: record }, '2026-12-31T00:00:00Z');
assert.ok(merged.ratings.AUBANK, 'existing symbols survive a merge');
assert.ok(merged.ratings.HIGH, 'new symbol added');
assert.equal(merged.generatedAt, '2026-12-31T00:00:00Z');

const { validateDocument } = await import('./validate-artifacts.ts');
assert.equal(validateDocument('credit-ratings.json', merged).length, 0, 'published artifact passes the release validator');
const badScore = structuredClone(merged) as unknown as { ratings: Record<string, { score: number }> };
badScore.ratings.HIGH.score = 4;
assert.ok(validateDocument('credit-ratings.json', badScore).length > 0, 'out-of-range sentiment score fails validation');

console.log('score-inputs: ok');
