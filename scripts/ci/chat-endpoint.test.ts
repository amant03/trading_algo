import assert from 'node:assert/strict';
import { POST } from '../../frontend/api/macro.ts';

// Keep the provider list deterministic: only the keyless free reader is used.
for (const key of ['OPENROUTER_API_KEY', 'OPENROUTER_MODEL', 'OPENAI_API_KEY', 'GEMINI_API_KEY']) delete process.env[key];

const analysis = {
  stocks: {
    LUPIN: {
      symbol: 'LUPIN',
      name: 'Lupin Limited',
      sector: 'Healthcare',
      industry: 'Pharmaceuticals',
      price: 2100,
      marketCap: 960360000000,
      description: 'Lupin makes generic and branded pharmaceuticals.',
      metrics: { pe: 17, pb: 3.1, roe: 28.7, roce: 29.9, debtToEquity: 0.04, dividendYield: 0.86, promoterHolding: 46.84, fiiHolding: 23.28 },
      peers: [{ symbol: 'SUNPHARMA', name: 'Sun Pharma' }, { symbol: 'CIPLA', name: 'Cipla' }],
      screens: { buffett: { score: 100, grade: 'A+', thesis: 'High returns and low debt.' } },
      financials: {
        defaultView: 'standalone',
        views: { standalone: { derived: { latestYear: '2026-03-31', sales: 19513, netProfit: 6367, operatingMargin: 37, totalDebt: 1115 } } },
      },
      management: { score: 84, grade: 'A+', thesis: 'Clean record.', checks: [] },
      opinion: { stance: 'BUY', conviction: 95, thesis: 'Long-term stance: BUY with strong ROE.' },
      verdict: { score: 86, grade: 'A+', rating: 'Strong Buy', fairValueMid: 4124, marginOfSafety: 96, summary: 'Lupin Limited - LUPIN: strong buy.' },
    },
    TCS: {
      symbol: 'TCS',
      name: 'Tata Consultancy Services Limited',
      sector: 'Technology',
      industry: 'IT Services',
      price: 4100,
      marketCap: 14800000000000,
      metrics: { pe: 28, roe: 51 },
      peers: [{ symbol: 'INFY' }],
      verdict: { score: 78, grade: 'A', rating: 'Buy', fairValueMid: 4500 },
    },
  },
};

