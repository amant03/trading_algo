import assert from 'node:assert/strict';
import { buildFinologyNote } from '../../frontend/api/macro.ts';

const standard = `
Markdown Content:
## TCS Business Overview & Financial Analysis

Tata Consultancy Services is a global IT services company. It provides consulting, technology and outsourcing services to clients across industries.

### Segment mix

Banking and financial services remain the largest vertical. Retail and manufacturing follow.
`;

const standardNote = buildFinologyNote('TCS', standard);
assert(standardNote, 'standard section should parse');
assert.match(standardNote.html, /Tata Consultancy Services/);
assert.match(standardNote.summaryHtml, /Tata Consultancy Services/);

const seo = `
Markdown Content:
[![Image](https://assets.finology.in/tickerlogo.svg)](https://ticker.finology.in/)

*   [Home](https://ticker.finology.in/)
*   [Market](https://ticker.finology.in/market)
*   [Screener](https://ticker.finology.in/screener)

###### Brief about Multi Commodity Exch

[](https://ticker.finology.in/company/MCX#divCompBrief)

## MCX Share Price, Stock Analysis & Company Profile

Multi Commodity Exchange of India Limited is India's first listed exchange. It provides a platform for commodity derivatives across bullion, energy and metals.

### About Multi Commodity Exchange of India Limited (MCX)

MCX is a commodity derivatives exchange that facilitates online trading, clearing and settlement. It operates under the regulatory framework of SEBI.

### MCX Business Model

Revenue is driven by transaction fees, membership income, data feeds and investment income.

## Frequently Asked Questions (FAQs) about MCX

What is MCX? MCX is an exchange.
`;

const seoNote = buildFinologyNote('MCX', seo);
assert(seoNote, 'company-profile article should parse');
assert.match(seoNote.html, /commodity derivatives/);
assert.doesNotMatch(seoNote.html, /Frequently Asked Questions/);
assert.match(seoNote.summaryHtml, /facilitates online trading/);
assert.doesNotMatch(seoNote.summaryHtml, /Welcome to/);

const bse = `
Markdown Content:
*   [Home](https://ticker.finology.in/)
*   [Market](https://ticker.finology.in/market)

## BSE Share Price, Financials & Company Analysis

BSE Ltd. is India's oldest stock exchange. It provides trading, clearing and listing services to companies and investors.

## Business Model and Operations of BSE

The business is transaction-based, supplemented by listing fees and data services.

## Frequently Asked Questions (FAQs) about BSE

Is BSE listed? Yes.
`;

const bseNote = buildFinologyNote('BSE', bse);
assert(bseNote, 'financials article should parse');
assert.match(bseNote.summaryHtml, /oldest stock exchange/);
assert.doesNotMatch(bseNote.summaryHtml, /Frequently Asked/);

const generic = `
Markdown Content:

Infosys Ltd provides consulting, technology, outsourcing and next-generation digital services. It serves clients in more than 50 countries.

#### Price Summary

...
`;

const genericNote = buildFinologyNote('INFY', generic);
assert(genericNote, 'opening description should parse');
assert.match(genericNote.summaryHtml, /Infosys Ltd provides/);

const empty = `
Markdown Content:
*   [Home](https://ticker.finology.in/)
*   [Market](https://ticker.finology.in/market)
*   [Screener](https://ticker.finology.in/screener)

#### Price Summary

...
`;

assert.equal(buildFinologyNote('PAYTM', empty), null);
assert.equal(buildFinologyNote('PAYTM', ''), null);

console.log('finology-profiles: ok');
