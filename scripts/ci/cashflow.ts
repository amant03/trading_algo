// Annual cash-flow statements from Screener.in for every covered stock.
//
// Seeds from the Screener financials already present in analysis.json (no
// network), then fetches the rest of the covered universe from Screener's
// public company pages. Direct HTTP first; when a datacenter IP is blocked the
// same public page is read through the r.jina.ai HTML reader (no cookies).
// Entries younger than CASHFLOW_REFRESH_DAYS (default 2.5 days) are skipped,
// so a scheduled 2-day run keeps every stock's cash flow fresh.
//
// Writes: frontend/public/cashflow.json
// Run: npx tsx scripts/ci/cashflow.ts
//
// Env knobs:
//   CASHFLOW_BATCH          max symbols fetched per run (default 1600)
//   CASHFLOW_REFRESH_DAYS   refresh entries older than this (default 2.5)
//   CASHFLOW_FORCE=1        refetch even fresh entries
//   CASHFLOW_SYMBOLS        comma-separated symbols to fetch
//   CASHFLOW_READER=0       disable r.jina.ai fallback
//   CASHFLOW_READER_GAP_MS  spacing between reader calls (default 3500)
//   CASHFLOW_INCLUDE_UNIVERSE=0  skip analysis-only mode

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyScreenerPage,
  parseScreenerViewFromHtml,
} from '../../frontend/src/lib/funda.ts';
import { statementFromTable, type CashflowArtifact, type CashflowStatement } from '../../frontend/src/lib/cashflowModel.ts';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = process.env.CASHFLOW_OUT || join(PUB, 'cashflow.json');
const ANALYSIS_FILE = process.env.CASHFLOW_ANALYSIS || join(PUB, 'analysis.json');
const UNIVERSE_FILE = process.env.CASHFLOW_UNIVERSE || join(PUB, 'universe.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const SCREENER = 'https://www.screener.in';
const READER = 'https://r.jina.ai/';

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const numberEnv = (key: string, fallback: number): number => {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as T;
  } catch {
    return null;
  }
}

export function extractCashflowFromHtml(
  symbol: string,
  html: string,
  sourceUrl: string,
  fetchedAt = new Date().toISOString(),
): CashflowStatement | null {
  if (!html || !/id=["']cash-flow["']/i.test(html)) return null;
  const compartment = classifyScreenerPage(html) ?? 'consolidated';
  const view = parseScreenerViewFromHtml(html, compartment);
  if (!view.cf || !view.cf.years.length || !view.cf.rows.length) return null;
  return statementFromTable(symbol, compartment, view.cf.years, view.cf.rows, {
    fetchedAt,
    source: sourceUrl,
  });
}

let readerChain: Promise<void> = Promise.resolve();
function paceReader(gapMs: number): Promise<void> {
  const run = readerChain.then(() => sleep(gapMs));
  readerChain = run.then(() => undefined, () => undefined);
  return run;
}

class ScreenerCashflowClient {
  private readerMode = false;
  private consecutiveBlocks = 0;

  constructor(
    private readonly timeoutMs: number,
    private readonly readerEnabled: boolean,
    private readonly readerGapMs: number,
    private readonly gapMs: number,
  ) {}

  get usesReader(): boolean {
    return this.readerMode;
  }

  private async fetchDirect(url: string): Promise<{ html: string | null; blocked: boolean }> {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', Referer: `${SCREENER}/` },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (res.ok) return { html: await res.text(), blocked: false };
      if (res.status === 403 || res.status === 429 || res.status === 503) return { html: null, blocked: true };
      return { html: null, blocked: false };
    } catch {
      return { html: null, blocked: false };
    }
  }

  private async fetchViaReader(url: string): Promise<string | null> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) await sleep(Math.min(20_000, 4_000 * attempt));
      await paceReader(this.readerGapMs);
      try {
        const res = await fetch(`${READER}${url}`, {
          headers: {
            'User-Agent': UA,
            Accept: 'text/html,application/xhtml+xml',
            'X-Return-Format': 'html',
            Referer: `${SCREENER}/`,
          },
          signal: AbortSignal.timeout(Math.max(this.timeoutMs, 40_000)),
        });
        if (res.status === 429 || res.status === 503) continue;
        if (!res.ok) return null;
        return await res.text();
      } catch {
        // retry below
      }
    }
    return null;
  }

  async fetch(
    symbol: string,
    preferredView: 'consolidated' | 'standalone' = 'consolidated',
    allowOtherView = false,
  ): Promise<CashflowStatement | null> {
    const base = `${SCREENER}/company/${encodeURIComponent(symbol)}`;
    const candidates =
      preferredView === 'standalone'
        ? [`${base}/`, ...(allowOtherView ? [`${base}/consolidated/`] : [])]
        : [`${base}/consolidated/`, ...(allowOtherView ? [`${base}/`] : [])];
    for (const url of candidates) {
      let html: string | null = null;
      if (!this.readerMode) {
        const direct = await this.fetchDirect(url);
        if (direct.html) {
          this.consecutiveBlocks = 0;
          html = direct.html;
        } else if (direct.blocked) {
          this.consecutiveBlocks += 1;
          if (this.readerEnabled) {
            this.readerMode = true;
            console.log('cashflow: Screener blocked from this network; switching to HTML reader proxy');
          }
        }
        if (this.gapMs > 0) await sleep(this.gapMs);
      }
      if (!html && this.readerEnabled && this.readerMode) html = await this.fetchViaReader(url);
      if (!html) continue;
      const statement = extractCashflowFromHtml(symbol, html, url);
      if (statement && (statement.view === preferredView || allowOtherView)) return statement;
    }
    return null;
  }
}

