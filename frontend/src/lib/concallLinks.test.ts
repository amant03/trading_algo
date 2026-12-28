import assert from 'node:assert/strict';
import {
  concallPeriodKey,
  findResultsFiling,
  isThirdPartyConcallUrl,
  officialLink,
  resolveCallLinks,
  resolveImpactLink,
} from './concallLinks.ts';

assert.equal(concallPeriodKey('Oct 2026'), '2026-10');
assert.equal(concallPeriodKey('October 2026'), '2026-10');
assert.equal(concallPeriodKey('2026-10-17'), '2026-10');
assert.equal(concallPeriodKey('Q2 FY27'), null);

assert.equal(isThirdPartyConcallUrl('https://stockanalysis.com/quote/nse/HDFCBANK/transcripts/707721/'), true);
assert.equal(isThirdPartyConcallUrl('https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=x.pdf'), false);
assert.equal(officialLink('https://stockanalysis.com/filings/NSE:HDFCBANK/3845178/'), null);
assert.equal(
  officialLink('https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=x.pdf'),
  'https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=x.pdf',
);

const docs = {
  concalls: [
    {
      period: 'Oct 2026',
      transcript: 'https://www.bseindia.com/official-transcript.pdf',
      ppt: 'https://company.example/q2-presentation.pdf',
      rec: 'https://youtube.example/rec',
      aiSummaryUrl: null,
    },
  ],
  announcements: {
    recent: [
      { title: 'Financial Results for the quarter ended September 30, 2026', url: 'https://www.bseindia.com/results.pdf', date: '2026-10-17' },
    ],
    important: [],
  },
};

const saCall = {
  period: 'Oct 2026',
  eventDate: '2026-10-17',
  url: 'https://stockanalysis.com/quote/nse/HDFCBANK/transcripts/707721-q2-26-27/',
  slidesUrl: 'https://stockanalysis.com/filings/NSE:HDFCBANK/3845178/',
  reportUrl: 'https://stockanalysis.com/filings/NSE:HDFCBANK/3845177/',
  origin: 'stockanalysis',
  kind: 'transcript',
};
const links = resolveCallLinks(saCall, docs);
assert.equal(links.transcript, 'https://www.bseindia.com/official-transcript.pdf');
assert.equal(links.slides, 'https://company.example/q2-presentation.pdf');
assert.equal(links.rec, 'https://youtube.example/rec');
assert.equal(links.report, 'https://www.bseindia.com/results.pdf');
for (const value of Object.values(links)) {
  if (value) assert.notEqual(new URL(value).hostname, 'stockanalysis.com', 'no third-party URL survives');
}

// Without official docs, third-party URLs are dropped rather than shown.
const bare = resolveCallLinks(saCall, null);
assert.equal(bare.transcript, null);
assert.equal(bare.slides, null);
assert.equal(bare.report, null);

// An official stored transcript still wins when it exists.
const screenerCall = {
  period: 'Jan 2025',
  eventDate: '2025-01-18',
  url: 'https://www.bseindia.com/jan.pdf',
  origin: 'screener',
  kind: 'transcript',
};
assert.equal(resolveCallLinks(screenerCall, null).transcript, 'https://www.bseindia.com/jan.pdf');

// Report announcement matching uses the date window.
assert.equal(
  findResultsFiling(saCall, docs),
  'https://www.bseindia.com/results.pdf',
);
assert.equal(findResultsFiling({ ...saCall, eventDate: '2026-01-17' }, docs), null);

// Impact rows that stored a third-party URL resolve to the official transcript.
assert.equal(
  resolveImpactLink(saCall.url, '2026-10-17', docs, [saCall]),
  'https://www.bseindia.com/official-transcript.pdf',
);

console.log('concallLinks.test: all assertions passed');