const ccLupin = {
  symbol: 'LUPIN',
  name: 'Lupin Limited',
  latest: {
    period: 'Nov 2026',
    tone: 'mixed',
    summary: 'Management kept FY27 margin guidance at 24-25%.',
    highlights: ['India grew 14.7% YoY.'],
    swot: { willDo: ['Hold margin guidance.'], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
  },
  calls: [{ period: 'Nov 2026', summary: 'Management kept FY27 margin guidance at 24-25%.', highlights: [], swot: {} }],
  quarterly: { label: 'Quarterly report Nov 2026', period: 'Nov 2026' },
};

const ccTcs = {
  symbol: 'TCS',
  name: 'Tata Consultancy Services Limited',
  latest: { period: 'Oct 2026', tone: 'confident', summary: 'TCS reported steady deal wins and stable margins.', highlights: [] },
  calls: [],
};

const learnIndex = {
  version: 1,
  chapters: [
    {
      path: '/learn/charts/rsi',
      module: 'charts',
      moduleTitle: 'Reading charts',
      title: 'RSI without the superstition',
      strap: 'RSI compares recent up closes with recent down closes on a 0-100 scale.',
      terms: [{ term: 'RSI', definition: 'Relative Strength Index, a momentum oscillator between 0 and 100.' }],
      text: 'RSI compares recent up closes with recent down closes on a 0-100 scale. A reading above 70 is overbought; below 30 is oversold. RSI does not predict the next price by itself.',
    },
  ],
};

const snapshot = {
  overview: {
    index: { price: 24732.93, changePct: 0.13 },
    market: { advancers: 24, decliners: 27 },
    updatedAt: '2026-12-10T10:00:00.000Z',
  },
  news: [
    { headline: 'Nifty holds gains', symbol: 'NIFTY', sentiment: 'BULLISH' },
    { headline: 'IT slides', symbol: 'TCS', sentiment: 'BEARISH' },
    { headline: 'Banks steady', symbol: 'HDFCBANK', sentiment: 'NEUTRAL' },
  ],
};

const shareholding = { data: { LUPIN: { asOf: 'Sep 2026', promoter: 46.84, fii: 23.28, dii: 23.8, public: 6.1, pledge: 0 } } };
const dependencies = { data: { LUPIN: { suppliers: [{ name: 'Supplier One', symbol: 'SUP1', source: 'Annual Report 2026' }], customers: [] } } };
const news = { items: { LUPIN: [{ title: 'Lupin gets US FDA approval', source: 'Wire', publishedAt: '2026-11-23T00:00:00.000Z' }] } };

const realFetch = globalThis.fetch;
const urls: string[] = [];
const aiPrompts: string[] = [];
let aiMode: 'ok' | 'fail' = 'ok';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  urls.push(url);
  if (url.includes('text.pollinations.ai')) {
    if (init?.body && typeof init.body === 'string') {
      try {
        const payload = JSON.parse(init.body) as { messages?: { role?: string; content?: string }[] };
        const user = payload.messages?.find((m) => m.role === 'user')?.content;
        if (user) aiPrompts.push(user);
      } catch { /* ignore */ }
    }
    if (aiMode === 'fail') return jsonResponse({ error: 'down' }, 503);
    return jsonResponse({
      choices: [{
        message: {
          content: JSON.stringify({
            answer: '**Strong Buy** on LUPIN. Read [Earnings calls](/stock/LUPIN?tab=explore&section=concalls) for detail, ignore [fake](/stock/NOPE) and [spam](https://evil.example/x).',
            sources: [
              { label: 'Earnings calls', path: '/stock/LUPIN?tab=explore&section=concalls' },
              { label: 'Attack', path: 'https://evil.example/x' },
              { label: 'Fake', path: '/stock/NOPE' },
            ],
          }),
        },
      }],
    });
  }
  const path = new URL(url).pathname;
  if (path === '/analysis.json') return jsonResponse(analysis);
  if (path === '/cc/LUPIN.json') return jsonResponse(ccLupin);
  if (path === '/cc/TCS.json') return jsonResponse(ccTcs);
  if (path === '/learn-index.json') return jsonResponse(learnIndex);
  if (path === '/snapshot.json') return jsonResponse(snapshot);
  if (path === '/shareholding.json') return jsonResponse(shareholding);
  if (path === '/dependencies.json') return jsonResponse(dependencies);
  if (path === '/news.json') return jsonResponse(news);
  return jsonResponse({ error: 'not found' }, 404);
}) as typeof fetch;

