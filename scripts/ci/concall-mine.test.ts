import assert from 'node:assert/strict';
import {
  deckSlice,
  isFilingError,
  isUsableSummary,
  loosenSlides,
  matchNews,
  mineProse,
  mineRating,
  parseAnnouncements,
  parseConcallLinks,
  quarterlyResultDoc,
  sectionsFromMined,
  selectConcallDocs,
  priceReaction,
  transcriptSlice,
} from './concall-mine.ts';

const transcript = `
October 28, 2026
Sub: Transcript of the earnings call conducted after the Meeting of the Board of directors on October 16, 2026.
Salil Parekh
Thank you for joining us. Revenue growth for the quarter was 2% and large deals were $3 bn. Operating margin was stable at 21%.
Based on the quarter, our revenue growth guidance is 2% to 4% in constant currency. We will continue working on productivity.
Jayesh Sanghrajka
As you look forward we will have impact from compensation increases. That will have a headwind. We will see pricing intensity as a headwind and we will continue the cost program to offset as much as possible.
Demand is softer and discretionary spending is lower than we expected. The deal pipeline is healthy and includes mega deals in new markets.
Analyst One
Could you help us understand why the margin fell this quarter and what the guidance cut really means for next year?
Salil Parekh
We will now open the floor for questions.
`;

const mined = mineProse(transcript);
assert.equal(mined.eventDate, '2026-10-16', `event date parsed as ${mined.eventDate}`);
assert.ok(mined.summary.length > 40, 'summary empty');
assert.ok(mined.highlights.length >= 3, 'too few highlights');
assert.ok(mined.highlights.every((h) => !h.includes('?')), 'a question leaked into highlights');
assert.ok(
  mined.swot.willDo.some((s) => /guidance|we will/i.test(s)),
  `willDo missing guidance: ${JSON.stringify(mined.swot.willDo)}`,
);
assert.ok(
  mined.swot.willEndure.some((s) => /headwind/i.test(s) && /offset|continue/i.test(s)),
  `willEndure missing the response: ${JSON.stringify(mined.swot.willEndure)}`,
);
assert.ok(
  mined.swot.weaknesses.some((s) => /softer|lower than/i.test(s)),
  `weaknesses missing: ${JSON.stringify(mined.swot.weaknesses)}`,
);
assert.ok(mined.tone === 'cautious' || mined.tone === 'mixed', `tone ${mined.tone}`);

const intro = mineProse(
  'Today, we will be covering the results for the quarter ended 30th September 2026. We expect this to take around 15 minutes, leaving us approximately 45 minutes for questions. Revenue growth was 4% and we will continue to invest in the core brands. Operating margin was stable at 23%.',
);
assert.ok(!/covering the results|15 minutes/i.test(intro.summary), intro.summary);
assert.ok(/margin|invest/i.test(intro.summary), intro.summary);

// NHPC-style call: operator/script boilerplate must not become the summary,
// and the read should surface financial, outlook and risk sections.
const nhpc = mineProse(`
NHPC Limited Sub: Transcript of the conference call held on Thursday, November 05, 2026 with respect to financial results for the quarter ended on September 30, 2026.
Moderator
Should you need assistance during the conference call, please signal an operator by pressing "*" then "0" on your touch-tone phone.
On behalf of Elara Securities, we welcome you all for the Q2 FY'27 conference call of NHPC. We will begin the call with a brief overview by the management followed by a Q&A session.
CMD
Good afternoon everyone. For Q2, generation increased 17% to 13,935 MUs and revenue rose 33% to INR 4,482 crore with PAT up 52% to INR 1,549 crore year on year.
H1 PAT rose 27% to INR 2,645 crore, helped by Subansiri Lower commissioning and stronger Parbati-II generation through the quarter.
We expect consolidated capex of INR 14,300 crore in FY2027 and Subansiri Lower will complete its final unit by June 2027 at the full 2,000 MW project size.
Solar project commissioning has been delayed by grid connectivity constraints and Kamle remains subject to environmental clearances and land acquisition.
`);
assert.ok(!/operator|welcome|assistance|begin the call/i.test(nhpc.summary), `boilerplate in summary: ${nhpc.summary}`);
assert.equal(nhpc.eventDate, '2026-11-05', `call date, not quarter-end: ${nhpc.eventDate}`);
assert.ok(
  nhpc.highlights.every((h) => !/operator|welcome you all|touch-tone/i.test(h)),
  `boilerplate in highlights: ${JSON.stringify(nhpc.highlights)}`,
);
assert.ok(
  nhpc.financials.some((s) => /PAT/.test(s) && /1,549|52%/.test(s)),
  `financials missing the PAT line: ${JSON.stringify(nhpc.financials)}`,
);
assert.ok(
  nhpc.outlook.some((s) => /capex|14,300/i.test(s)),
  `outlook missing capex: ${JSON.stringify(nhpc.outlook)}`,
);
assert.ok(
  nhpc.risks.some((s) => /delay|clearance/i.test(s)),
  `risks missing delay/clearance: ${JSON.stringify(nhpc.risks)}`,
);
assert.equal(
  isUsableSummary('Should you need assistance during the conference call, please signal an operator by pressing "*" then "0" on your touch-tone phone. On behalf of Elara Securities, we welcome you all.'),
  false,
  'operator-script summaries are not usable',
);

