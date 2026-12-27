// Regression: news.ts used to fetch the same first N symbols on every run,
// leaving everything past the cap (e.g. MAHABANK) without Google News forever,
// and accepted RSS rows older than the 7-day window.
import {
  buildNewsUniverse,
  buildScrapeTasks,
  isFreshNews,
  isValidNewsSymbol,
  normalizeNewsTitle,
  rotateSymbols,
} from './news-core.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const symbols = Array.from({ length: 10 }, (_, i) => `S${i}`);

// First batch starts at cursor 0 and advances.
const first = rotateSymbols(symbols, 0, 4);
assert(first.batch.join(',') === 'S0,S1,S2,S3', `first batch: ${first.batch.join(',')}`);
assert(first.nextCursor === 4, `first cursor: ${first.nextCursor}`);

// Following runs continue where the previous one stopped.
const second = rotateSymbols(symbols, first.nextCursor, 4);
assert(second.batch.join(',') === 'S4,S5,S6,S7', `second batch: ${second.batch.join(',')}`);
const third = rotateSymbols(symbols, second.nextCursor, 4);
assert(third.batch.join(',') === 'S8,S9,S0,S1', `third batch wraps: ${third.batch.join(',')}`);

// Every symbol is visited across a full rotation (no starvation).
const seen = new Set<string>();
let cursor = 0;
for (let run = 0; run < 3; run += 1) {
  const step = rotateSymbols(symbols, cursor, 4);
  for (const s of step.batch) seen.add(s);
  cursor = step.nextCursor;
}
assert(seen.size === symbols.length, `all symbols visited, got ${seen.size}`);

// A batch as big as the universe fetches everything and resets.
const full = rotateSymbols(symbols, 7, 50);
assert(full.batch.length === symbols.length, 'full batch covers universe');
assert(full.nextCursor === 0, 'full batch resets cursor');

// Bad/negative/NaN inputs stay safe.
assert(rotateSymbols(symbols, -1, 2).batch.join(',') === 'S9,S0', 'negative cursor wraps');
assert(rotateSymbols([], 5, 10).batch.length === 0, 'empty universe');
assert(rotateSymbols(symbols, Number.NaN, Number.NaN).batch.length === symbols.length, 'NaN falls back to full');

// Recency gate drops stale rows from Google RSS.
const now = Date.parse('2026-12-21T12:00:00Z');
const cutoff = now - 7 * 86_400_000;
assert(isFreshNews('2026-12-21T08:00:00Z', cutoff) === true, 'today is fresh');
assert(isFreshNews('2026-11-11T08:00:00Z', cutoff) === false, 'old article rejected');
assert(isFreshNews('not-a-date', cutoff) === false, 'invalid date rejected');

// Title normalization matches news.ts dedupe semantics.
assert(
  normalizeNewsTitle('Bank of Maharashtra tanks 6% on cyber fraud') ===
    'bankofmaharashtratanks6oncyberfraud',
  'normalize strips punctuation/case',
);

// Full-equity universe: sectors.json + fresh EQ listings, never BSE debt/MFs.
const universe = buildNewsUniverse({
  seed: [{ symbol: 'TCS', name: 'Tata Consultancy Services Ltd' }],
  analysis: { SBIN: { name: 'State Bank of India' } },
  universe: {
    stocks: [
      { symbol: 'MAHABANK', name: 'Bank of Maharashtra', series: 'EQ' },
      { symbol: 'NEWIPO', name: 'New IPO Ltd', series: 'BE' },
      { symbol: '08ABB', name: 'Nippon India Mutual Fund', series: 'B' },
      { symbol: 'DEBTY', name: 'Some Bond', series: 'X' },
      { symbol: 'SECTORX', name: 'Sector Mapped Ltd', series: 'X' },
    ],
  },
  sectors: {
    sectors: {
      MAHABANK: { sector: 'Finance', industry: 'Major Banks' },
      SECTORX: { sector: 'Finance', industry: 'Investment Banks/Brokers' },
      'TESTSYM': { sector: 'Finance', industry: 'Investment Banks/Brokers' },
    },
  },
});
const universeSymbols = [...universe.keys()];
assert(universeSymbols.join(',') === 'MAHABANK,NEWIPO,SBIN,SECTORX,TCS,TESTSYM', `universe symbols: ${universeSymbols.join(',')}`);
assert(universe.get('MAHABANK') === 'Bank of Maharashtra', 'universe keeps the company name');
assert(!universe.has('08ABB') && !universe.has('DEBTY'), 'BSE mutual-fund/debt series excluded');
assert(universe.get('SECTORX') === 'Sector Mapped Ltd', 'sector-mapped code keeps its listing name');
assert(universe.get('TESTSYM') === 'TESTSYM', 'sector-only code falls back to the symbol');
assert(isValidNewsSymbol('M&M') && !isValidNewsSymbol('bad sym'), 'symbol validation');

// Batched scraping: every stock is covered, big caps stay individual, and the
// request count drops from 2/symbol to 2/task.
const scrapeSyms: Array<[string, string]> = [
  ['RELIANCE', 'Reliance Industries Limited'],
  ['MAHABANK', 'Bank of Maharashtra'],
  ['FIVESTAR', 'Five-Star Business Finance Limited'],
  ['ABC', 'ABC'],
  ['DEF', 'Def Ltd'],
  ['GHI', 'Ghi Industries'],
];
const tasks = buildScrapeTasks(scrapeSyms, { individual: new Set(['RELIANCE']), batchSize: 2 });
assert(tasks.length === 4, `expected 1 individual + 3 batches, got ${tasks.length}`);
assert(tasks[0].symbols.length === 1 && tasks[0].symbols[0][0] === 'RELIANCE', 'big cap stays individual');
assert(tasks.every((t) => t.queries.length === 3), 'each task runs normal + legal + X query');
assert(tasks.every((t) => t.queries[2].startsWith('site:x.com (')), 'X query searches x.com publicly');
assert(tasks.flatMap((t) => t.symbols.map((s) => s[0])).length === scrapeSyms.length, 'no symbol dropped');
assert(tasks[1].queries[0].includes('"Bank of Maharashtra" OR "MAHABANK"'), 'batch query includes name and symbol');
assert(tasks[1].queries[0].includes(' OR '), 'batch query ORs companies');
assert(tasks[2].queries[0].includes('"ABC"') && !tasks[2].queries[0].includes('"ABC" OR "ABC"'), 'symbol-only names stay single');
assert(tasks[2].queries[0].includes('"Def Ltd" OR "DEF"'), 'short name gets symbol fallback');
const allTasks = buildScrapeTasks(scrapeSyms, { individual: new Set<string>(), batchSize: 100 });
assert(allTasks.length === 1, 'batch size 100 covers all in one task');

console.log('news-core: ok');
