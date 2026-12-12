import assert from 'node:assert/strict';
import {
  breadthScore,
  indexScore,
  marketMood,
  MOOD_WEIGHTS,
  moodOf,
  newsScore,
} from './marketMood.ts';

// A good day: the Nifty is up, most names are advancing, news is mildly positive.
const good = marketMood({
  indexChangePct: 0.8,
  advancers: 75,
  decliners: 52,
  newsPositive: 7,
  newsNegative: 2,
  newsNeutral: 39,
});
assert.equal(good.mood, 'positive');
assert.ok(good.score != null && good.score >= 62, `expected a positive score, got ${good.score}`);
assert.equal(good.factors.length, 3);
assert.equal(good.weightUsed, 1);
assert.equal(
  Math.round(good.factors.reduce((sum, factor) => sum + factor.weight, 0) * 100) / 100,
  1,
);

// A flat day sits at neutral, not at the edges.
const flat = marketMood({
  indexChangePct: 0,
  advancers: 50,
  decliners: 50,
  newsPositive: 3,
  newsNegative: 3,
  newsNeutral: 4,
});
assert.equal(flat.mood, 'mixed');
assert.equal(Math.round(flat.score as number), 50);

// A risk-off day is cautious.
const bad = marketMood({
  indexChangePct: -1.5,
  advancers: 20,
  decliners: 80,
  newsPositive: 1,
  newsNegative: 6,
  newsNeutral: 3,
});
assert.equal(bad.mood, 'cautious');
assert.ok(bad.score != null && bad.score < 34);

// Missing index is dropped and the remaining breadth/news weights are renormalised.
const noIndex = marketMood({
  indexChangePct: null,
  advancers: 70,
  decliners: 30,
  newsPositive: 5,
  newsNegative: 1,
  newsNeutral: 4,
});
assert.equal(noIndex.factors.find((factor) => factor.key === 'index')?.score, null);
assert.ok(noIndex.score != null && noIndex.score > 54, 'breadth and news should still form a read');
assert.ok(noIndex.weightUsed < 1, 'missing index should reduce the weight that was used');

// Nothing usable yet is unknown, never a fake neutral.
const none = marketMood({
  indexChangePct: null,
  advancers: 0,
  decliners: 0,
  newsPositive: 0,
  newsNegative: 0,
});
assert.equal(none.mood, 'unknown');
assert.equal(none.score, null);

// The small pure helpers keep their contract.
assert.equal(indexScore(null), null);
assert.equal(indexScore(0), 50);
assert.ok((indexScore(0.9) as number) > 80);
assert.ok((indexScore(-0.9) as number) < 20);
assert.equal(breadthScore(0, 0), null);
assert.equal(breadthScore(75, 25), 75);
assert.equal(newsScore(0, 0, 10), 50);
assert.ok((newsScore(7, 2, 1) as number) > 50);
assert.ok((newsScore(1, 7, 2) as number) < 50);
assert.equal(moodOf(null), 'unknown');
assert.equal(moodOf(65), 'positive');
assert.equal(moodOf(64.9), 'leaning-positive');
assert.equal(moodOf(56), 'leaning-positive');
assert.equal(moodOf(55.9), 'mixed');
assert.equal(moodOf(44), 'mixed');
assert.equal(moodOf(43.9), 'leaning-cautious');
assert.equal(moodOf(36), 'leaning-cautious');
assert.equal(moodOf(35.9), 'cautious');
assert.equal(moodOf(20), 'cautious');

// The weights are a product decision, not an accident.
assert.equal(MOOD_WEIGHTS.index + MOOD_WEIGHTS.breadth + MOOD_WEIGHTS.news, 1);
