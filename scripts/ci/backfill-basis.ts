/**
 * Backfill missing statement views (standalone / consolidated) for covered stocks.
 *
 * Older carried analysis entries were created before Screener pages were parsed
 * with both statement views, so the stock page could only offer one basis. This
 * fetches only the MISSING page for each symbol (one request instead of two),
 * with retries and the public HTML reader fallback when Screener blocks direct
 * requests, merges the missing view into analysis.json, re-applies the sector
 * basis default and heals the model fields.
 *
 * Run: npx tsx scripts/ci/backfill-basis.ts
 *
 * Env:
 *   BASIS_BACKFILL_BATCH        symbols per run (default 250; 0 = all)
 *   BASIS_BACKFILL_CONCURRENCY  parallel symbols (default 1; keep 1 for Screener)
 *   BASIS_BACKFILL_GAP_MS       pause between direct requests (default 350)
 *   BASIS_BACKFILL_READER_GAP_MS pause between reader requests (default 3500)
 *   BASIS_BACKFILL_READER=0     disable r.jina.ai reader fallback
 *   BASIS_BACKFILL_SYMBOLS      optional comma-separated symbol override
 *   BASIS_BACKFILL_ANALYSIS     analysis.json path
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyScreenerPage,
  parseScreenerViewFromHtml,
  screenerSymbolCandidates,
  type ConsolidationView,
} from '../../frontend/src/lib/funda.ts';
import { healAnalysis } from './audit-basis.ts';

const PUB = join(process.cwd(), 'frontend', 'public');
const ANALYSIS_FILE = process.env.BASIS_BACKFILL_ANALYSIS || join(PUB, 'analysis.json');
const RATIOS_FILE = process.env.BASIS_BACKFILL_RATIOS || join(PUB, 'finology-ratios.json');
const REPORT_FILE = process.env.BASIS_BACKFILL_OUT || join(process.cwd(), 'reports', 'basis-backfill.json');
const REPORT_MD = process.env.BASIS_BACKFILL_MD || join(process.cwd(), 'reports', 'basis-backfill.md');

const batchRaw = process.env.BASIS_BACKFILL_BATCH;
const BATCH = batchRaw === undefined ? 250 : Math.max(0, Number(batchRaw) || 0);
const CONCURRENCY = Math.max(1, Number(process.env.BASIS_BACKFILL_CONCURRENCY ?? 1) || 1);
const GAP_MS = Math.max(0, Number(process.env.BASIS_BACKFILL_GAP_MS ?? 350) || 350);
const READER_GAP_MS = Math.max(0, Number(process.env.BASIS_BACKFILL_READER_GAP_MS ?? 3500) || 3500);
const COOLDOWN_MS = Math.max(0, Number(process.env.BASIS_BACKFILL_COOLDOWN_MS ?? 45000) || 45000);
const READER_ENABLED = process.env.BASIS_BACKFILL_READER !== '0';
const ONLY = (process.env.BASIS_BACKFILL_SYMBOLS ?? '')
  .split(',')
  .map((s) => s.trim().toUpperCase())
  .filter(Boolean);

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SCREENER = 'https://www.screener.in';
const READER = 'https://r.jina.ai/';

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
    views?: Partial<Record<ConsolidationView, any>>;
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

function missingView(stock: StockLike): ConsolidationView | null {
  const views = stock.financials?.views ?? {};
  const hasC = Boolean(views.consolidated);
  const hasS = Boolean(views.standalone);
  if (hasC && !hasS) return 'standalone';
  if (hasS && !hasC) return 'consolidated';
  return null;
}

function viewHasData(view: ReturnType<typeof parseScreenerViewFromHtml>): boolean {
  return Boolean(
    view.pl?.years?.length ||
      view.cf?.years?.length ||
      view.quarters?.years?.length ||
      view.ranges?.length ||
      view.snapshot?.pe != null ||
      view.snapshot?.bookValue != null,
  );
}

class ScreenerViewFetcher {
  private readerMode = false;
  private consecutiveBlocks = 0;
  private cooldowns = 0;
  private readerChain: Promise<void> = Promise.resolve();

  private paceReader(): Promise<void> {
    const run = this.readerChain.then(() => sleep(READER_GAP_MS));
    this.readerChain = run.then(() => undefined, () => undefined);
    return run;
  }

  private async direct(url: string): Promise<{ html: string | null; blocked: boolean }> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', Referer: `${SCREENER}/` },
          signal: AbortSignal.timeout(15_000),
        });
        if (res.ok) return { html: await res.text(), blocked: false };
        if (res.status === 403 || res.status === 429 || res.status === 503) {
          if (attempt === 0) {
            await sleep(1500);
            continue;
          }
          return { html: null, blocked: true };
        }
        return { html: null, blocked: false };
      } catch {
        if (attempt === 0) await sleep(800);
      }
    }
    return { html: null, blocked: false };
  }

  private async reader(url: string): Promise<string | null> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) await sleep(Math.min(20_000, 4_000 * attempt));
      await this.paceReader();
      try {
        const res = await fetch(`${READER}${url}`, {
          headers: {
            'User-Agent': UA,
            Accept: 'text/html,application/xhtml+xml',
            'X-Return-Format': 'html',
            Referer: `${SCREENER}/`,
          },
          signal: AbortSignal.timeout(45_000),
        });
        if (res.status === 429 || res.status === 503) continue;
        if (!res.ok) return null;
        return await res.text();
      } catch {
        // retry
      }
    }
    return null;
  }

  async fetchPage(url: string): Promise<{ html: string | null; blocked: boolean }> {
    if (!this.readerMode) {
      let direct = await this.direct(url);
      this.consecutiveBlocks = direct.html ? 0 : direct.blocked ? this.consecutiveBlocks + 1 : 0;
      if (!direct.html && direct.blocked && this.consecutiveBlocks >= 2 && this.cooldowns < 4) {
        // Screener rate-limits after a few hundred direct requests. Cool down
        // and keep using direct HTTP before paying the slow reader proxy.
        this.cooldowns += 1;
        this.consecutiveBlocks = 0;
        console.log(
          `backfill-basis: Screener rate-limited (cooldown ${Math.round(COOLDOWN_MS / 1000)}s, try ${this.cooldowns}/4)`,
        );
        await sleep(COOLDOWN_MS);
        direct = await this.direct(url);
        this.cooldowns = direct.html ? 0 : this.cooldowns;
        this.consecutiveBlocks = direct.html ? 0 : this.consecutiveBlocks + 1;
      }
      if (direct.html) return direct;
      if (this.consecutiveBlocks >= 2) {
        this.readerMode = true;
        console.log('backfill-basis: Screener still blocking; switching to HTML reader proxy');
      }
    }
    if (!READER_ENABLED) return { html: null, blocked: true };
    const html = await this.reader(url);
    return { html, blocked: !html };
  }
}

async function main(): Promise<void> {
  const analysis = readJson<AnalysisLike>(ANALYSIS_FILE);
  if (!analysis?.stocks) throw new Error(`analysis file not found or invalid: ${ANALYSIS_FILE}`);
  const stocks = analysis.stocks;
  const allTargets = Object.entries(stocks)
    .filter(([, stock]) => missingView(stock) != null)
    .sort((a, b) => Number(b[1]?.marketCap ?? 0) - Number(a[1]?.marketCap ?? 0));
  const selected = ONLY.length
    ? allTargets.filter(([symbol]) => ONLY.includes(symbol.trim().toUpperCase()))
    : BATCH > 0
      ? allTargets.slice(0, BATCH)
      : allTargets;

  console.log(
    `backfill-basis: ${selected.length} targets (of ${allTargets.length} single-view; batch=${BATCH}, concurrency=${CONCURRENCY})`,
  );
  const added: { symbol: string; view: ConsolidationView }[] = [];
  const failed: string[] = [];
  const noOtherView: { symbol: string; view: ConsolidationView }[] = [];
  let next = 0;
  const fetcher = new ScreenerViewFetcher();
  const checkpoint = () => {
    if (!added.length) return;
    analysis.generatedAt = new Date().toISOString();
    writeJsonAtomic(ANALYSIS_FILE, analysis);
  };

  // Shared paced work queue (keeps a single reader-chain regardless of concurrency).
  const worker = async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= selected.length) return;
      const [rawSymbol, stock] = selected[index];
      const symbol = (stock.symbol || rawSymbol).trim().toUpperCase();
      const wanted = missingView(stock);
      if (!wanted) continue;
      try {
        // Try the NSE symbol first, then Screener's renamed-ticker alias
        // (TATAMOTORS -> TMCV, HEG -> HEGRAPHITE, ...).
        let fetchedHtml: string | null = null;
        let lastBlocked = false;
        for (const candidate of screenerSymbolCandidates(symbol)) {
          const url =
            wanted === 'consolidated'
              ? `${SCREENER}/company/${encodeURIComponent(candidate)}/consolidated/`
              : `${SCREENER}/company/${encodeURIComponent(candidate)}/`;
          const page = await fetcher.fetchPage(url);
          lastBlocked = page.blocked;
          if (!page.html) continue;
          const kind: ConsolidationView = classifyScreenerPage(page.html) ?? wanted;
          if (kind !== wanted) continue;
          const parsed = parseScreenerViewFromHtml(page.html, wanted);
          if (!viewHasData(parsed)) continue;
          fetchedHtml = page.html;
          const fin = (stock.financials ??= { symbol, name: stock.name ?? null, defaultView: wanted, views: {} });
          fin.views ??= {};
          fin.views[wanted] = parsed;
          if (!fin.sectorKind) fin.sectorKind = undefined;
          added.push({ symbol, view: wanted });
          console.log(`backfill-basis: ${symbol} +${wanted}`);
          if (added.length % 40 === 0) checkpoint();
          break;
        }
        if (!fetchedHtml) {
          if (lastBlocked) failed.push(symbol);
          else noOtherView.push({ symbol, view: wanted });
        }
      } catch {
        failed.push(symbol);
      }
      if (GAP_MS > 0) await sleep(GAP_MS);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, selected.length)) }, worker));

  const ratios = readJson<any>(RATIOS_FILE);
  const healed = healAnalysis(
    analysis as unknown as Parameters<typeof healAnalysis>[0],
    ratios as Parameters<typeof healAnalysis>[1],
  );
  analysis.generatedAt = new Date().toISOString();
  if (added.length || healed.changed.length) writeJsonAtomic(ANALYSIS_FILE, analysis);
  if (ratios && healed.prunedArtifacts.length) writeJsonAtomic(RATIOS_FILE, ratios);

  const remainingSingleView = Object.values(stocks).filter((stock) => missingView(stock) != null).length;
  const report = {
    generatedAt: new Date().toISOString(),
    batch: selected.length,
    totalSingleViewBefore: allTargets.length,
    addedViews: added.length,
    added,
    noOtherView,
    failed,
    healed: healed.changed.length,
    clearedFinology: healed.clearedFinology,
    prunedArtifacts: healed.prunedArtifacts,
    remainingSingleView,
  };
  writeJsonAtomic(REPORT_FILE, report);
  mkdirSync(dirname(REPORT_MD), { recursive: true });
  writeFileSync(
    REPORT_MD,
    [
      '# Statement-basis backfill',
      '',
      `- Single-view stocks before: ${allTargets.length}`,
      `- Batch targets: ${report.batch}`,
      `- Views added: ${report.addedViews}`,
      `- No other view published: ${noOtherView.length}`,
      `- Failed fetches: ${failed.length}`,
      `- Model entries healed: ${report.healed}`,
      `- Remaining single-view stocks: ${report.remainingSingleView}`,
      '',
      ...added.slice(0, 80).map((row) => `- ${row.symbol}: added ${row.view}`),
      '',
      ...(failed.length ? ['## Failed fetches', '', ...failed.slice(0, 80).map((s) => `- ${s}`), ''] : []),
      '',
    ].join('\n'),
  );
  console.log(
    `backfill-basis: added ${added.length} views · no-other-view ${noOtherView.length} · failed ${failed.length} · remaining single-view ${remainingSingleView}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('backfill-basis failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
