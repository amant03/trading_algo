/**
 * Backfill missing statement views (standalone / consolidated) for covered stocks.
 *
 * Many older carried analysis entries were created before Screener pages were
 * parsed with both statement views, so the stock page could only offer one
 * basis. This script refreshes a market-cap-ordered batch from Screener,
 * merges any missing view into analysis.json, re-applies the sector basis
 * default, and heals the model fields with audit-basis's heal pass.
 *
 * Run: npx tsx scripts/ci/backfill-basis.ts
 *
 * Env:
 *   BASIS_BACKFILL_BATCH        symbols per run (default 250)
 *   BASIS_BACKFILL_CONCURRENCY  parallel symbols (default 2)
 *   BASIS_BACKFILL_GAP_MS       pause between requests (default 150)
 *   BASIS_BACKFILL_ANALYSIS     analysis.json path
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchScreenerFundamentals, type ConsolidationView } from '../../frontend/src/lib/funda.ts';
import { healAnalysis } from './audit-basis.ts';

const PUB = join(process.cwd(), 'frontend', 'public');
const ANALYSIS_FILE = process.env.BASIS_BACKFILL_ANALYSIS || join(PUB, 'analysis.json');
const RATIOS_FILE = process.env.BASIS_BACKFILL_RATIOS || join(PUB, 'finology-ratios.json');
const REPORT_FILE = process.env.BASIS_BACKFILL_OUT || join(process.cwd(), 'reports', 'basis-backfill.json');
const REPORT_MD = process.env.BASIS_BACKFILL_MD || join(process.cwd(), 'reports', 'basis-backfill.md');

const BATCH = Math.max(0, Number(process.env.BASIS_BACKFILL_BATCH ?? 250) || 250);
const CONCURRENCY = Math.max(1, Number(process.env.BASIS_BACKFILL_CONCURRENCY ?? 2) || 2);
const GAP_MS = Math.max(0, Number(process.env.BASIS_BACKFILL_GAP_MS ?? 150) || 150);

interface StockLike {
  symbol?: string;
  marketCap?: number | null;
  name?: string | null;
  sector?: string | null;
  industry?: string | null;
  financials?: {
    symbol?: string;
    name?: string | null;
    broadSector?: string | null;
    sector?: string | null;
    industry?: string | null;
    sectorKind?: string;
    defaultView?: ConsolidationView;
    views?: Partial<Record<ConsolidationView, unknown>>;
    finology?: unknown;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

interface AnalysisLike {
  generatedAt?: string;
  stocks?: Record<string, StockLike>;
  [key: string]: unknown;
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as T;
  } catch {
    return null;
  }
}

function writeJsonAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value)}\n`);
  renameSync(tmp, path);
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  const analysis = readJson<AnalysisLike>(ANALYSIS_FILE);
  if (!analysis?.stocks) throw new Error(`analysis file not found or invalid: ${ANALYSIS_FILE}`);
  const stocks = analysis.stocks;
  const targets = Object.entries(stocks)
    .filter(([, stock]) => {
      const fin = stock?.financials;
      if (!fin?.views) return false;
      const keys = (['consolidated', 'standalone'] as ConsolidationView[]).filter((view) => Boolean(fin.views?.[view]));
      return keys.length === 1;
    })
    .sort((a, b) => Number(b[1]?.marketCap ?? 0) - Number(a[1]?.marketCap ?? 0))
    .slice(0, BATCH)
    .map(([symbol]) => symbol.trim().toUpperCase());

  console.log(`backfill-basis: ${targets.length}/${BATCH} target symbols (batch=${BATCH}, concurrency=${CONCURRENCY})`);
  const added: { symbol: string; view: ConsolidationView }[] = [];
  const failed: string[] = [];
  let next = 0;

  const worker = async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= targets.length) return;
      const symbol = targets[index];
      try {
        const sf = await fetchScreenerFundamentals(symbol, 12_000);
        if (sf) {
          const stock = stocks[symbol] ?? Object.values(stocks).find((s) => s?.symbol?.toUpperCase() === symbol);
          if (stock?.financials) {
            const fin = stock.financials;
            fin.views ??= {};
            for (const view of ['consolidated', 'standalone'] as ConsolidationView[]) {
              const src = sf.views[view];
              if (!src) continue;
              if (!fin.views[view]) {
                fin.views[view] = src;
                added.push({ symbol, view });
              }
            }
            if (!fin.sectorKind && sf.sectorKind) fin.sectorKind = sf.sectorKind;
            if (!fin.broadSector && sf.broadSector) fin.broadSector = sf.broadSector;
            if (!fin.sector && sf.sector) fin.sector = sf.sector;
            if (!fin.industry && sf.industry) fin.industry = sf.industry;
            if (!fin.name && sf.name) fin.name = sf.name;
          }
        }
      } catch {
        failed.push(symbol);
      }
      if (GAP_MS > 0) await sleep(GAP_MS);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, targets.length)) }, worker));

  const ratios = readJson<any>(RATIOS_FILE);
  const healed = healAnalysis(
    analysis as unknown as Parameters<typeof healAnalysis>[0],
    ratios as Parameters<typeof healAnalysis>[1],
  );
  analysis.generatedAt = new Date().toISOString();
  if (added.length || healed.changed.length) writeJsonAtomic(ANALYSIS_FILE, analysis);
  if (ratios && healed.prunedArtifacts.length) writeJsonAtomic(RATIOS_FILE, ratios);

  const report = {
    generatedAt: new Date().toISOString(),
    batch: targets.length,
    addedViews: added.length,
    added,
    failed,
    healed: healed.changed.length,
    clearedFinology: healed.clearedFinology,
    prunedArtifacts: healed.prunedArtifacts,
    remainingSingleView: Object.values(stocks).filter((stock) => {
      const keys = (['consolidated', 'standalone'] as ConsolidationView[]).filter((view) => Boolean(stock?.financials?.views?.[view]));
      return keys.length === 1;
    }).length,
  };
  writeJsonAtomic(REPORT_FILE, report);
  mkdirSync(dirname(REPORT_MD), { recursive: true });
  writeFileSync(
    REPORT_MD,
    [
      '# Statement-basis backfill',
      '',
      `- Batch targets: ${report.batch}`,
      `- Views added: ${report.addedViews}`,
      `- Model entries healed: ${report.healed}`,
      `- Remaining single-view stocks: ${report.remainingSingleView}`,
      `- Failed fetches: ${failed.length}`,
      '',
      ...added.slice(0, 60).map((row) => `- ${row.symbol}: added ${row.view}`),
      '',
    ].join('\n'),
  );
  console.log(
    `backfill-basis: added ${added.length} views · healed ${healed.changed.length} · failed ${failed.length} · remaining single-view ${report.remainingSingleView}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('backfill-basis failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
