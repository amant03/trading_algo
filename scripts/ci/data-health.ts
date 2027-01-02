/**
 * Website data-health snapshot for the Data Health page.
 *
 * Runs the artifact validator, checks quote arithmetic in snapshot.json,
 * records freshness of each public artifact, and lists the endpoints the page
 * probes for latency.
 *
 * Writes: frontend/public/data-health.json
 * Run: npx tsx scripts/ci/data-health.ts
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAccuracyAudit } from './accuracy-audit.ts';
import { validateArtifactSet } from './validate-artifacts.ts';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = join(PUB, 'data-health.json');

interface Instrument {
  symbol?: string;
  price?: number;
  change?: number;
  changePct?: number;
  dayHigh?: number;
  dayLow?: number;
}

interface Snapshot {
  generatedAt?: string;
  overview?: { updatedAt?: number; index?: { ts?: number; price?: number; prevClose?: number } };
  instruments?: Instrument[];
}

function readJson<T>(name: string): T | null {
  const path = join(PUB, name);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

function timestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function ageSeconds(value: unknown, now: number): number | null {
  const at = timestamp(value);
  return at === null ? null : Math.round((now - at) / 1000);
}

function checkQuotes(instruments: Instrument[]): {
  sampled: number;
  passed: number;
  failed: number;
  examples: { symbol: string; issue: string }[];
} {
  let passed = 0;
  const examples: { symbol: string; issue: string }[] = [];
  for (const row of instruments) {
    const symbol = row.symbol ?? '?';
    const price = row.price;
    const high = row.dayHigh;
    const low = row.dayLow;
    const change = row.change;
    const changePct = row.changePct;
    const issues: string[] = [];
    if (typeof price !== 'number' || !(price > 0)) issues.push('price is missing or not positive');
    if (typeof high === 'number' && typeof low === 'number' && high < low) issues.push('day high is below day low');
    if (typeof price === 'number' && typeof high === 'number' && price > high * 1.005) issues.push('price is above day high');
    if (typeof price === 'number' && typeof low === 'number' && price < low * 0.995) issues.push('price is below day low');
    if (typeof price === 'number' && typeof change === 'number' && typeof changePct === 'number') {
      const prev = price - change;
      if (prev > 0) {
        const expected = (change / prev) * 100;
        if (Math.abs(expected - changePct) > 0.15) issues.push('change percent does not match change / previous close');
      }
    }
    if (issues.length) {
      if (examples.length < 8) examples.push({ symbol, issue: issues.join('; ') });
    } else {
      passed += 1;
    }
  }
  return { sampled: instruments.length, passed, failed: instruments.length - passed, examples };
}

function main(): void {
  const now = Date.now();
  const snapshot = readJson<Snapshot>('snapshot.json');
  const analysis = readJson<{ stocks?: Record<string, unknown>; generatedAt?: string }>('analysis.json');
  const universe = readJson<{ stocks?: unknown[] } | unknown[]>('universe.json');
  const signals = readJson<{ generatedAt?: string; data?: Record<string, unknown>; symbols?: Record<string, unknown> }>('signals.json');
  const news = readJson<{ generatedAt?: string; items?: Record<string, unknown> }>('news.json');
  const report = validateArtifactSet(PUB);
  const accuracy = runAccuracyAudit(PUB, now);
  const nowIso = new Date(now).toISOString();

  const files = report.files.map((file) => ({
    file: file.file,
    present: file.present,
    bytes: file.bytes,
    records: file.records,
    errors: file.issues.filter((issue) => issue.severity === 'error').length,
    warnings: file.issues.filter((issue) => issue.severity === 'warning').length,
  }));

  const freshnessRow = (key: string, label: string, asOf: unknown, maxAgeSeconds: number, source: string) => ({
    key,
    label,
    asOf: asOf as string | number | null,
    ageSeconds: ageSeconds(asOf, now),
    maxAgeSeconds,
    source,
  });
  const concalls = readJson<{ generatedAt?: string }>('concalls.json');
  const dependencies = readJson<{ generatedAt?: string }>('dependencies.json');
  const commodityMap = readJson<{ generatedAt?: string }>('commodity-map.json');
  const shareholding = readJson<{ generatedAt?: string }>('shareholding.json');
  const finology = readJson<{ generatedAt?: string }>('finology-ratios.json');
  const sectorNews = readJson<{ generatedAt?: string }>('sector-news.json');
  const companyFacts = readJson<{ generatedAt?: string }>('company-facts.json');
  const revenueGeography = readJson<{ generatedAt?: string }>('revenue-geography.json');
  const freshness = [
    freshnessRow('snapshot', 'Live snapshot', snapshot?.generatedAt, 43200, 'snapshot.json'),
    freshnessRow('quote', 'Latest quote stamp', snapshot?.overview?.updatedAt, 900, 'NSE quote overlay'),
    freshnessRow('analysis', 'Fundamentals', analysis?.generatedAt, 172800, 'analysis.json'),
    freshnessRow('shareholding', 'Shareholding', shareholding?.generatedAt, 864000, 'shareholding.json'),
    freshnessRow('signals', 'Signals', signals?.generatedAt, 86400, 'signals.json'),
    freshnessRow('news', 'News', news?.generatedAt, 86400, 'news.json'),
    freshnessRow('concalls', 'Concall reads', concalls?.generatedAt, 172800, 'concalls.json'),
    freshnessRow('dependencies', 'Supply-chain map', dependencies?.generatedAt, 172800, 'dependencies.json'),
    freshnessRow('commodityMap', 'Commodity & cost map', commodityMap?.generatedAt, 691200, 'commodity-map.json'),
    freshnessRow('sector', 'Sector rotation', readJson<{ generatedAt?: string }>('sector-analysis.json')?.generatedAt, 129600, 'sector-analysis.json'),
    freshnessRow('sectorFundamentals', 'Sector fundamentals + pulse', readJson<{ generatedAt?: string }>('sector-fundamentals.json')?.generatedAt, 129600, 'sector-fundamentals.json'),
    freshnessRow('sectorNews', 'Sector news', sectorNews?.generatedAt, 129600, 'sector-news.json'),
    freshnessRow('flows', 'FII/DII flows', readJson<{ generatedAt?: string }>('fii-dii.json')?.generatedAt, 129600, 'fii-dii.json'),
    freshnessRow('sectorFlows', 'Sector FII/DII flows', readJson<{ generatedAt?: string }>('sector-flows.json')?.generatedAt, 129600, 'sector-flows.json'),
    freshnessRow('institutional', 'Institutional activity', readJson<{ generatedAt?: string }>('institutional-activity.json')?.generatedAt, 864000, 'institutional-activity.json'),
    freshnessRow('perplexity', 'Perplexity sections', readJson<{ generatedAt?: string }>('perplexity-finance.json')?.generatedAt, 86400, 'perplexity-finance.json'),
    freshnessRow('ratings', 'Named deals', readJson<{ generatedAt?: string }>('named-deals.json')?.generatedAt, 129600, 'named-deals.json'),
    freshnessRow('global', 'Global lens', readJson<{ generatedAt?: string }>('global-context.json')?.generatedAt, 129600, 'global-context.json'),
    freshnessRow('finology', 'Finology ratios', finology?.generatedAt, 691200, 'finology-ratios.json'),
    freshnessRow('companyFacts', 'Company facts', companyFacts?.generatedAt, 3024000, 'company-facts.json'),
    freshnessRow('revenueGeography', 'Revenue by country', revenueGeography?.generatedAt, 3024000, 'revenue-geography.json'),
  ];

  const quotes = checkQuotes(snapshot?.instruments ?? []);
  const checks = accuracy.checks;
  const passedChecks = checks.filter((c) => c.status === 'pass').length;
  const failedChecks = checks.filter((c) => c.status === 'fail').length;
  const warnedChecks = checks.filter((c) => c.status === 'warn').length;
  const skippedChecks = checks.filter((c) => c.status === 'skip').length;
  const body = {
    generatedAt: nowIso,
    summary: {
      files: report.files.length,
      present: report.files.filter((file) => file.present).length,
      errors: report.errors,
      warnings: report.warnings,
      score: accuracy.score,
      quotes: { sampled: quotes.sampled, passed: quotes.passed, failed: quotes.failed },
      checks: {
        total: checks.length,
        passed: passedChecks,
        warnings: warnedChecks,
        failed: failedChecks,
        skipped: skippedChecks,
      },
    },
    coverage: {
      instruments: snapshot?.instruments?.length ?? 0,
      analysis: analysis?.stocks ? Object.keys(analysis.stocks).length : 0,
      universe: Array.isArray(universe) ? universe.length : universe?.stocks ? universe.stocks.length : 0,
      signalSymbols: signals?.data ? Object.keys(signals.data).length : signals?.symbols ? Object.keys(signals.symbols).length : 0,
      newsSymbols: news?.items ? Object.keys(news.items).length : 0,
    },
    files,
    freshness,
    quotes,
    checks,
    dimensions: accuracy.dimensions,
    issues: accuracy.issues,
    provenance: accuracy.provenance,
    standards: accuracy.standards,
    latencyEndpoints: [
      { label: 'Snapshot', url: '/snapshot.json' },
      { label: 'Health report', url: '/data-health.json' },
      { label: 'Sector analysis', url: '/sector-analysis.json' },
      { label: 'Chart API', url: '/api/chart?symbol=RELIANCE&range=1d' },
    ],
    note: 'Data accuracy checks recompute and cross-reconcile displayed values across artifacts and independent providers (NSE/BSE > Screener > Finology/Yahoo). They cannot prove a vendor price is the exchange truth; the exchange quote and the filing remain the authority.',
  };

  writeFileSync(OUT, `${JSON.stringify(body)}\n`);
  console.log(
    `data-health: ${body.summary.present}/${body.summary.files} files · ${body.summary.errors} errors · ${body.summary.warnings} warnings · accuracy score ${accuracy.score}/100 · checks ${passedChecks} pass / ${warnedChecks} warn / ${failedChecks} fail · quotes ${body.summary.quotes.passed}/${body.summary.quotes.sampled} · -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main();
