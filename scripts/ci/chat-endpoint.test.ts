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
    INFY: {
      symbol: 'INFY',
      name: 'Infosys Limited',
      sector: 'Technology',
      industry: 'IT Services',
      price: 1600,
      marketCap: 6600000000000,
      metrics: { pe: 24, roe: 31.9 },
      peers: [{ symbol: 'TCS' }],
      verdict: { score: 66, grade: 'A-', rating: 'Buy', fairValueMid: 1400, marginOfSafety: -12 },
    },
    UNIONBANK: {
      symbol: 'UNIONBANK',
      name: 'Union Bank of India',
      sector: 'Financial Services',
      industry: 'Public Sector Bank',
      price: 140,
      metrics: { pe: 7.25, roe: 15.7 },
      verdict: { score: 78, grade: 'A', rating: 'Strong Buy' },
    },
    MAHABANK: {
      symbol: 'MAHABANK',
      name: 'Bank of Maharashtra',
      sector: 'Banks',
      industry: 'Banks - Regional',
      price: 84.56,
      metrics: { pe: 9.61, roe: 22.6 },
      financials: {
        defaultView: 'consolidated',
        views: {
          consolidated: {
            kind: 'consolidated',
            derived: {
              latestYear: '2026-03-31',
              sales: 29282,
              netProfit: 7017,
              byYear: [
                { year: '2025-03-31', sales: 24948, netProfit: 5542 },
                { year: '2026-03-31', sales: 29282, netProfit: 7017 },
                { year: 'TTM', sales: 31740, netProfit: 8004 },
              ],
            },
          },
        },
      },
      verdict: { score: 82, grade: 'A+', rating: 'Strong Buy' },
    },
    MUTHOOTFIN: {
      symbol: 'MUTHOOTFIN',
      name: 'Muthoot Finance Limited',
      sector: 'Financial Services',
      industry: 'Non Banking Financial Company (NBFC)',
      price: 2100,
      metrics: { pe: 8.18, roe: 30.9 },
      verdict: { score: 82, grade: 'A+', rating: 'Strong Buy' },
    },
  },
};

const techScreen = {
  rows: [
    { symbol: 'LUPIN', techScore: 79 },
    { symbol: 'TCS', techScore: 70 },
    { symbol: 'INFY', techScore: 65 },
    { symbol: 'UNIONBANK', techScore: 57 },
    { symbol: 'MAHABANK', techScore: 49 },
    { symbol: 'MUTHOOTFIN', techScore: 80 },
  ],
};

