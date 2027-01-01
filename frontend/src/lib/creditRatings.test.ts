import assert from 'node:assert/strict';
import { creditFromRating, pickCreditRatings, type CreditRatingsFile } from './creditRatings';

assert.equal(creditFromRating(null), null);
assert.equal(creditFromRating({ score: 0, items: [] }), null);

const positive = creditFromRating({
  score: 0.5,
  items: [
    { agency: 'CARE', rating: 'AA', outlook: 'Positive', action: 'Reaffirmed' },
    { agency: 'CRISIL', rating: null, outlook: null, action: 'Assigned' },
  ],
});
assert.equal(positive?.score, 75);
assert.match(positive?.note ?? '', /CARE AA · Positive/);
assert.doesNotMatch(positive?.note ?? '', /CRISIL/, 'facility-only update does not clutter the note when a graded item exists');

const neutral = creditFromRating({
  score: 0,
  items: [{ agency: 'ICRA', rating: 'AAA', outlook: 'Stable', action: 'Reaffirmed' }],
});
assert.equal(neutral?.score, 50);

const negative = creditFromRating({
  score: -1,
  items: [{ agency: 'CARE', rating: 'A+', outlook: 'Negative', action: 'Downgraded' }],
});
assert.equal(negative?.score, 0);

const actionOnly = creditFromRating({
  score: 0,
  items: [{ agency: 'CRISIL', rating: null, outlook: null, action: 'Assigned' }],
});
assert.equal(actionOnly?.score, 50);
assert.match(actionOnly?.note ?? '', /CRISIL Assigned/);

const older = {
  generatedAt: '2026-12-20T00:00:00Z',
  ratings: { AUBANK: { score: 0.5, items: [{ agency: 'CARE', rating: 'AA', outlook: 'Positive' }] } },
} as CreditRatingsFile;
const newer = {
  generatedAt: '2026-12-30T00:00:00Z',
  ratings: { AUBANK: { score: 0.5, items: [{ agency: 'CARE', rating: 'AA', outlook: 'Positive' }] } },
} as CreditRatingsFile;
const empty = { generatedAt: '2026-12-31T00:00:00Z', ratings: {} } as CreditRatingsFile;
assert.equal(pickCreditRatings([null, older, empty, newer]), newer, 'freshest non-empty artifact wins');
assert.equal(pickCreditRatings([null, undefined, empty]), null);

console.log('creditRatings: ok');