const rating = mineRating(
  'CRISIL has reaffirmed its CRISIL AAA stable rating on the long-term bank facilities of the company. The outlook remains stable on the back of a strong liquidity position.',
);
assert.equal(rating.action, 'affirmed');
assert.ok(/AAA/.test(rating.summary));

const html = `
<div class="documents concalls flex-column">
  <li class="flex">
    <div class="nowrap">Oct 2026</div>
    <a class="button-chip" href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=abc.pdf" title="Raw Transcript">Transcript</a>
  </li>
  <li class="flex">
    <div class="nowrap">Jul 2026</div>
    <a class="button-chip" href="https://www.bseindia.com/x.pdf" title="Raw Transcript">Transcript</a>
  </li>
  <li class="flex">
    <div class="nowrap">Apr 2026</div>
    <a class="button-chip" href="https://www.bseindia.com/apr.pdf" title="Raw Transcript">Transcript</a>
  </li>
</div>
<h3>Announcements</h3>
<ul>
  <li><a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=ann.pdf">Board outcome on buyback
    <div class="ink-600"><time datetime="2026-10-16T18:00:00+05:30">16 Oct</time></div>
  </a></li>
</ul>
<div class="documents annual-reports">
`;
const reader = `
### Announcements

*   [Board outcome on buyback 16 Oct](https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=ann.pdf)
*   [Annual Report 2026](https://www.bseindia.com/xml-data/corpfiling/AttachHis/ar.pdf)

### Credit ratings

*   [Rating update 26 Jun from crisil](https://www.crisil.com/mnt/winshare/Ratings/RatingList/RatingDocs/Example.html)

*   Oct 2026

[Transcript](https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=abc.pdf "Raw Transcript")
*   Jul 2026

[Transcript](https://www.bseindia.com/x.pdf "Raw Transcript")
*   Apr 2026

[Transcript](https://www.bseindia.com/apr.pdf "Raw Transcript")
`;
const readCalls = parseConcallLinks(reader);
assert.equal(readCalls.length, 3);
assert.equal(readCalls[0].period, 'Oct 2026');
assert.ok(readCalls[0].url.endsWith('abc.pdf'));
const readAnns = parseAnnouncements(reader);
assert.equal(readAnns.length, 1);
assert.equal(readAnns[0].date, '2026-10-16');
assert.ok(/buyback/i.test(readAnns[0].title));

const pptOnly = `
<div class="documents concalls flex-column">
  <ul>
    <li class="flex">
      <div class="nowrap">Aug 2026</div>
      <div class="button-chip">Transcript</div>
      <div class="button-chip">AI Summary</div>
      <a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=trent-ppt.pdf" class="button-chip" target="_blank">PPT</a>
    </li>
    <li class="flex">
      <div class="nowrap">Apr 2026</div>
      <div class="button-chip">Transcript</div>
      <a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=trent-apr.pdf" class="button-chip">PPT</a>
      <a href="https://cdn.example/call.mp3" class="button-chip">REC</a>
    </li>
  </ul>
</div>
<h3>Announcements</h3>
<ul>
  <li><a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=meet.pdf">Announcement under Regulation 30 (LODR)-Analyst / Investor Meet</a></li>
</ul>
`;
const pptDocs = selectConcallDocs(pptOnly);
assert.equal(pptDocs.length, 2, 'a concall row with no transcript file still has the presentation');
assert.equal(pptDocs[0].kind, 'ppt');
assert.ok(pptDocs[0].url.includes('trent-ppt.pdf'));
assert.equal(pptDocs[0].period, 'Aug 2026');
assert.ok(!pptDocs.some((d) => d.url.endsWith('.mp3')));

const both = `
<div class="documents concalls flex-column">
  <li class="flex">
    <div class="nowrap">Nov 2026</div>
    <a class="button-chip" href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=raw.pdf" title="Raw Transcript">Transcript</a>
    <a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=slides.pdf" class="button-chip">PPT</a>
  </li>
</div>
`;
const preferred = selectConcallDocs(both);
assert.equal(preferred.length, 1);
assert.equal(preferred[0].kind, 'transcript');
assert.ok(preferred[0].url.includes('raw.pdf'));

const filed = `
<div class="documents concalls flex-column">
  <li class="flex">
    <div class="nowrap">Oct 2026</div>
    <div class="button-chip">Transcript</div>
    <a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=slides-only.pdf" class="button-chip">PPT</a>
  </li>
</div>
<h3>Announcements</h3>
<ul>
  <li><a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=other.pdf">Newspaper Publication
    <div class="ink-600"><time datetime="2026-11-14">14 Nov</time></div>
  </a></li>
  <li><a href="https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=transcript.pdf">Announcement under Regulation 30 (LODR)-Earnings Call Transcript
    <div class="ink-600"><time datetime="2026-11-02">2 Nov</time></div>
  </a></li>
</ul>
`;
const fromFiling = selectConcallDocs(filed);
assert.equal(fromFiling[0].kind, 'transcript');
assert.ok(fromFiling[0].url.includes('transcript.pdf'));
assert.equal(fromFiling[0].period, 'Nov 2026');
assert.ok(fromFiling.some((d) => d.kind === 'ppt' && d.url.includes('slides-only.pdf')), 'presentation stays available when the transcript file is only a cover');

