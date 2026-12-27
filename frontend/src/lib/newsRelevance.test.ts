// Regression: Bajaj Finance headlines were landing in Bajaj Auto's news
// bucket because relevance meant "any name token present". A stock's news
// must be about that company (symbol phrase or every core token) or a
// same-sector peer — never another sector's company or a generic roundup.
import {
  articleKind,
  filterRelevantNews,
  isStockArticleTitle,
  mergeNewsFeeds,
  type NewsIdentityInput,
} from './newsRelevance.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const instruments: NewsIdentityInput[] = [
  { symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto Limited', sector: 'Automobile' },
  { symbol: 'BAJFINANCE', name: 'Bajaj Finance Limited', sector: 'Financial Services' },
  { symbol: 'EICHERMOT', name: 'Eicher Motors Limited', sector: 'Automobile' },
  { symbol: 'TVSMOTOR', name: 'TVS Motor Company Limited', sector: 'Automobile' },
  { symbol: 'M&M', name: 'Mahindra & Mahindra Limited', sector: 'Automobile' },
  { symbol: 'M&MFIN', name: 'Mahindra & Mahindra Financial Services Limited', sector: 'Financial Services' },
  { symbol: 'GRASIM', name: 'Grasim Industries Limited', sector: 'Cement' },
];

const auto = instruments[0];
const others = instruments.slice(1);

// The exact leaks from the bug report.
assert(
  articleKind('Bajaj Finance Share Price - Live NSE: BAJFINANCE Stock Price & Chart - Upstox', auto, others) === null,
  'Bajaj Finance must not count as Bajaj Auto news',
);
assert(articleKind('Bajaj Finance gold loan book triples in 3 years', auto, others) === null, 'gold-loan (finance) story is not auto news');
assert(articleKind('Consistent gainers: 9 Nifty stocks that have risen every year since 2022', auto, others) === null, 'generic roundup is not stock news');
assert(articleKind('Closing Bell: Benchmarks recover from early selling pressure', auto, others) === null, 'market recap is not stock news');
assert(articleKind('Gold loan book triples in 3 years, but falling gold prices are threatening borrowing', auto, others) === null, 'no company named, no match');

// Genuine Bajaj Auto news.
assert(
  articleKind('Hero MotoCorp, TVS Motor, Bajaj Auto shares fall up to 5% on stricter two-wheeler norms', auto, others) === 'stock',
  'multi-stock headline naming Bajaj Auto is stock news',
);
assert(
  articleKind('TVS Motor targets 40% overseas volumes by 2030, sees Bajaj Auto as ally in global push', auto, others) === 'stock',
  'symbol phrase in a peer headline is still this stock\'s news',
);
assert(articleKind('Bajaj Auto launches new Pulsar model', auto, others) === 'stock', 'both core tokens present');

// Sector peer news is allowed, other-sector peers are not.
assert(articleKind('EICHERMOT Share Price Today - Eicher Motors on NSE/BSE', auto, others) === 'sector', 'same-sector peer is sector news');
assert(articleKind('Mahindra & Mahindra Financial Services raises lending rates', auto, others) === null, 'M&M Financial is a different sector');

// M&M identity: symbol phrase and the single-core-token trap.
const mm = instruments[4];
assert(articleKind('M&M launches new electric SUV', mm, instruments.filter((i) => i.symbol !== 'M&M')) === 'stock', 'M&M symbol phrase');
assert(articleKind('Mahindra & Mahindra launches new electric SUV', mm, instruments.filter((i) => i.symbol !== 'M&M')) === 'stock', 'full company name');
assert(
  articleKind('Mahindra Lifespaces launches new housing project', { symbol: 'M&M', name: 'Mahindra & Mahindra Limited', sector: 'Automobile' }, [
    { symbol: 'MAHLIFE', name: 'Mahindra Lifespaces Developers Limited', sector: 'Realty' },
  ]) === null,
  'a different-sector company sharing the Mahindra token is not M&M news',
);

// Generator-facing strict check (no peer context).
assert(isStockArticleTitle('Bajaj Finance Share Price', 'BAJAJ-AUTO', 'Bajaj Auto Limited') === false, 'generator: finance headline rejected for auto');
assert(isStockArticleTitle('Bajaj Auto shares rally after strong sales', 'BAJAJ-AUTO', 'Bajaj Auto Limited') === true, 'generator: auto headline accepted');
assert(isStockArticleTitle('Grasim Industries shares gain after results', 'GRASIM', 'Grasim Industries Limited') === true, 'generator: symbol token accepted');

