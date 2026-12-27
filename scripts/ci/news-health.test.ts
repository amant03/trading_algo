// Regression: the health check must flag stale/incomplete scraping and a
// missing Finance sector or required company (MAHABANK) rather than stay green,
// and stay quiet when the nightly full run, news, Finance wires and workflow
// all succeeded.
import { evaluateNewsHealth } from './news-health.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const now = Date.parse('2026-12-28T05:00:00Z');
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const HOUR = 3_600_000;

function healthyNews() {
  const item = (title: string, source = 'Google News', x = false) => ({
    title,
    source,
    url: 'https://example.com/news',
    publishedAt: iso(2 * HOUR),
    ...(x ? { via: 'x' } : {}),
  });
  return {
    generatedAt: iso(1 * HOUR),
    symbols: 1200,
    cursor: 0,
    meta: {
      totalSymbols: 5180,
      checkedSymbols: 1000,
      fullCoverage: false,
      lastFullRunAt: iso(2 * HOUR),
      queries: 2000,
      failedQueries: 4,
      emptyQueries: 800,
      fetchedArticles: 900,
      symbolsWithNews: 1200,
      failedSymbols: 0,
      failedSymbolsSample: [],
      xFetched: 200,
      xMatched: 30,
      xSearchFetched: 300,
      xSearchMatched: 60,
      xArticles: 301,
      xSymbols: 301,
      directFeedsOk: 8,
      directFeedsFailed: 0,
      directFetched: 300,
      directMatched: 120,
      distinctSources: 30,
      durationMs: 60_000,
    },
    items: {
      MAHABANK: [item('Bank of Maharashtra fraud: RBI seeks details', 'X', true)],
      RELIANCE: [item('Reliance Industries shares gain', 'Economic Times Markets')],
      HDFCBANK: [item('HDFC Bank Q3 results')],
      TCS: [item('TCS wins deal')],
      SBIN: [item('State Bank of India news')],
      ...Object.fromEntries(
        Array.from({ length: 300 }, (_, i) => {
          const x = i < 300;
          const source = i % 5 === 0 ? 'X' : `Source ${i % 25}`;
          return [`DUMMY${i}`, [item(`Company ${i} shares move`, source, x)]];
        }),
      ),
    },
  };
}

function healthySectorNews() {
  const row = (kind: 'sector' | 'member', i: number) => ({
    title: `${kind} headline ${i}`,
    source: 'Google News',
    url: 'https://example.com/sector',
    publishedAt: iso(2 * HOUR),
    symbols: kind === 'member' ? ['SBIN'] : [],
    kind,
  });
  const sectors: Record<string, unknown[]> = {};
  for (let i = 0; i < 20; i += 1) sectors[`Sector ${i}`] = [row('member', i)];
  sectors.Finance = [
    ...Array.from({ length: 6 }, (_, i) => row('sector', i)),
    ...Array.from({ length: 10 }, (_, i) => row('member', 100 + i)),
  ];
  return {
    generatedAt: iso(1 * HOUR),
    sectorCount: 20,
    meta: { wireQueries: 40, wireFailedQueries: 0 },
    sectors,
  };
}

const healthyWorkflow = {
  latestCompleted: {
    conclusion: 'success',
    created_at: iso(2 * HOUR),
    html_url: 'https://github.com/amant03/trading_algo/actions/runs/1',
  },
};

const healthy = evaluateNewsHealth({
  now,
  news: healthyNews(),
  sectorNews: healthySectorNews(),
  workflow: healthyWorkflow,
});
assert(healthy.status === 'PASS' && healthy.ok, `healthy fixture must PASS: ${JSON.stringify(healthy.findings)}`);

// Stale news.json -> fail.
const staleNews = healthyNews();
staleNews.generatedAt = iso(40 * HOUR);
const stale = evaluateNewsHealth({ now, news: staleNews, sectorNews: healthySectorNews(), workflow: healthyWorkflow });
assert(!stale.ok && stale.findings.some((f) => f.code === 'news_stale'), 'stale news must fail');