const sectorAnalysis = {
  sectors: [
    { slug: 'psu-banks', name: 'PSU Banks', quadrant: 'weakening', rotationScore: -10.27 },
    { slug: 'private-banks', name: 'Private Banks', quadrant: 'weakening', rotationScore: -15.67 },
  ],
  symbolSectors: { UNIONBANK: 'psu-banks', MAHABANK: 'psu-banks' },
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

const liveQuotes = [
  ...Array.from({ length: 48 }, (_, i) => ({ symbol: `UP${i}`, changePct: 0.5 })),
  ...Array.from({ length: 52 }, (_, i) => ({ symbol: `DN${i}`, changePct: -0.5 })),
];
const liveNewsHits = [
  ...Array.from({ length: 10 }, (_, i) => ({ title: `Company ${i} profit jumps`, url: `https://example.com/u${i}` })),
  ...Array.from({ length: 10 }, (_, i) => ({ title: `Company ${i} stock falls`, url: `https://example.com/d${i}` })),
  ...Array.from({ length: 28 }, (_, i) => ({ title: `Company ${i} announces board meeting`, url: `https://example.com/n${i}` })),
];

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
  if (path === '/api/live') {
    return jsonResponse({
      ts: Date.parse('2026-12-28T10:00:00.000Z'),
      quotes: liveQuotes,
      index: { symbol: 'NIFTY 50', price: 25000, changePct: -0.05, timestamp: Date.parse('2026-12-28T10:00:00.000Z') },
    });
  }
  if (path === '/api/news') return jsonResponse({ hits: liveNewsHits });
  if (path === '/analysis.json') return jsonResponse(analysis);
  if (path === '/tech-screen.json') return jsonResponse(techScreen);
  if (path === '/sector-analysis.json') return jsonResponse(sectorAnalysis);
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
assert.ok(!/https?:\/\//.test(first.json.answer), 'external link target is stripped from the answer');
assert.ok(!first.json.answer.includes('/stock/NOPE'), 'unmapped internal link is stripped from the answer');
assert.ok(first.json.answer.includes('fake') && first.json.answer.includes('spam'), 'stripped link labels remain as text');
assert.ok(first.json.answer.includes('educational purposes') && first.json.answer.includes('Do not trade'), 'AI answers end with the educational disclaimer');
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
assert.equal(followUp.json.via, 'site data');
assert.ok(followUp.json.answer.includes('Lupin Limited (LUPIN) — peers on file'), 'follow-up carries the prior company forward');
assert.ok(followUp.json.answer.includes('SUNPHARMA'), 'follow-up lists the prior company peers');
assert.equal(aiPrompts.length, 0, 'focused peer answer does not need the model');

// 4. Beginner concepts are answered deterministically without touching the company artifact or model.
aiMode = 'fail';
urls.length = 0;
aiPrompts.length = 0;
const concept = await ask({ messages: [{ role: 'user', content: 'Explain RSI simply' }] });
assert.equal(concept.status, 200);
assert.equal(concept.json.via, 'site data');
assert.ok(concept.json.answer.includes('RSI compares recent up closes'), 'concept answer explains RSI');
assert.equal(concept.json.sources[0].path, '/learn/charts/rsi', 'the Learn chapter is the first source');
assert.ok(concept.json.answer.includes('[RSI without the superstition](/learn/charts/rsi)'), 'answer links to the Learn chapter');
assert.ok(!urls.some((u) => u.endsWith('/analysis.json')), 'concept question skips the company artifact');
assert.equal(aiPrompts.length, 0, 'concept answer does not depend on the free model');

// 5. Market questions use the live tape and cite the Insights page. The score
// must match the Insights mood formula, not a stale snapshot or model guess.
aiMode = 'fail';
const market = await ask({ messages: [{ role: 'user', content: "What is today's market mood?" }] });
assert.equal(market.status, 200);
assert.equal(market.json.via, 'site data');
assert.ok(market.json.answer.includes('Market read'), 'fallback carries the market read');
assert.ok(market.json.answer.includes('Mixed (48/100)'), 'live tape mood matches the Insights formula');
assert.ok(!market.json.answer.includes('(57/100)'), 'stale snapshot score is ignored when live data answers');
assert.ok(market.json.answer.includes('Nifty 50'), 'index level is included');
assert.ok(market.json.answer.includes('48 up / 52 down'), 'live breadth is included');
assert.ok(market.json.answer.includes('educational purposes'), 'market answer carries the disclaimer');
assert.ok(market.json.sources.some((s: { path: string }) => s.path === '/insights' || s.path === '/insights#movers'), 'Insights page is cited');

// 5b. Pure mood questions never trust the model to recompute the score.
aiMode = 'ok';
const marketModel = await ask({ messages: [{ role: 'user', content: "What is today's market mood?" }] });
assert.equal(marketModel.status, 200);
assert.equal(marketModel.json.via, 'site data');
assert.ok(marketModel.json.answer.includes('Mixed (48/100)'), 'model cannot override the live mood score');
assert.ok(!marketModel.json.answer.includes('Strong Buy'), 'pure mood question bypasses the model');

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

// 7. Comparison fallbacks lead with the winner, then explain; sources name each stock.
aiMode = 'fail';
const comparison = await ask({ messages: [{ role: 'user', content: 'which is better stock tcs / infy and why?' }] });
assert.equal(comparison.status, 200);
assert.equal(comparison.json.via, 'site data');
assert.ok(comparison.json.answer.startsWith('**TCS ranks best'), 'comparison leads with the highest-scoring company');
assert.ok(comparison.json.answer.includes('**Why:**'), 'comparison adds a summarised explanation below the answer');
assert.ok(comparison.json.answer.includes('INFY'), 'comparison includes the other company');
assert.ok(!comparison.json.answer.includes('Here is what this site has on file'), 'comparison does not dump the raw data sheet');
const comparisonLabels = comparison.json.sources.map((s: { label: string }) => s.label);
assert.ok(comparisonLabels.includes('TCS Stock Insights'), 'TCS source is labelled by ticker');
assert.ok(comparisonLabels.includes('INFY Stock Insights'), 'INFY source is labelled by ticker');
assert.ok(comparison.json.answer.includes('educational purposes') && comparison.json.answer.includes('Do not trade'), 'fallback answers end with the educational disclaimer');

// 8. Company details are answered in chat with concrete numbers, not a redirect.
aiMode = 'fail';
const details = await ask({ messages: [{ role: 'user', content: 'Tell me details about LUPIN' }] });
assert.equal(details.status, 200);
assert.ok(details.json.answer.includes('Lupin Limited (LUPIN) is rated Strong Buy'), 'detail answer leads with the company verdict');
assert.ok(details.json.answer.includes('ROE 28.7%') && details.json.answer.includes('PE 17'), 'detail answer includes key ratios');
assert.ok(details.json.answer.includes('24-25%'), 'detail answer includes the latest concall');
assert.ok(!details.json.answer.includes('for the full read'), 'detail answer does not redirect to another page');
assert.ok(!/\bopen\s+\[/i.test(details.json.answer), 'detail answer does not ask the user to open a section');

// 9. "Best banking stock" resolves to a deterministic, sector-filtered ranking.
aiMode = 'ok';
aiPrompts.length = 0;
const bestBank = await ask({ messages: [{ role: 'user', content: 'which is the best banking stock?' }] });
assert.equal(bestBank.status, 200);
assert.equal(bestBank.json.via, 'site data');
assert.ok(bestBank.json.answer.startsWith('**Union Bank of India (UNIONBANK) is the top banking stock'), 'banking answer names the blended top bank');
assert.ok(bestBank.json.answer.includes('Bank of Maharashtra (MAHABANK)'), 'banking answer includes the runner-up');
assert.ok(bestBank.json.answer.includes('leads banking at **82/100**'), 'banking answer states the fundamental leader');
assert.ok(!bestBank.json.answer.includes('MUTHOOTFIN'), 'banking ranking excludes NBFCs');
assert.ok(bestBank.json.answer.includes('50% technical (chart) + 50% fundamental (business)'), 'banking answer explains the ranking rule');
assert.ok(bestBank.json.answer.includes('educational purposes'), 'ranking answer carries the disclaimer');
assert.equal(aiPrompts.length, 0, 'ranking answer does not call the model');

// 10. A typo in a company name still resolves to its metric, even from another stock page's context.
aiMode = 'ok';
aiPrompts.length = 0;
const netProfit = await ask({
  messages: [{ role: 'user', content: 'What is the net profit of bank of maharastra?' }],
  symbol: 'LUPIN',
});
assert.equal(netProfit.status, 200);
assert.equal(netProfit.json.via, 'site data');
assert.ok(netProfit.json.answer.includes('Bank of Maharashtra (MAHABANK) net profit: ₹7,017 Cr in FY 2026, consolidated'), 'metric answer leads with the figure and period');
assert.ok(netProfit.json.answer.includes('₹5,542 Cr') && netProfit.json.answer.includes('TTM net profit is ₹8,004 Cr'), 'metric answer adds comparison and TTM');
assert.ok(!netProfit.json.answer.toLowerCase().includes('cash flow'), 'metric answer is not replaced by a Learn chapter');
assert.ok(netProfit.json.sources.some((s: { path: string }) => s.path === '/stock/MAHABANK?tab=explore&section=fundamentals'), 'metric answer cites the company fundamentals');
assert.equal(aiPrompts.length, 0, 'metric answer does not call the model');

// 11. "Top according to Insights" uses the same blended score as Top ideas.
aiMode = 'ok';
aiPrompts.length = 0;
const topInsights = await ask({ messages: [{ role: 'user', content: 'which stock is at the top according to insights?' }] });
assert.equal(topInsights.status, 200);
assert.equal(topInsights.json.via, 'site data');
assert.ok(topInsights.json.answer.startsWith('**Lupin Limited (LUPIN) is the #1 stock on the site\'s Insights Top ideas ranking**'), 'Insights top-stock answer names the #1 blended stock');
assert.ok(topInsights.json.answer.includes('**83/100** combined'), 'Insights top-stock answer carries the blended score');
assert.ok(topInsights.json.answer.includes('/stock/LUPIN?tab=insights'), 'Insights top-stock answer links the stock');
assert.equal(aiPrompts.length, 0, 'Insights top-stock answer does not call the model');

globalThis.fetch = realFetch;
console.log('chat-endpoint: ok');
