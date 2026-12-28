import assert from 'node:assert/strict';
import { mergeCalls, mergeConcallEntries, normalizeConcallEntry, type ConcallBriefLike } from './concall-merge.ts';

const saCall: ConcallBriefLike = {
  period: 'Oct 2026',
  url: 'https://stockanalysis.com/quote/nse/RELIANCE/transcripts/707594-q2-26-27/',
  eventDate: '2026-10-30',
  summary: 'Record quarterly consolidated EBITDA of INR 62,409 crore, up 24% YoY, and PAT up 34%.',
  highlights: ['Revenue increased 28% YoY'],
  sections: [
    { heading: 'Executive summary', points: ['Record EBITDA'] },
    { heading: 'Financial highlights', points: ['Revenue up 28%'] },
  ],
  origin: 'stockanalysis',
  source: 'stockanalysis',
  saId: '707594',
  quarter: 'Q2 FY27',
  tone: 'confident',
  swot: { willDo: ['Capex guidance'], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
};

const screenerCall: ConcallBriefLike = {
  period: 'Nov 2026',
  url: 'https://www.bseindia.com/transcript.pdf',
  eventDate: '2026-10-30',
  summary: 'EBITDA margin improved, showed a fairly healthy margin expansion over almost 200 basis points.',
  highlights: ['EBITDA margin improved'],
  origin: 'screener',
  tone: 'mixed',
  swot: { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
};

// Same quarter from two sources: richer StockAnalysis read wins, Screener links kept.
const merged = mergeCalls([screenerCall], [saCall]);
assert.equal(merged.length, 1, 'same-quarter calls from two sources collapse to one');
assert.equal(merged[0].origin, 'stockanalysis', 'StockAnalysis read wins over Screener extract');
assert.equal(merged[0].quarter, 'Q2 FY27');
assert.ok(merged[0].sections?.length === 2);
assert.equal(merged[0].officialUrl, 'https://www.bseindia.com/transcript.pdf', 'official transcript preserved when summary feed wins');

// Third-party filing links never replace official slides/report links.
const saWithLinks = { ...saCall, slidesUrl: 'https://stockanalysis.com/filings/NSE:X/1/', reportUrl: 'https://stockanalysis.com/filings/NSE:X/2/' };
const screenerWithPpt = { ...screenerCall, pptUrl: 'https://www.bseindia.com/ppt.pdf' };
const cleaned = mergeCalls([screenerWithPpt], [saWithLinks]);
assert.equal(cleaned[0].slidesUrl, null, 'stockanalysis slides link dropped when no official slide exists');
assert.equal(cleaned[0].reportUrl, null, 'stockanalysis report link dropped');
assert.equal(cleaned[0].pptUrl, 'https://www.bseindia.com/ppt.pdf', 'official companion PPT kept');

// Different quarters stay separate and sort newest-first.
const olderScreener = { ...screenerCall, period: 'Jul 2026', eventDate: '2026-07-18', url: 'https://www.bseindia.com/older.pdf' };
const both = mergeCalls([saCall], [olderScreener]);
assert.equal(both.length, 2);
assert.equal(both[0].quarter, 'Q2 FY27');

// Entry merge keeps annual/rating metadata and preserves SA calls when a
// Screener pass brings only its own call.
const prev = {
  symbol: 'RELIANCE',
  name: 'Reliance Industries Ltd',
  checkedAt: '2026-12-01T00:00:00.000Z',
  readAt: '2026-12-01T00:00:00.000Z',
  engineVersion: 9,
  calls: [saCall],
  latest: saCall,
  prior: null,
  annual: { label: 'Annual Report 2026' },
  rating: { label: 'ICRA rating' },
  announcements: [{ title: 'Outcome of board meeting' }],
  impacts: [],
  newsMatches: [],
  transcriptUrl: null,
};
const next = {
  symbol: 'RELIANCE',
  name: 'Reliance Industries Ltd',
  checkedAt: '2026-12-02T00:00:00.000Z',
  readAt: null,
  engineVersion: 9,
  calls: [{ ...screenerCall, period: 'Jan 2026', eventDate: '2026-01-17', url: 'https://www.bseindia.com/jan.pdf' }],
  latest: null,
  prior: null,
  annual: null,
  rating: null,
  announcements: [],
  impacts: [],
  newsMatches: [],
  transcriptUrl: null,
};
const entry = mergeConcallEntries(prev, next);
assert.equal(entry.calls?.length, 2, 'calls from both passes are unioned');
assert.equal(entry.calls?.[0].origin, 'stockanalysis', 'StockAnalysis call stays newest');
assert.equal(entry.origin, 'stockanalysis', 'entry origin remembers StockAnalysis');
assert.ok(entry.annual, 'annual report metadata survives a Screener pass');
assert.ok(entry.rating, 'rating metadata survives a Screener pass');

// OpenRouter fallback outranks a bare Screener extract for the same quarter.
const aiCall: ConcallBriefLike = {
  ...saCall,
  origin: 'openrouter',
  source: 'openrouter',
  sourceLabel: 'OpenRouter summary (openai/gpt-4o-mini)',
  sections: [{ heading: 'Executive summary', points: ['OpenRouter summary bullet'] }],
  saId: null,
  url: 'https://www.bseindia.com/transcript.pdf',
  sourceUrl: null,
};
const aiMerged = mergeCalls([screenerCall], [aiCall]);
assert.equal(aiMerged.length, 1);
assert.equal(aiMerged[0].origin, 'openrouter', 'OpenRouter summary wins over Screener extract');

// A call with no summary (placeholder from a failed PDF read) must never be
// `latest` — this blocked every concalls cache publish (JPL.latest.summary).
const placeholder = { ...screenerCall, url: 'https://www.bseindia.com/placeholder.pdf', summary: '' };
const normalized = normalizeConcallEntry({
  symbol: 'JPL',
  name: 'Jindal Poly Films',
  latest: placeholder,
  prior: saCall,
  calls: [placeholder, saCall],
});
assert.equal(normalized.latest?.url, saCall.url, 'latest skips empty summaries');
assert.equal(normalized.calls?.length, 2, 'placeholder stays in calls for its document link');
const emptyOnly = normalizeConcallEntry({ symbol: 'JPL', latest: placeholder, prior: null, calls: [placeholder] });
assert.equal(emptyOnly.latest, null, 'no usable summary → latest null, validator passes');
assert.equal(emptyOnly.prior, null);
const mergedEmpty = mergeConcallEntries({ symbol: 'JPL', calls: [placeholder], latest: placeholder }, { symbol: 'JPL' });
assert.equal(mergedEmpty.latest, null, 'merge never promotes an empty placeholder to latest');

// A Screener pass that only found unreadable links (blank summaries) must
// yield latest = null, never a blank-summary call that fails validation.
const blank = {
  ...screenerCall,
  url: 'https://www.bseindia.com/unreadable.pdf',
  summary: '',
  highlights: [],
};
const blankEntry = mergeConcallEntries(null, {
  symbol: 'NEWCO',
  name: 'New Co',
  checkedAt: '2026-12-28T00:00:00.000Z',
  readAt: null,
  engineVersion: 9,
  calls: [blank],
  latest: null,
  prior: null,
  annual: null,
  rating: null,
  announcements: [],
  impacts: [],
  newsMatches: [],
  transcriptUrl: blank.url,
});
assert.equal(blankEntry.latest, null, 'blank calls must not become the latest read');
assert.equal(blankEntry.calls?.length, 1, 'the unreadable link stays in the call list');

// An existing valid read keeps its latest when a later pass finds only blanks.
const kept = mergeConcallEntries(prev, {
  ...next,
  calls: [blank],
  latest: null,
});
assert.equal(kept.latest?.url, saCall.url, 'a valid published latest survives a blank pass');

const { validateDocument } = await import('./validate-artifacts.ts');
assert.deepEqual(
  validateDocument('concalls.json', {
    generatedAt: '2026-12-28T00:00:00.000Z',
    data: { NEWCO: blankEntry },
  }).filter((issue) => issue.severity === 'error'),
  [],
  'a blank-only entry passes artifact validation',
);

console.log('concall-merge.test: all assertions passed');
