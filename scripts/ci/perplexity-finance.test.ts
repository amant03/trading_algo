import assert from 'node:assert/strict';
import { mergeMovements, parseKeyIssues, parseMovements } from './perplexity-finance.ts';

const issues = parseKeyIssues({
  controversial_issues: [
    {
      issue: 'Valuation relative to growth',
      positive_view: { description: 'Consensus is Buy and revenue growth is strong.', citation_ids: [0, 1] },
      negative_view: { description: 'PEG is 3.3 and the stock is expensive.', citation_ids: [1, 2] },
    },
    {
      issue: 'Leverage',
      positive_view: { description: 'Profit growth can absorb interest costs.', citation_ids: [0] },
      negative_view: { description: 'Debt to equity is 2.19.', citation_ids: [1] },
    },
  ],
  citations: [
    { id: 0, title: 'Economic Times', url: 'https://economictimes.indiatimes.com/a', date: '2026-12-09' },
    { id: 1, title: 'MarketsMojo', url: 'https://marketsmojo.com/b', date: '2026-12-04' },
    { id: 2, title: 'Screener', url: 'https://screener.in/c', date: '2026-12-01' },
  ],
});

assert.equal(issues.length, 2);
assert.equal(issues[0].issue, 'Valuation relative to growth');
assert(issues[0].positive.includes('Consensus'));
assert(issues[0].negative.includes('PEG'));
assert.deepEqual(
  issues[0].sources.map((source) => source.url),
  ['https://economictimes.indiatimes.com/a', 'https://marketsmojo.com/b', 'https://screener.in/c'],
);

const movements = parseMovements([
  {
    last_modified: '2026-12-09T17:03:01+05:30',
    description: 'Shares closed lower after a brokerage note and weak utilities.',
    price: 485.35,
    price_movement: -1.201,
    after_hours_price_movement: null,
    sources: [
      { title: 'ET', url: 'https://economictimes.indiatimes.com/a' },
      { title: 'BS', url: 'https://business-standard.com/b' },
    ],
  },
  { description: '' },
]);

assert.equal(movements.length, 1);
assert.equal(movements[0].price, 485.35);
assert.equal(movements[0].changePct, -1.201);
assert.equal(movements[0].sources.length, 2);

const many = Array.from({ length: 6 }, (_, index) => ({
  last_modified: `2026-12-0${index + 1}T10:00:00+05:30`,
  description: `Movement ${index + 1}`,
  price: 100 + index,
  price_movement: index % 2 ? -1 : 1,
}));
assert.equal(parseMovements(many).length, 6, 'all timeline movements are kept, not only three');

// Full-length narratives are kept whole (the page shows 600-1000 chars).
const longDescription = `Shares moved on a brokerage note. ${'Details followed with price, volume and sector context. '.repeat(12)}`.trim();
const long = parseMovements([
  {
    last_modified: '2026-12-14T17:25:00+05:30',
    description: longDescription,
    price: 212.2,
    price_movement: 1.5457,
    sources: Array.from({ length: 5 }, (_, index) => ({
      title: `Source ${index + 1}`,
      url: `https://example.com/story-${index + 1}`,
    })),
  },
]);
assert.equal(long.length, 1);
assert.equal(long[0].description.length, longDescription.length, 'timeline text is not truncated to 360 chars');
assert.equal(long[0].sources.length, 5, 'all timeline sources are kept');

// Entries that only carry source_urls still expose their links.
const urlOnly = parseMovements([
  {
    description: 'Moved on results.',
    price: 100,
    price_movement: 2,
    source_urls: ['https://example.com/a', 'https://example.com/b'],
  },
]);
assert.deepEqual(
  urlOnly[0].sources.map((source) => source.url),
  ['https://example.com/a', 'https://example.com/b'],
);

// A wrapped payload is unwrapped instead of reading as empty.
const wrapped = parseMovements({ entries: [{ description: 'Wrapped entry.', price: 1 }] });
assert.equal(wrapped.length, 1, 'wrapped timeline payload is accepted');

// A refresh that no longer returns older timeline entries must keep the full
// saved history instead of dropping what Perplexity removed.
const archived = mergeMovements(
  [
    {
      date: '2026-12-09T17:03:01+05:30',
      description: 'Old entry still useful.',
      price: 485,
      changePct: -1,
      afterHoursChangePct: null,
      sources: [],
    },
    {
      date: '2026-12-01T16:00:00+05:30',
      description: 'Older entry removed upstream.',
      price: 470,
      changePct: 2,
      afterHoursChangePct: null,
      sources: [],
    },
  ],
  [
    {
      date: '2026-12-14T17:25:00+05:30',
      description: 'Fresh entry.',
      price: 500,
      changePct: 3,
      afterHoursChangePct: null,
      sources: [],
    },
    {
      date: '2026-12-09T17:03:01+05:30',
      description: 'Old entry updated with the same day.',
      price: 486,
      changePct: -0.8,
      afterHoursChangePct: null,
      sources: [],
    },
  ],
);
assert.equal(archived.length, 3, 'history survives a refresh that drops old entries');
assert.equal(archived[0].description, 'Fresh entry.');
assert.equal(archived[1].description, 'Old entry updated with the same day.');
assert.equal(archived[2].description, 'Older entry removed upstream.');
assert.equal(mergeMovements(archived, []).length, 3, 'an empty timeline response keeps the archive');

assert.deepEqual(parseKeyIssues(null), []);
assert.deepEqual(parseMovements({}), []);
assert.deepEqual(parseMovements(null), []);

console.log('perplexity-finance: ok');