async function ask(body: unknown): Promise<{ status: number; json: Record<string, any> }> {
  const res = await POST(new Request('http://localhost/api/macro?concallAi=chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  return { status: res.status, json: await res.json() as Record<string, any> };
}

// 1. Lowercase company name resolves from anywhere; the model answer is sanitised to mapped links only.
urls.length = 0;
aiPrompts.length = 0;
aiMode = 'ok';
const first = await ask({ messages: [{ role: 'user', content: 'Summarise the latest concall for lupin' }] });
assert.equal(first.status, 200);
assert.ok(first.json.answer.includes('[Earnings calls](/stock/LUPIN?tab=explore&section=concalls)'), 'mapped inline link stays');
assert.ok(!first.json.answer.includes('https://evil.example'), 'external link target is stripped from the answer');
assert.ok(!first.json.answer.includes('/stock/NOPE'), 'unmapped internal link is stripped from the answer');
assert.ok(first.json.answer.includes('fake') && first.json.answer.includes('spam'), 'stripped link labels remain as text');
assert.equal(first.json.via, 'Free reader');
assert.ok(Array.isArray(first.json.sources) && first.json.sources.length >= 1 && first.json.sources.length <= 4, 'sources are 1-4 entries');
const firstPaths = first.json.sources.map((s: { path: string }) => s.path);
assert.ok(firstPaths.includes('/stock/LUPIN?tab=explore&section=concalls'), 'earnings-call section is cited');
assert.ok(firstPaths.every((p: string) => p.startsWith('/stock/LUPIN') || p.startsWith('/learn/') || p.startsWith('/insights') || p === '/sectors' || p === '/screener'), 'all sources are internal site paths');
assert.ok(aiPrompts.length === 1, 'one AI prompt sent');
assert.ok(aiPrompts[0].startsWith('CURRENT QUESTION:\nSummarise the latest concall for lupin'), 'question is first in the prompt');
assert.ok(aiPrompts[0].includes('Lupin Limited') && aiPrompts[0].includes('Site verdict: Strong Buy'), 'company digest is sent to the model');
assert.ok(aiPrompts[0].includes('Latest concall Nov 2026') && aiPrompts[0].includes('24-25%'), 'concall digest is sent to the model');
assert.ok(aiPrompts[0].includes('/stock/LUPIN?tab=explore&section=concalls'), 'link map is sent to the model');
assert.ok(urls.some((u) => u.endsWith('/analysis.json')) && urls.some((u) => u.endsWith('/cc/LUPIN.json')), 'site artifacts are fetched');

// 2. With the reader down, the stock fallback still answers from site data with internal sources.
aiMode = 'fail';
const fallback = await ask({ messages: [{ role: 'user', content: 'What is the latest concall for LUPIN?' }] });
assert.equal(fallback.status, 200);
assert.equal(fallback.json.via, 'site data');
assert.ok(fallback.json.answer.includes('Lupin Limited'), 'fallback names the company');
assert.ok(fallback.json.answer.includes('Latest concall Nov 2026'), 'fallback carries the concall digest');
assert.ok(fallback.json.answer.includes('24-25%'), 'fallback carries the guidance figure');
const fallbackPaths = fallback.json.sources.map((s: { path: string }) => s.path);
assert.ok(fallbackPaths.includes('/stock/LUPIN?tab=explore&section=concalls'), 'fallback cites the earnings-call section');
assert.ok(fallbackPaths.every((p: string) => p.startsWith('/stock/') || p.startsWith('/learn/') || p === '/screener'), 'fallback sources are internal');

// 3. Follow-up questions keep the company from earlier turns.
aiMode = 'ok';
aiPrompts.length = 0;
const followUp = await ask({
  messages: [
    { role: 'user', content: 'Tell me about LUPIN' },
    { role: 'assistant', content: 'Lupin Limited is a pharmaceutical company.' },
    { role: 'user', content: 'Who are its peers?' },
  ],
});
assert.equal(followUp.status, 200);
assert.ok(aiPrompts[0]?.includes('Lupin Limited'), 'follow-up carries the prior company forward');
assert.ok(aiPrompts[0]?.includes('SUNPHARMA'), 'follow-up carries peer names');

// 4. Concept questions are grounded in the Learn index and fall back to its excerpt.
aiMode = 'fail';
urls.length = 0;
aiPrompts.length = 0;
const concept = await ask({ messages: [{ role: 'user', content: 'Explain RSI simply' }] });
assert.equal(concept.status, 200);
assert.equal(concept.json.via, 'site data');
assert.ok(concept.json.answer.includes('RSI compares recent up closes'), 'Learn excerpt answers the concept');
assert.equal(concept.json.sources[0].path, '/learn/charts/rsi', 'the Learn chapter is the first source');
assert.ok(concept.json.answer.includes('[RSI without the superstition](/learn/charts/rsi)'), 'answer links to the Learn chapter');
assert.ok(!urls.some((u) => u.endsWith('/analysis.json')), 'concept question skips the company artifact');
assert.ok(aiPrompts[0]?.includes('LEARN EXCERPTS') && aiPrompts[0]?.includes('RSI compares recent up closes'), 'Learn excerpts are sent to the model');

// 5. Market questions use the site snapshot and cite the Insights page.
aiMode = 'fail';
const market = await ask({ messages: [{ role: 'user', content: "What is today's market mood?" }] });
assert.equal(market.status, 200);
assert.equal(market.json.via, 'site data');
assert.ok(market.json.answer.includes('Market read'), 'fallback carries the market read');
assert.ok(market.json.answer.includes('Leaning positive') || market.json.answer.includes('Mixed'), 'mood label is computed');
assert.ok(market.json.answer.includes('Nifty 50'), 'index level is included');
assert.ok(market.json.sources.some((s: { path: string }) => s.path === '/insights' || s.path === '/insights#movers'), 'Insights page is cited');

// 6. Company extras are pulled only when asked for.
aiMode = 'fail';
const extras = await ask({ messages: [{ role: 'user', content: 'What are the shareholding and supply chain dependencies of LUPIN?' }] });
assert.equal(extras.status, 200);
assert.ok(extras.json.answer.includes('Shareholding: as of Sep 2026'), 'shareholding digest included');
assert.ok(extras.json.answer.includes('Supplier One (SUP1)'), 'supply-chain digest included');
const extrasPaths = extras.json.sources.map((s: { path: string }) => s.path);
assert.ok(
  extrasPaths.includes('/stock/LUPIN?tab=explore&section=dependencies') || extrasPaths.includes('/stock/LUPIN?tab=insights'),
  'the relevant stock section is cited',
);

globalThis.fetch = realFetch;
console.log('chat-endpoint: ok');
