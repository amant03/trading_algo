import assert from 'node:assert/strict';
import {
  agencyOf,
  aggregateSentiment,
  parseRatingDocument,
  sentimentOf,
} from './credit-ratings.ts';

assert.equal(agencyOf('https://www.icra.in/Rationale/ShowRationaleReport/?Id=145545'), 'ICRA');
assert.equal(agencyOf('https://www.careratings.com/upload/CompanyFiles/PR/2026.pdf'), 'CARE');
assert.equal(agencyOf('https://www.crisil.com/mnt/winshare/Ratings/RatingList/RatingDocs/X.html'), 'CRISIL');
assert.equal(agencyOf('https://www.indiaratings.co.in/pressrelease/85163'), 'India Ratings');

const crisil = parseRatingDocument(
  'CRISIL',
  'Rating Rationale. Crisil AAA/Stable. The outlook remains stable. Total bank facilities rated Crisil AAA/Stable.',
  'Rating update',
  'https://example.test/crisil',
  '30 Sep',
);
assert.equal(crisil.rating, 'AAA');
assert.equal(crisil.outlook, 'Stable');
assert.equal(crisil.sentiment, 'neutral');

const care = parseRatingDocument(
  'CARE',
  'CARE Ratings has downgraded the long-term rating to CARE AA+/Negative from CARE AAA/Stable.',
  'Rating update',
  'https://example.test/care',
  '12 Oct',
);
assert.equal(care.rating, 'AA+');
assert.equal(care.outlook, 'Negative');
assert.equal(care.action, 'Downgraded');
assert.equal(care.sentiment, 'negative');

const icra = parseRatingDocument(
  'ICRA',
  'ICRA Limited has reaffirmed the ratings for the bank facilities of the company.',
  'Ratings reaffirmed and assigned to enhanced limits for bank loans',
  'https://example.test/icra',
  '20 Aug',
);
assert.equal(icra.rating, null);
assert.equal(icra.action, 'Reaffirmed');
assert.equal(icra.sentiment, 'neutral');

const upgrade = parseRatingDocument(
  'CRISIL',
  'Crisil AA+/Positive. The agency upgraded the rating from AA/Stable.',
  'Rating update',
  'https://example.test/up',
);
assert.equal(upgrade.action, 'Upgraded');
assert.equal(upgrade.sentiment, 'positive');

assert.equal(sentimentOf('Assigned', 'Rating Watch Negative'), 'negative');
assert.equal(sentimentOf(null, 'Positive'), 'positive');
assert.equal(sentimentOf(null, 'Stable'), 'neutral');
assert.equal(
  aggregateSentiment([
    { agency: 'A', rating: 'AAA', outlook: 'Stable', action: 'Reaffirmed', sentiment: 'neutral', date: null, url: '', note: '' },
    { agency: 'B', rating: 'AA+', outlook: 'Negative', action: 'Downgraded', sentiment: 'negative', date: null, url: '', note: '' },
  ]),
  -0.5,
);

console.log('credit-ratings: ok');
