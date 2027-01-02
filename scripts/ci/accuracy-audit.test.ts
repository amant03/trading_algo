import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ratingForScore, runAccuracyAudit, validIsin } from './accuracy-audit.ts';

assert.equal(ratingForScore(80), 'Strong Buy');
assert.equal(ratingForScore(60), 'Buy');
assert.equal(ratingForScore(50), 'Hold');
assert.equal(ratingForScore(35), 'Sell');
assert.equal(ratingForScore(20), 'Strong Sell');
assert.equal(validIsin('INE002A01018'), true, 'valid Indian ISIN passes ISO 6166');
assert.equal(validIsin('INE002A01019'), false, 'wrong check digit rejected');
assert.equal(validIsin('NA'), false);

const now = Date.now();
const at = new Date(now - 3_600_000).toISOString();
const stock = {
  symbol: 'ABC',
  name: 'ABC Ltd',
  sector: 'Technology',
  industry: 'Software',
  description: 'ABC makes software.',
  price: 100,
  marketCap: 1_000_000,
  metrics: {
    pe: 20,
    pb: 2,
    eps: 5,
    bookValue: 50,
    growth: 10,
    peg: 2,
    roe: 20,
    roce: 25,
    netMargin: 10,
    debtToEquity: 0.5,
    dividendYield: 1,
    fiftyTwoWeekHigh: 120,
    fiftyTwoWeekLow: 80,
    promoterHolding: 60,
    fiiHolding: 10,
  },
  screens: {
    buffett: { score: 80, grade: 'A+', thesis: 'Quality.', flags: [] },
    lynch: { score: 70, grade: 'A-', thesis: 'Fair.', flags: [] },
    graham: { score: 60, grade: 'B+', thesis: 'Okay.', flags: [] },
  },
  financials: {
    defaultView: 'consolidated',
    views: {
      consolidated: {
        derived: {
          latestYear: '2026-03-31',
          sales: 1000,
          netProfit: 100,
          netMargin: 10,
          byYear: [{ year: '2026-03-31', sales: 1000, netProfit: 100, netMargin: 10 }],
        },
      },
    },
  },
  management: null,
  peers: [],
  reports: null,
  opinion: { horiz: 'lt', stance: 'HOLD', conviction: 50, thesis: 'Wait.', risks: [] },
  verdict: {
    score: 73,
    grade: 'A',
    rating: 'Strong Buy',
    fairValueMid: 110,
    fairValueLow: 90,
    fairValueHigh: 130,
    marginOfSafety: 9,
    targetMean: 110,
    analysts: 3,
    summary: 'ABC: strong buy.',
  },
};

