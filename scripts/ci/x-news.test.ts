import assert from 'node:assert/strict';
import {
  buildSymbolIndex,
  cleanHeadline,
  configuredMirrors,
  firstExternalUrl,
  isMarketPost,
  matchSymbolsForText,
  mergeXItems,
  MirrorHealth,
  parseNitterRss,
  parseSyndicationTimeline,
  parseXApiSearch,
  postToArticle,
  rotateMirrors,
  withinWindow,
  X_HANDLES,
} from './x-news.ts';

const NITTER_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss><channel><title>CNBC-TV18 / @CNBCTV18Live</title>
<item>
  <title>#HDFCBank appoints Bharat Anand as independent director https://www.cnbctv18.com/business/companies/hdfc-bank-appoints-123.htm</title>
  <dc:creator>@CNBCTV18Live</dc:creator>
  <pubDate>Tue, 15 Dec 2026 14:13:36 GMT</pubDate>
  <guid isPermaLink="false">2132841506176467288</guid>
  <link>https://nitter.netbub.com/CNBCTV18Live/status/2132841506176467288#m</link>
</item>
<item>
  <title>RT @someone: &quot;Reliance shares rally&quot; https://t.co/abc</title>
  <dc:creator>@CNBCTV18Live</dc:creator>
  <pubDate>Tue, 15 Dec 2026 13:00:00 GMT</pubDate>
  <guid isPermaLink="false">111</guid>
  <link>https://nitter.netbub.com/CNBCTV18Live/status/111#m</link>
</item>
<item>
  <title>Tata Motors &amp; partners sign EV battery deal</title>
  <dc:creator>@otheruser</dc:creator>
  <pubDate>Tue, 15 Dec 2026 12:00:00 GMT</pubDate>
  <guid isPermaLink="false">222</guid>
  <link>https://nitter.netbub.com/CNBCTV18Live/status/222#m</link>