function symbolOrder(): string[] {
  const analysis = readJson<{
    stocks?: Record<string, { marketCap?: number | null }>;
  }>(ANALYSIS_FILE);
  const universe = readJson<{ stocks?: { symbol?: string; mktCap?: number | null }[] }>(UNIVERSE_FILE);
  const universeCap = new Map<string, number>();
  for (const row of universe?.stocks ?? []) {
    if (row?.symbol) universeCap.set(row.symbol.toUpperCase(), Number(row.mktCap ?? 0) || 0);
  }
  const analysisStock = analysis?.stocks ?? {};
  const analysisSymbols = Object.keys(analysisStock)
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean)
    .sort((a, b) => Number(analysisStock[b]?.marketCap ?? 0) - Number(analysisStock[a]?.marketCap ?? 0));
  const seen = new Set(analysisSymbols);
  const rest = Number(process.env.CASHFLOW_INCLUDE_UNIVERSE ?? '1') !== 0
    ? [...universeCap.keys()].filter((symbol) => !seen.has(symbol)).sort((a, b) => (universeCap.get(b) ?? 0) - (universeCap.get(a) ?? 0))
    : [];
  return [...analysisSymbols, ...rest];
}

async function main(): Promise<void> {
  const batch = Math.max(0, Math.floor(numberEnv('CASHFLOW_BATCH', 1600)));
  const refreshDays = numberEnv('CASHFLOW_REFRESH_DAYS', 2.5);
  const refreshMs = Math.max(1, refreshDays) * 24 * 3_600_000;
  const force = process.env.CASHFLOW_FORCE === '1';
  const only = (process.env.CASHFLOW_SYMBOLS ?? '')
    .split(',')
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean);
  const readerEnabled = process.env.CASHFLOW_READER !== '0';
  const readerGapMs = numberEnv('CASHFLOW_READER_GAP_MS', 3500);
  const gapMs = numberEnv('CASHFLOW_GAP_MS', 250);
  const concurrency = Math.max(1, Math.floor(numberEnv('CASHFLOW_CONCURRENCY', 2)));
  const timeoutMs = Math.max(5_000, numberEnv('CASHFLOW_TIMEOUT_MS', 20_000));

  const previous = readJson<CashflowArtifact>(OUT);
  const data: Record<string, CashflowStatement> = { ...(previous?.data ?? {}) };
  const analysis = readJson<{ generatedAt?: string; stocks?: Record<string, any> }>(ANALYSIS_FILE);
  const seededAt = analysis?.generatedAt && Number.isFinite(Date.parse(analysis.generatedAt)) ? analysis.generatedAt : new Date().toISOString();
  const basisFor = (symbol: string): { view: 'consolidated' | 'standalone'; allowOther: boolean } => {
    const fin = analysis?.stocks?.[symbol]?.financials;
    const views = fin?.views ?? {};
    const available = (['consolidated', 'standalone'] as const).filter((view) => Boolean(views[view]));
    const view = fin?.defaultView === 'standalone' ? 'standalone' : 'consolidated';
    return { view, allowOther: available.length <= 1 || !available.includes(view) };
  };
  let seeded = 0;
  for (const [symbol, entry] of Object.entries(analysis?.stocks ?? {})) {
    const key = symbol.trim().toUpperCase();
    if (data[key]?.rows?.length && data[key]?.years?.length) continue;
    const financials = entry?.financials;
    const views = financials?.views ?? {};
    const order = [financials?.defaultView, ...Object.keys(views)].filter(Boolean);
    for (const viewKey of order) {
      const cf = views[String(viewKey)]?.cf;
      if (!cf?.years?.length || !cf?.rows?.length) continue;
      const statement = statementFromTable(key, String(viewKey), cf.years, cf.rows, {
        fetchedAt: entry?.screener?.updatedAt ?? seededAt,
        source: 'Screener.in · reported financials',
      });
      if (statement) {
        data[key] = statement;
        seeded += 1;
        break;
      }
    }
  }

  const now = Date.now();
  const all = only.length ? only : symbolOrder();
  const targets = all.filter((symbol) => {
    const existing = data[symbol];
    if (force || !existing || !existing.rows?.length || !existing.years?.length) return true;
    const fetched = Date.parse(existing.fetchedAt);
    return !Number.isFinite(fetched) || now - fetched >= refreshMs;
  }).slice(0, batch);

  console.log(
    `cashflow: seeded ${seeded} from analysis · ${Object.keys(data).length} stored · ${targets.length}/${all.length} targets this run · batch=${batch} refresh=${refreshDays}d`,
  );

  const client = new ScreenerCashflowClient(timeoutMs, readerEnabled, readerGapMs, gapMs);
  let cursor = 0;
  let fetched = 0;
  let failed = 0;
  const worker = async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= targets.length) return;
      const symbol = targets[index];
      try {
        const basis = basisFor(symbol);
        const statement = await client.fetch(symbol, basis.view, basis.allowOther);
        if (statement) {
          data[symbol] = statement;
          fetched += 1;
          if (fetched % 25 === 0) {
            console.log(`cashflow: fetched ${fetched}/${targets.length} (${symbol}, ${client.usesReader ? 'reader' : 'direct'})`);
          }
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, worker));

  const artifact: CashflowArtifact = {
    generatedAt: new Date().toISOString(),
    source: 'Screener.in annual cash-flow statements',
    refreshDays,
    count: Object.keys(data).length,
    data,
  };
  mkdirSync(join(OUT, '..'), { recursive: true });
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  console.log(
    `cashflow: fetched=${fetched} failed=${failed} total=${artifact.count}${client.usesReader ? ' via=reader' : ' via=direct'} -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('cashflow failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