// filterRelevantNews: dedupe + newest first + sector kept.
const rows = [
  { title: 'Bajaj Finance Share Price - Live NSE', publishedAt: '2026-12-13T10:00:00Z' },
  { title: 'Eicher Motors sees strong demand', publishedAt: '2026-12-12T10:00:00Z' },
  { title: 'Bajaj Auto shares rally after strong sales', publishedAt: '2026-12-14T10:00:00Z' },
  { title: 'Bajaj Auto shares rally after strong sales', publishedAt: '2026-12-14T11:00:00Z' },
  { title: 'Closing Bell: Benchmarks recover', publishedAt: '2026-12-14T12:00:00Z' },
];
const kept = filterRelevantNews(rows, 'BAJAJ-AUTO', instruments);
assert(kept.length === 2, `expected stock+sector kept (2), got ${kept.length}: ${kept.map((k) => k.title).join(' | ')}`);
assert(kept[0].title.startsWith('Bajaj Auto'), 'newest relevant first');
assert(kept[1].title.startsWith('Eicher'), 'sector peer kept after stock news');

// Regression: before the full universe loads, an instrument list without the
// stock must not wipe its already server-filtered news bucket (Bank of
// Maharashtra / MAHABANK). Filtering resumes once the universe has the name.
const mahabankRows = [
  { title: 'Bank of Maharashtra cyber fraud: RBI seeks details', publishedAt: '2026-12-22T05:11:14Z' },
  { title: 'Banking stocks in focus: Bank of India, Bank of Maharashtra', publishedAt: '2026-12-26T17:13:19Z' },
  { title: 'Bank of Maharashtra cyber fraud: RBI seeks details', publishedAt: '2026-12-22T06:11:14Z' },
];
const beforeUniverse = filterRelevantNews(mahabankRows, 'MAHABANK', []);
assert(beforeUniverse.length === 2, `unknown symbol keeps deduped rows (got ${beforeUniverse.length})`);
assert(beforeUniverse[0].title.startsWith('Banking stocks'), 'unknown symbol rows still newest first');

const mahabankIdentity = [{ symbol: 'MAHABANK', name: 'Bank of Maharashtra', sector: 'Finance' }];
const afterUniverse = filterRelevantNews(mahabankRows, 'MAHABANK', mahabankIdentity);
assert(afterUniverse.length === 2, 'MAHABANK keeps Bank of Maharashtra headlines with full universe');
assert(
  filterRelevantNews([{ title: 'Bajaj Finance gold loan book triples', publishedAt: '2026-12-20T00:00:00Z' }], 'MAHABANK', mahabankIdentity).length === 0,
  'unrelated headline still rejected once the identity is known',
);

// Regression: a two-token company (Bank of Maharashtra) must not lose its
// headlines to a different-sector company that merely shares one generic token
// ("Maharashtra", "Pune") in the full 5k-instrument universe.
const strongSelfRows = [
  { title: 'Bank Of Maharashtra Cyber Fraud: Pune Police Question 30 People', publishedAt: '2026-12-25T16:46:17Z' },
  { title: 'Bank of Maharashtra shares fall 6% after cyber attack', publishedAt: '2026-12-23T10:00:00Z' },
  { title: 'RBI seeks details from Bank of Maharashtra on OTP cyberattack', publishedAt: '2026-12-22T05:11:14Z' },
];
const strongSelfUniverse: NewsIdentityInput[] = [
  { symbol: 'MAHABANK', name: 'Bank of Maharashtra', sector: 'Finance' },
  { symbol: 'MAHACORP', name: 'Maharashtra Corporation Ltd.', sector: 'Producer Manufacturing' },
  { symbol: 'BDI', name: 'B. D. Industries (Pune) Limited', sector: 'Producer Manufacturing' },
  { symbol: 'SBIN', name: 'State Bank of India', sector: 'Finance' },
];
const strongSelfKept = filterRelevantNews(strongSelfRows, 'MAHABANK', strongSelfUniverse);
assert(strongSelfKept.length === 3, `Bank of Maharashtra keeps all headlines (got ${strongSelfKept.length})`);
assert(strongSelfKept[0].title.includes('Cyber Fraud'), 'MAHABANK headlines stay newest first');

// mergeNewsFeeds keeps X/published headlines alongside the larger relay feed.
const merged = mergeNewsFeeds(
  [
    { title: 'Bank of Maharashtra cyber fraud: Pune arrests', publishedAt: '2026-12-27T10:00:00Z', url: 'https://x.com/a/1' },
    { title: 'Bank of Maharashtra shares fall', publishedAt: '2026-12-24T10:00:00Z', url: 'https://x.com/a/2' },
  ],
  [
    { title: 'Bank of Maharashtra cyber fraud: Pune arrests', publishedAt: '2026-12-27T10:00:00Z', url: 'https://news.google.com/dup' },
    { title: 'Old relay story', publishedAt: '2026-12-20T10:00:00Z', url: 'https://news.google.com/old' },
  ],
);
assert(merged.length === 3, `merge dedupes by headline (got ${merged.length})`);
assert(merged[0].url === 'https://x.com/a/1', 'published (X) item wins duplicate and newest is first');
assert(merged.some((a) => a.title === 'Old relay story'), 'relay-only stories are preserved');

console.log('newsRelevance: ok');