assert.equal(isFilingError('If you provide content to customers through CloudFront, Request ID: abc'), true);
assert.equal(isFilingError('Operating margin for the quarter was 24%.'), false);
assert.equal(isUsableSummary('Transcript for Earnings Conference Call. Moderator: Ladies and gentlemen, welcome. Operating margin was 24%.'), false);
assert.equal(isUsableSummary('The domestic industry recorded volume growth of 39% year-on-year during the quarter.'), true);
assert.ok(loosenSlides('Margin 9.3%7.8% Revenue from operationsOp. EBIT').includes('9.3% 7.8%'));
assert.ok(loosenSlides('Margin 9.3%7.8% Revenue from operationsOp. EBIT').includes('operations Op'));

const calls = parseConcallLinks(html);
assert.equal(calls.length, 3);
assert.equal(calls[2].period, 'Apr 2026');
assert.equal(calls[0].period, 'Oct 2026');
assert.ok(calls[0].url.includes('abc.pdf'));
const anns = parseAnnouncements(html);
assert.equal(anns.length, 1);
assert.equal(anns[0].date, '2026-10-16');
assert.ok(/buyback/i.test(anns[0].title));

const stock = [
  { day: '2026-10-15', c: 100 },
  { day: '2026-10-16', c: 104 },
  { day: '2026-10-17', c: 103 },
  { day: '2026-10-20', c: 106 },
  { day: '2026-10-21', c: 108 },
  { day: '2026-10-22', c: 110 },
];
const nifty = stock.map((b, i) => ({ day: b.day, c: 100 + i }));
const px = priceReaction(stock, nifty, '2026-10-16');
assert.equal(px.return1d, 4);
assert.equal(px.priceBefore, 100);
assert.equal(px.priceAfter, 104);
assert.ok(px.return5d != null && px.return5d > 4);
assert.ok(px.excess1d != null && px.excess1d < px.return1d);

const hits = matchNews(
  mined.summary + ' guidance margin pipeline',
  [
    { title: 'Infosys narrows revenue guidance after softer quarter', source: 'Mint', url: 'https://news.example/a', publishedAt: '2026-10-17T04:00:00Z' },
    { title: 'Cricket world cup final draws record viewers', source: 'Wire', url: 'https://news.example/b', publishedAt: '2026-10-17T04:00:00Z' },
  ],
  '2026-10-16',
  ['infosys'],
);
assert.equal(hits.length, 1);
assert.equal(hits[0].aroundFiling, true);
assert.ok(/guidance|softer|pipeline/.test(hits[0].overlap));

const slice = transcriptSlice(transcript);
assert.ok(/guidance/i.test(slice), 'transcript slice dropped the guidance');
assert.ok(!slice.includes('?'), 'a question leaked into the transcript slice');

// Structured section cards for Screener-mined calls (same shape as StockAnalysis).
const sections = sectionsFromMined(mined);
assert.ok(sections.some((section) => section.heading === 'Executive summary'));
assert.ok(sections.some((section) => /Financial highlights|Outlook and guidance/.test(section.heading)));
assert.ok(sections.every((section) => section.points.every((p) => p.length >= 8 && !p.includes('?'))));

// Slide decks: glued label/value runs get spaces back, number-bearing clauses survive.
const slides = deckSlice('Revenue16,199 croreGrowth 12%YoY Margin25%PAT2,043 crore PAT growth 21%YoY', 400);
assert.match(slides, /16,199/);
assert.match(slides, /Margin 25%/);

// A quarterly-results filing replaces a missing Transcript row; transcripts never do.
assert.equal(
  quarterlyResultDoc([
    { title: 'Board Meeting Outcome', url: 'https://www.bseindia.com/outcome.pdf', date: '2026-11-03' },
    { title: 'Financial Results For The Quarter And Half Year Ended 30 September 2026', url: 'https://www.bseindia.com/results.pdf', date: '2026-11-03' },
  ])?.url,
  'https://www.bseindia.com/results.pdf',
);
assert.equal(
  quarterlyResultDoc([{ title: 'Earnings Call Transcript', url: 'https://www.bseindia.com/t.pdf', date: '2026-11-03' }]),
  null,
);

// Announcement rows keep Screener's one-line note after the timestamp.
const annNote = parseAnnouncements(
  '<h3>Announcements</h3><ul><li><a href="https://www.bseindia.com/ann.pdf">Press Release\n<div class="ink-600 smaller"><time datetime="2026-11-27">27 Nov</time> - Lupin gets U.S. FDA approval.</div></a></li></ul><div class="documents annual-reports">',
);
assert.equal(annNote[0]?.summary, 'Lupin gets U.S. FDA approval.');
assert.equal(annNote[0]?.date, '2026-11-27');

console.log('concall-mine: ok');