// Missing MAHABANK / required symbol bucket -> fail.
const missingMaha = healthyNews();
delete (missingMaha.items as Record<string, unknown>).MAHABANK;
const missing = evaluateNewsHealth({ now, news: missingMaha, sectorNews: healthySectorNews(), workflow: healthyWorkflow });
assert(!missing.ok && missing.findings.some((f) => f.code === 'required_symbols_missing'), 'missing MAHABANK must fail');

// Full-universe nightly run not completed -> fail.
const noFullRun = healthyNews();
noFullRun.meta.lastFullRunAt = iso(32 * HOUR);
const missedFull = evaluateNewsHealth({ now, news: noFullRun, sectorNews: healthySectorNews(), workflow: healthyWorkflow });
assert(!missedFull.ok && missedFull.findings.some((f) => f.code === 'full_run_stale'), 'stale full run must fail');

// High query failure rate -> fail.
const failingQueries = healthyNews();
failingQueries.meta.failedQueries = 400;
const queryFail = evaluateNewsHealth({ now, news: failingQueries, sectorNews: healthySectorNews(), workflow: healthyWorkflow });
assert(!queryFail.ok && queryFail.findings.some((f) => f.code === 'news_query_failures'), 'query failure rate must fail');

// Finance sector missing or only member items (no wires) -> fail.
const noFinance = healthySectorNews();
delete (noFinance.sectors as Record<string, unknown>).Finance;
const noFin = evaluateNewsHealth({ now, news: healthyNews(), sectorNews: noFinance, workflow: healthyWorkflow });
assert(!noFin.ok && noFin.findings.some((f) => f.code === 'finance_sector_missing'), 'missing Finance must fail');

const noWires = healthySectorNews();
noWires.sectors.Finance = noWires.sectors.Finance.filter((row: any) => row.kind === 'member');
const noWire = evaluateNewsHealth({ now, news: healthyNews(), sectorNews: noWires, workflow: healthyWorkflow });
assert(!noWire.ok && noWire.findings.some((f) => f.code === 'finance_wires_missing'), 'Finance wires missing must fail');

// Latest scheduled workflow run failed / cancelled -> fail.
const badWorkflow = evaluateNewsHealth({
  now,
  news: healthyNews(),
  sectorNews: healthySectorNews(),
  workflow: { latestCompleted: { ...healthyWorkflow.latestCompleted, conclusion: 'failure' } },
});
assert(!badWorkflow.ok && badWorkflow.findings.some((f) => f.code === 'workflow_not_success'), 'failed workflow must fail');

// Small scraper universe (only analyst slice) -> fail.
const smallUniverse = healthyNews();
smallUniverse.meta.totalSymbols = 1400;
const small = evaluateNewsHealth({ now, news: smallUniverse, sectorNews: healthySectorNews(), workflow: healthyWorkflow });
assert(!small.ok && small.findings.some((f) => f.code === 'news_universe_small'), 'old analyst-only universe must fail');

// X/Twitter coverage disappeared -> fail.
const noX = healthyNews();
for (const rows of Object.values(noX.items)) {
  for (const row of rows as Array<Record<string, unknown>>) delete row.via;
}
const noXReport = evaluateNewsHealth({ now, news: noX, sectorNews: healthySectorNews(), workflow: healthyWorkflow });
assert(!noXReport.ok && noXReport.findings.some((f) => f.code === 'x_news_missing'), 'missing X news must fail');

// Direct publisher feeds all failed / X public search empty -> fail.
const noFeeds = healthyNews();
noFeeds.meta.directFeedsOk = 0;
noFeeds.meta.directFeedsFailed = 8;
noFeeds.meta.xSearchFetched = 0;
const feedReport = evaluateNewsHealth({ now, news: noFeeds, sectorNews: healthySectorNews(), workflow: healthyWorkflow });
assert(feedReport.findings.some((f) => f.code === 'direct_feeds_failed'), 'failed direct feeds must fail');
assert(feedReport.findings.some((f) => f.code === 'x_search_empty'), 'empty X search must fail');

console.log('news-health: ok');
