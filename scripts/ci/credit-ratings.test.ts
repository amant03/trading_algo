import assert from 'node:assert/strict';
import {
  absorbRating,
  agencyOf,
  aggregateSentiment,
  parseRatingDocument,
  ratingSatisfied,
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

const bracketed = parseRatingDocument(
  'ICRA',
  '[ICRA]AAA (Stable); reaffirmed. The outlook remains stable.',
  'Ratings reaffirmed',
  'https://www.icra.in/Rationale/ShowRationaleReport/?Id=1',
);
assert.equal(bracketed.rating, 'AAA');
assert.equal(bracketed.outlook, 'Stable');
assert.equal(bracketed.action, 'Reaffirmed');

// India Ratings press releases say "has affirmed" and write IND AA+/Stable.
const indRa = parseRatingDocument(
  'India Ratings',
  'India Ratings and Research (Ind-Ra) has affirmed the rating on the company NCDs as IND AA+/Stable. Details of Instruments Rating Action Affirmed.',
  'Rating update',
  'https://www.indiaratings.co.in/pressrelease/81861',
);
assert.equal(indRa.rating, 'AA+');
assert.equal(indRa.outlook, 'Stable');
assert.equal(indRa.action, 'Affirmed');
assert.equal(indRa.sentiment, 'neutral');

const splitLine = parseRatingDocument(
  'CRISIL',
  'Crisil AAA. The outlook remains stable on the back of liquidity.',
  'Rating update',
  'https://example.test/split',
);
assert.equal(splitLine.rating, 'AAA');
assert.equal(splitLine.outlook, 'Stable');

const facilityOnly = parseRatingDocument(
  'CRISIL',
  'This Credit Bulletin updates bank-wise facility details. For other sections please refer to the previous Rating Rationale.',
  'Rating update',
  'https://example.test/facility',
);
assert.equal(facilityOnly.rating, null);
assert.equal(facilityOnly.outlook, null);
assert.equal(ratingSatisfied(facilityOnly), false);

const filled = absorbRating(facilityOnly, bracketed);
assert.equal(filled?.rating, 'AAA');
assert.equal(filled?.outlook, 'Stable');
assert.equal(ratingSatisfied(filled), true);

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
