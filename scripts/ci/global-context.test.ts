import assert from 'node:assert/strict';
import { buildHeadlines, buildUncertainty, type RawHeadline } from './global-context.ts';

const start = 1_790_000_000;
const ts = Array.from({ length: 80 }, (_, index) => start + index * 86_400);
const rising = Array.from({ length: 80 }, (_, index) => 10 + index * 0.25);
const flat = Array.from({ length: 80 }, () => 100);

const uncertainty = buildUncertainty({
  '^VIX': { timestamp: ts, close: rising },
  '^INDIAVIX': { timestamp: ts, close: flat },
  'INR=X': { timestamp: ts, close: flat },
  'BZ=F': { timestamp: ts, close: flat },
  '^NSEI': { timestamp: ts, close: flat },
});
assert.equal(uncertainty.components.length, 5);
assert.equal(uncertainty.score, 100);
assert.equal(uncertainty.label, 'Extreme');
assert.equal(uncertainty.components[0].key, 'vix');
assert.equal(uncertainty.components[0].value, 29.75);
assert.equal(uncertainty.asOf, '2026-12-09');

const empty = buildUncertainty({});
assert.equal(empty.score, 50);
assert.deepEqual(empty.components, []);

const raw: RawHeadline[] = [
  {
    title: 'Nomura, Goldman Sachs, JPMorgan set Nifty targets for 2027. How much upside do they see?',
    source: 'The Economic Times',
    url: 'https://example.test/1',
    publishedAt: 'Tue, 08 Dec 2026 05:28:18 GMT',
  },
  {
    title: 'Nomura, Goldman Sachs, JPMorgan set Nifty targets for 2027. How much upside do they see?',
    source: 'The Economic Times',
    url: 'https://example.test/1-dup',
    publishedAt: 'Tue, 08 Dec 2026 05:28:18 GMT',
  },
  {
    title: 'Goldman Sachs sees copper at $15,400 in 2027, JP Morgan expects prices to fall',
    source: 'CNBC TV18',
    url: 'https://example.test/2',
    publishedAt: 'Thu, 10 Dec 2026 05:17:42 GMT',
  },
  {
    title: 'More RBI rate hikes on the cards? Goldman Sachs, Morgan Stanley see further tightening',
    source: 'Gulf News',
    url: 'https://example.test/3',
    publishedAt: 'Sat, 05 Dec 2026 16:35:08 GMT',
  },
  {
    title: 'Indian Startup IPO Tracker 2026',
    source: 'Inc42',
    url: 'https://example.test/4',
    publishedAt: 'Wed, 09 Dec 2026 05:00:00 GMT',
  },
  {
    title: 'Indian stocks set for modest 2027 gains as macro support fades, Nomura says',
    source: 'Reuters',
    url: 'https://example.test/5',
    publishedAt: 'Mon, 07 Dec 2026 06:23:00 GMT',
  },
];

const headlines = buildHeadlines(raw);
assert.equal(headlines.length, 3);
assert.equal(headlines[0].url, 'https://example.test/1');
assert.deepEqual(headlines[0].institutions, ['Goldman Sachs', 'JPMorgan', 'Nomura']);
assert.equal(headlines[0].horizon, 'both');
assert.ok(headlines.some((headline) => headline.url === 'https://example.test/5' && headline.horizon === 'long'));
assert.ok(!headlines.some((headline) => headline.url === 'https://example.test/2'));
assert.ok(!headlines.some((headline) => headline.url === 'https://example.test/4'));

console.log('global-context: ok');
