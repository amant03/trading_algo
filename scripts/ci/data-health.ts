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

  const files = report.files.map((file) => ({
    file: file.file,
    present: file.present,
    bytes: file.bytes,
    records: file.records,
    errors: file.issues.filter((issue) => issue.severity === 'error').length,
    warnings: file.issues.filter((issue) => issue.severity === 'warning').length,
  }));

  const freshness = [
    { key: 'snapshot', label: 'Live snapshot', asOf: snapshot?.generatedAt, ageSeconds: ageSeconds(snapshot?.generatedAt, now), maxAgeSeconds: 21600, source: 'snapshot.json' },
    { key: 'quote', label: 'Latest quote stamp', asOf: snapshot?.overview?.updatedAt, ageSeconds: ageSeconds(snapshot?.overview?.updatedAt, now), maxAgeSeconds: 900, source: 'NSE quote overlay' },
    { key: 'analysis', label: 'Fundamentals', asOf: analysis?.generatedAt, ageSeconds: ageSeconds(analysis?.generatedAt, now), maxAgeSeconds: 172800, source: 'analysis.json' },
    { key: 'signals', label: 'Signals', asOf: signals?.generatedAt, ageSeconds: ageSeconds(signals?.generatedAt, now), maxAgeSeconds: 86400, source: 'signals.json' },
    { key: 'news', label: 'News', asOf: news?.generatedAt, ageSeconds: ageSeconds(news?.generatedAt, now), maxAgeSeconds: 86400, source: 'news.json' },
    { key: 'sector', label: 'Sector rotation', asOf: readJson<{ generatedAt?: string }>('sector-analysis.json')?.generatedAt, ageSeconds: ageSeconds(readJson<{ generatedAt?: string }>('sector-analysis.json')?.generatedAt, now), maxAgeSeconds: 86400, source: 'sector-analysis.json' },
    { key: 'flows', label: 'FII/DII flows', asOf: readJson<{ generatedAt?: string }>('fii-dii.json')?.generatedAt, ageSeconds: ageSeconds(readJson<{ generatedAt?: string }>('fii-dii.json')?.generatedAt, now), maxAgeSeconds: 86400, source: 'fii-dii.json' },
    { key: 'institutional', label: 'Institutional activity', asOf: readJson<{ generatedAt?: string }>('institutional-activity.json')?.generatedAt, ageSeconds: ageSeconds(readJson<{ generatedAt?: string }>('institutional-activity.json')?.generatedAt, now), maxAgeSeconds: 604800, source: 'institutional-activity.json' },
    { key: 'perplexity', label: 'Perplexity sections', asOf: readJson<{ generatedAt?: string }>('perplexity-finance.json')?.generatedAt, ageSeconds: ageSeconds(readJson<{ generatedAt?: string }>('perplexity-finance.json')?.generatedAt, now), maxAgeSeconds: 86400, source: 'perplexity-finance.json' },
    { key: 'ratings', label: 'Named deals', asOf: readJson<{ generatedAt?: string }>('named-deals.json')?.generatedAt, ageSeconds: ageSeconds(readJson<{ generatedAt?: string }>('named-deals.json')?.generatedAt, now), maxAgeSeconds: 86400, source: 'named-deals.json' },
    { key: 'global', label: 'Global lens', asOf: readJson<{ generatedAt?: string }>('global-context.json')?.generatedAt, ageSeconds: ageSeconds(readJson<{ generatedAt?: string }>('global-context.json')?.generatedAt, now), maxAgeSeconds: 86400, source: 'global-context.json' },
  ];

  const quotes = checkQuotes(snapshot?.instruments ?? []);
  const body = {
    generatedAt: new Date(now).toISOString(),
    summary: {
      files: report.files.length,
      present: report.files.filter((file) => file.present).length,
      errors: report.errors,
      warnings: report.warnings,
      quotes: { sampled: quotes.sampled, passed: quotes.passed, failed: quotes.failed },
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
    latencyEndpoints: [
      { label: 'Snapshot', url: '/snapshot.json' },
      { label: 'Health report', url: '/data-health.json' },
      { label: 'Sector analysis', url: '/sector-analysis.json' },
      { label: 'Chart API', url: '/api/chart?symbol=RELIANCE&range=1d' },
    ],
    note: 'Accuracy checks cover artifact structure, quote arithmetic and freshness. They cannot prove a vendor price is the exchange truth; the NSE quote and the filing remain the authority.',
  };

  writeFileSync(OUT, `${JSON.stringify(body)}\n`);
  console.log(
    `data-health: ${body.summary.present}/${body.summary.files} files · ${body.summary.errors} errors · ${body.summary.warnings} warnings · quotes ${body.summary.quotes.passed}/${body.summary.quotes.sampled} · -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main();