function writeFixture(dir: string, mutate?: (data: Record<string, any>) => void): void {
  mkdirSync(dir, { recursive: true });
  const data: Record<string, any> = {
    'snapshot.json': {
      generatedAt: at,
      overview: { updatedAt: now - 60_000, index: { price: 25000, changePct: 0.1 }, market: { advancers: 20, decliners: 10 } },
      instruments: [{ symbol: 'ABC', price: 100, change: 5, changePct: 5.26, dayHigh: 101, dayLow: 94, dayVolume: 1000 }],
    },
    'analysis.json': { generatedAt: at, stocks: { ABC: structuredClone(stock) }, sparklines: { ABC: [[now, 100]] } },
    'shareholding.json': {
      generatedAt: at,
      data: {
        ABC: {
          symbol: 'ABC',
          asOf: 'Sep 2026',
          asOfDate: '2026-09-30',
          promoter: 60,
          fii: 10,
          dii: 20,
          government: 0,
          public: 10,
          ratios: { pe: 20, roe: 20, roce: 25, bookValue: 50, dividendYield: 1, high: 120, low: 80 },
          sources: { shareholding: 'https://www.screener.in/company/ABC/consolidated/' },
          fetchedAt: at,
        },
      },
    },
    'concalls.json': {
      generatedAt: at,
      data: {
        ABC: {
          symbol: 'ABC',
          latest: {
            period: 'Oct 2026',
            quarter: 'Q2 FY27',
            eventDate: '2026-10-20',
            url: 'https://example.com/transcript.pdf',
            origin: 'screener',
            sourceLabel: 'Transcript extract',
            summary: 'Revenue grew 12% and operating margin improved to 18% during the quarter.',
            highlights: ['Revenue grew 12%'],
            sections: [{ heading: 'Financial highlights', points: ['Revenue grew 12%'] }],
            tone: 'confident',
            swot: { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
          },
          calls: [],
        },
      },
    },
    'commodity-map.json': {
      generatedAt: at,
      schemaVersion: 1,
      symbols: { ABC: { symbol: 'ABC', name: 'ABC Ltd', links: [], costSplit: null, rawMaterialPct: null, factorLabels: [] } },
    },
    'dependencies.json': {
      generatedAt: at,
      data: {
        ABC: {
          suppliers: [{ name: 'Supplier Ltd', symbol: null, side: 'supplier', evidence: 'Named as a supplier in the annual report.', source: 'Annual Report 2026', sourceUrl: 'https://example.com/ar.pdf', basis: 'disclosed-report', amount: null, share: null }],
          customers: [],
          sources: [{ label: 'Annual Report 2026', url: 'https://example.com/ar.pdf' }],
          checkedAt: at,
          factors: [{ label: 'Input costs', evidence: 'Input cost pressure remains a risk in the annual report.', source: 'Annual Report 2026', sourceUrl: 'https://example.com/ar.pdf' }],
        },
      },
    },
    'news.json': {
      generatedAt: at,
      items: { ABC: [{ title: 'ABC reports steady quarter', source: 'Wire', url: 'https://example.com/news', publishedAt: at, symbol: 'ABC' }] },
    },
    'universe.json': {
      generatedAt: at,
      count: 1,
      stocks: [{ symbol: 'ABC', name: 'ABC Ltd', isin: 'INE002A01018', mktCap: 100 }],
    },
    'sector-analysis.json': {
      generatedAt: at,
      sectors: [{ slug: 'it', name: 'IT', rsScore: 50, momentumScore: 50, rotationScore: 50, quadrant: 'leading', breadth: 50 }],
    },
    'sector-fundamentals.json': {
      generatedAt: at,
      sectors: [{ slug: 'it', name: 'IT' }],
    },
    'fii-dii.json': { generatedAt: at, days: [{ date: '2026-12-01', fiiCash: 100, diiCash: 50 }] },
    'signals.json': { generatedAt: at, data: {} },
    'named-deals.json': { generatedAt: at, days: [] },
    'sector-flows.json': { generatedAt: at, windows: [] },
    'global-context.json': { generatedAt: at },
    'finology-ratios.json': { generatedAt: at, data: {} },
    'sector-news.json': { generatedAt: at, sectors: {} },
    'institutional-activity.json': { generatedAt: at, data: {} },
  };
  mutate?.(data);
  for (const [file, body] of Object.entries(data)) writeFileSync(join(dir, file), JSON.stringify(body));
}

const root = mkdtempSync(join(tmpdir(), 'accuracy-audit-'));
try {
  const cleanDir = join(root, 'clean');
  writeFixture(cleanDir);
  const clean = runAccuracyAudit(cleanDir, now);
  const cleanFailures = clean.checks.filter((c) => c.status === 'fail' || c.status === 'warn').map((c) => `${c.id}:${c.status}:${c.warnings}/${c.errors}`);
  assert.deepEqual(cleanFailures, [], `clean fixture should have no warnings/failures: ${cleanFailures.join(', ')}`);
  assert.ok(clean.score >= 95, `clean fixture score ${clean.score}`);
  assert.ok(clean.checks.some((c) => c.id === 'quote-arithmetic' && c.status === 'pass'));
  assert.ok(clean.provenance.artifacts.length > 5);
  assert.ok(clean.standards.length >= 3);

  const badDir = join(root, 'bad');
  writeFixture(badDir, (d) => {
    d['snapshot.json'].instruments[0].changePct = 99;
    const s = d['analysis.json'].stocks.ABC;
    s.verdict.rating = 'Buy';
    s.verdict.marginOfSafety = -40;
    s.screens.lynch.grade = 'C';
    d['shareholding.json'].data.ABC.promoter = 80;
    d['shareholding.json'].data.ABC.ratios.roe = 35;
    d['concalls.json'].data.ABC.latest.summary = 'Further, pursuant to Regulation 46 of the Listing Regulations, the transcript is available on the website. On behalf of Antique Stock Broking, I welcome you all.';
    d['concalls.json'].data.ABC.latest.origin = undefined;
    d['dependencies.json'].data.ABC.suppliers[0].sourceUrl = undefined;
    d['news.json'].items.ABC.push({ ...d['news.json'].items.ABC[0] });
    d['universe.json'].stocks.push({ symbol: 'ABC', name: 'Duplicate', isin: 'INE002A01018', mktCap: 10 });
  });
  const bad = runAccuracyAudit(badDir, now);
  const byId = new Map(bad.checks.map((c) => [c.id, c]));
  assert.equal(byId.get('quote-arithmetic')?.status, 'fail');
  assert.ok(byId.get('ratio-card-coverage'));
  assert.equal(byId.get('verdict-recompute')?.status, 'fail', 'verdict rating and margin errors should fail');
  assert.equal(byId.get('screener-reconcile')?.status, 'warn', 'holding/ROE mismatch should warn');
  assert.equal(byId.get('concall-summary-accuracy')?.status, 'fail', 'boilerplate summary should fail');
  assert.equal(byId.get('dependency-provenance')?.status, 'warn', 'missing sourceUrl should warn');
  assert.equal(byId.get('uniqueness')?.status, 'fail', 'duplicate symbol, ISIN and headline should fail uniqueness');
  assert.ok((byId.get('uniqueness')?.errors ?? 0) >= 2, 'duplicate universe symbol and ISIN should be errors');
  assert.ok((byId.get('uniqueness')?.warnings ?? 0) >= 1, 'duplicate headline should warn');
  assert.ok((byId.get('shareholding-integrity')?.errors ?? 0) >= 1, 'bucket sum above 100% should error');
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log('accuracy-audit: ok');