</item>
</channel></rss>`;

const nitterPosts = parseNitterRss(NITTER_RSS, 'CNBCTV18Live', 'CNBC-TV18');
assert.equal(nitterPosts.length, 1, 'retweet and foreign-author items are dropped');
assert.equal(nitterPosts[0].id, '2132841506176467288');
assert.equal(nitterPosts[0].url, 'https://x.com/CNBCTV18Live/status/2132841506176467288');
assert.equal(
  nitterPosts[0].expandedUrl,
  'https://www.cnbctv18.com/business/companies/hdfc-bank-appoints-123.htm',
);
assert.equal(nitterPosts[0].text, 'HDFCBank appoints Bharat Anand as independent director');
assert.equal(nitterPosts[0].publishedAt, '2026-12-15T14:13:36.000Z');
assert.equal(nitterPosts[0].source, 'x-nitter-rss');

const apiPosts = parseXApiSearch(
  {
    data: [
      {
        id: '999',
        text: '$RELIANCE Q2 profit beats estimates https://t.co/xyz',
        created_at: '2026-12-15T10:00:00Z',
        author_id: '42',
        entities: { urls: [{ url: 'https://t.co/xyz', expanded_url: 'https://www.moneycontrol.com/news/r.htm' }] },
      },
    ],
    includes: { users: [{ id: '42', username: 'moneycontrolcom', name: 'Moneycontrol' }] },
  },
  new Map(X_HANDLES.map((h) => [h.handle.toLowerCase(), h.name])),
);
assert.equal(apiPosts.length, 1);
assert.equal(apiPosts[0].name, 'Moneycontrol');
assert.equal(apiPosts[0].expandedUrl, 'https://www.moneycontrol.com/news/r.htm');
assert.equal(apiPosts[0].source, 'x-api');

const nextData = JSON.stringify({
  props: {
    pageProps: {
      timeline: {
        entries: [
          {
            content: {
              itemContent: {
                tweet_results: {
                  result: {
                    __typename: 'Tweet',
                    legacy: {
                      id_str: '555',
                      full_text: 'Nifty above 26,000 as banks rally https://t.co/q',
                      created_at: 'Tue Dec 15 09:00:00 +0000 2026',
                      entities: { urls: [{ expanded_url: 'https://example.com/nifty' }] },
                    },
                    core: { user_results: { result: { legacy: { screen_name: 'ETNOWlive' } } } },
                  },
                },
              },
            },
          },
        ],
      },
    },
  },
});
const syndicationPosts = parseSyndicationTimeline(
  `<html><script id="__NEXT_DATA__" type="application/json">${nextData}</script></html>`,
  'ETNOWlive',
  'ET NOW',
);
assert.equal(syndicationPosts.length, 1);
assert.equal(syndicationPosts[0].id, '555');
assert.equal(syndicationPosts[0].expandedUrl, 'https://example.com/nifty');
assert.equal(syndicationPosts[0].source, 'x-syndication');

assert.deepEqual(parseSyndicationTimeline('Rate limit exceeded ', 'Reuters', 'Reuters'), []);
assert.deepEqual(parseSyndicationTimeline('', 'Reuters', 'Reuters'), []);

assert.equal(cleanHeadline('  #Nifty   outlook    https://t.co/a  '), 'Nifty outlook');
assert.equal(
  firstExternalUrl('see https://t.co/a and https://www.livemint.com/markets/x.html now'),
  'https://www.livemint.com/markets/x.html',
);
assert.equal(firstExternalUrl('https://x.com/foo/status/1 only'), undefined);

// ---- symbol matching: cashtag, hashtag, strict company name -----------------
const wanted = new Map<string, string>([
  ['HDFCBANK', 'HDFC Bank'],
  ['RELIANCE', 'Reliance Industries'],
  ['TCS', 'Tata Consultancy Services'],
  ['BAJAJ-AUTO', 'Bajaj Auto'],
  ['BAJFINANCE', 'Bajaj Finance'],
  ['3MINDIA', '3M India Limited'],
  ['JMFINANCIL', 'JM Financial Limited'],
  ['DEEPINDS', 'Deep Industries Limited'],
  ['BANKINDIA', 'Bank of India'],
  ['M&M', 'Mahindra & Mahindra Ltd'],
  ['PERSISTENT', 'Persistent Systems'],
  ['SPECTRUM', 'Spectrum Pharmaceuticals'],
]);
const index = buildSymbolIndex(wanted);
assert.deepEqual(matchSymbolsForText('HDFCBank appoints new director', wanted, index), ['HDFCBANK']);
assert.deepEqual(matchSymbolsForText('#HDFCBank appoints new director', wanted, index), ['HDFCBANK']);
assert.deepEqual(matchSymbolsForText('$RELIANCE profit beats street', wanted, index), ['RELIANCE']);
assert.deepEqual(matchSymbolsForText('Bajaj Auto sales rise in November', wanted, index), ['BAJAJ-AUTO']);
assert.deepEqual(matchSymbolsForText('Bajaj Finance AUM grows 22%', wanted, index), ['BAJFINANCE']);
assert.deepEqual(matchSymbolsForText('Nifty outlook: above 26,000 needed', wanted, index), []);

// Single-token identities on common words must not fire on unrelated posts
// (observed live: every "India"/"financial"/"deep" headline matched).
assert.deepEqual(
  matchSymbolsForText('India and Canada conclude financial services talks, boost bank branch access', wanted, index),
  [],
);
assert.deepEqual(
  matchSymbolsForText('Two US legal groups with deep ties to the administration', wanted, index),
  [],
);
assert.deepEqual(matchSymbolsForText('3M India launches a new adhesive range', wanted, index), ['3MINDIA']);
assert.deepEqual(matchSymbolsForText('JM Financial unit raises stake in startup', wanted, index), ['JMFINANCIL']);
assert.deepEqual(matchSymbolsForText('Deep Industries bags a contract worth Rs 40 crore', wanted, index), ['DEEPINDS']);
assert.deepEqual(matchSymbolsForText('Bank of India raises lending rates by 10 bps', wanted, index), ['BANKINDIA']);
assert.deepEqual(matchSymbolsForText('Mahindra XEV 9e launched in India', wanted, index), ['M&M']);
// Dictionary-word symbols written as prose do not count as mentions.
assert.deepEqual(matchSymbolsForText('inflation pressures remain persistent in November', wanted, index), []);
assert.deepEqual(matchSymbolsForText('Starlink seeks trial spectrum from the government', wanted, index), []);
assert.deepEqual(matchSymbolsForText('TCS declares interim dividend of Rs 28 per share', wanted, index), ['TCS']);

// Global wires need an India hook to publish standalone.
assert.equal(isMarketPost("Brazil's rising inflation expectations", [], 'business'), false);
assert.equal(isMarketPost('Nifty outlook for December 16', [], 'business'), true);
assert.equal(isMarketPost('RBI holds repo rate steady', [], 'CNBCTV18Live'), true);
assert.equal(isMarketPost('Local cricket team wins thriller', [], 'CNBCTV18Live'), false);

// ---- article conversion + merge window --------------------------------------
const article = postToArticle(nitterPosts[0], 'HDFCBANK');
assert.equal(article.source, 'X · CNBC-TV18 (@CNBCTV18Live)');
assert.equal(article.via, 'x');
assert.equal(article.handle, 'CNBCTV18Live');
assert.equal(article.sourceUrl, nitterPosts[0].expandedUrl);

const now = Date.parse('2026-12-15T15:00:00Z');
const fresh = { ...article, id: '2132841506176467288', symbols: ['HDFCBANK'] };
const mergedItems = mergeXItems(
  [{ ...fresh, title: 'stale copy of the same post' }],
  [fresh],
  now,
);
assert.equal(mergedItems.length, 1, 'fresh copy wins on id dedupe');

const oldPost = {
  ...fresh,
  id: 'old1',
  publishedAt: new Date(now - 30 * 86_400_000).toISOString(),
};
assert.equal(mergeXItems([oldPost], [], now).length, 0, 'posts older than the window are pruned');

// Pinned posts from mirror timelines can be years old; they must never
// reach the per-symbol buckets either.
const pinned = { ...nitterPosts[0], id: 'pinned-old', publishedAt: '2021-03-01T16:01:40.000Z' };
assert.deepEqual(withinWindow([nitterPosts[0], pinned], now).map((p) => p.id), [
  '2132841506176467288',
]);

// ---- mirror pool: health + rotation -----------------------------------------
// Mirrors flap minute-to-minute (429s, bot checks). One failure must not
// retire a mirror for the whole run; three consecutive failures do.
const health = new MirrorHealth(['https://a.example', 'https://b.example']);
health.recordFailure('https://a.example');
health.recordFailure('https://a.example');
assert.equal(health.isDead('https://a.example'), false, 'two failures do not retire a mirror');
health.recordSuccess('https://a.example');
health.recordFailure('https://a.example');
health.recordFailure('https://a.example');
assert.equal(health.isDead('https://a.example'), false, 'a success resets the failure count');
health.recordFailure('https://a.example');
assert.equal(health.isDead('https://a.example'), true, 'three consecutive failures retire it');
assert.equal(health.isDead('https://b.example'), false);
assert.equal(health.isDead('https://unknown.example'), false, 'unknown mirrors are not dead');

assert.deepEqual(rotateMirrors(['a', 'b', 'c'], 0), ['a', 'b', 'c']);
assert.deepEqual(rotateMirrors(['a', 'b', 'c'], 1), ['b', 'c', 'a']);
assert.deepEqual(rotateMirrors(['a', 'b', 'c'], 4), ['b', 'c', 'a'], 'start index wraps');
assert.deepEqual(rotateMirrors([], 2), []);

// Defaults must include the mirrors verified live (RSS 200 with items).
const defaults = configuredMirrors();
const defaultHosts = defaults.map((d) => {
  try {
    return new URL(d).hostname;
  } catch {
    return '';
  }
});
assert.equal(defaultHosts.filter((h) => h === 'ruf.st').length, 1, 'ruf.st is a default mirror');
assert.equal(defaultHosts.filter((h) => h === 'xcopy.uk').length, 1, 'xcopy.uk is a default mirror');
assert.ok(defaults.length >= 4, 'pool has spare mirrors for when one flaps');

// CNBC-TV18 ticker handle regression: @CNBCTV18 belongs to an unrelated
// person; the channel ticker is CNBCTV18Live.
assert.ok(X_HANDLES.some((h) => h.handle === 'CNBCTV18Live'));
assert.ok(!X_HANDLES.some((h) => h.handle.toLowerCase() === 'cnbctv18'));

console.log('x-news tests passed');
