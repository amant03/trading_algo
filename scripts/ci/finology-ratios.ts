/**
 * Finology ratio-chart collector.
 *
 * Reads the ratio cards on the public company page: label, latest value,
 * 1/3/5-year averages, the five-year chart series and the info-button text.
 * Fetches are unauthenticated and cookie-free. Direct requests are tried
 * first; the reader is used when the company page rejects the runner.
 *
 * The artifact is incremental: symbols missing or older than
 * FINOLOGY_RATIOS_STALE_DAYS are refreshed in market-cap order, then merged
 * into the existing file so a failed symbol never drops good data.
 */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseFinologyRatios } from '../../frontend/api/macro.ts';
import { resolveBasisView, sectorBasisPolicy, type ConsolidationView } from '../../frontend/src/lib/funda.ts';

const execFileAsync = promisify(execFile);

/** Bumped when the parser starts extracting more from the same page, so the
 *  next run re-fetches rows written by older parsers.
 *  v3: consolidated (`?mode=C`) page is the source of truth. */
const ENTRY_VERSION = 3;

interface RatiosArtifactEntry {
  symbol: string;
  asOf: string | null;
  fetchedAt: string;
  version?: number;
  /** Which Finology statement view the numbers came from. */
  view?: 'consolidated' | 'standalone';
  cards: NonNullable<ReturnType<typeof parseFinologyRatios>>['cards'];
  essentials: NonNullable<ReturnType<typeof parseFinologyRatios>>['essentials'];
}

interface RatiosArtifact {
  generatedAt: string;
  sources: { ratios: string };
  count: number;
  data: Record<string, RatiosArtifactEntry>;
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const BASE = 'https://ticker.finology.in/company/';
const FINOLOGY_SCRIP: Record<string, string> = {
  'ARE&M': 'SCRIP-100008',
  'GMRP&UI': 'SCRIP-305653',
  'GVT&D': 'SCRIP-122275',
  'IL&FSENGG': 'SCRIP-132907',
  'IL&FSTRANS': 'SCRIP-210277',
  'J&KBANK': 'SCRIP-132209',
  'M&M': 'SCRIP-100520',
  'M&MFIN': 'SCRIP-132720',
  'S&SPOWER': 'SCRIP-117273',
  'SURANAT&P': 'SCRIP-117530',
};
function finologySlug(symbol: string): string {
  const key = symbol.trim().toUpperCase();
  return FINOLOGY_SCRIP[key] ?? encodeURIComponent(key);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function directFetch(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/** Cookie-free curl fallback: Node's TLS fingerprint is blocked by some
 *  Cloudflare-protected sources even when a plain curl request succeeds. */
async function curlFetch(url: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      'curl',
      [
        '-sS',
        '-L',
        '--max-time',
        '25',
        '-A',
        UA,
        '-H',
        'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        '-H',
        'Accept-Language: en-US,en;q=0.9',
        url,
      ],
      { maxBuffer: 12 * 1024 * 1024 },
    );
    return stdout || null;
  } catch {
    return null;
  }
}

async function readerFetch(url: string): Promise<string | null> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(`https://r.jina.ai/${url}`, {
        headers: {
          'User-Agent': UA,
          Accept: 'text/html',
          'X-Return-Format': 'html',
          'X-Target-Selector': '#mainContent_updAddRatios, #ratios',
        },
        signal: AbortSignal.timeout(25_000),
      });
      if (res.status === 429) {
        await sleep(4_000 + attempt * 4_000);
        continue;
      }
      if (!res.ok) return null;
      const html = await res.text();
      return html.includes('id="ratios"') ? html : null;
    } catch {
      await sleep(2_000);
    }
  }
  return null;
}

async function fetchRatiosPage(symbol: string, consolidated: boolean): Promise<string | null> {
  const url = `${BASE}${finologySlug(symbol)}${consolidated ? '?mode=C' : ''}`;
  for (const loader of [directFetch, curlFetch, readerFetch]) {
    const html = await loader(url);
    if (html && html.includes('id="ratios"')) return html;
  }
  return null;
}

/** A consolidated page can render empty rows (zero P/E, no ratios) for a
 *  company that files only standalone accounts (e.g. ENRIN). Treat that as
 *  unusable and fall back to the standalone page rather than publishing zeros. */
export function hasUsableRatios(parsed: NonNullable<ReturnType<typeof parseFinologyRatios>>): boolean {
  const positive = (value: string | undefined): boolean => {
    if (!value) return false;
    const m = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    return Boolean(m && Number(m[0]) > 0);
  };
  if (!parsed.essentials.some((e) => /market cap/.test(e.key) && positive(e.value))) return false;
  const core = ['sales growth', 'profit growth', 'roe', 'roce']
    .map((key) => parsed.cards.find((c) => c.key === key)?.value)
    .filter((v): v is number => v != null && Number.isFinite(v));
  if (core.length >= 2 && new Set(core.map((v) => v.toFixed(2))).size === 1 && core.every((v) => v > 0)) {
    return false;
  }
  const essentialsOk = parsed.essentials.some(
    (e) => /market cap|p e|book value|eps/.test(e.key) && positive(e.value),
  );
  if (essentialsOk) return true;
  return parsed.cards.some(
    (c) => (c.value != null && c.value !== 0) || c.series.some((p) => p.value !== 0),
  );
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const size = Math.max(1, Math.min(limit, items.length));
  const workers = Array.from({ length: size }, async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      out[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return out;
}

function readArtifact(path: string): RatiosArtifact {
  if (existsSync(path)) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8')) as RatiosArtifact;
      if (parsed?.data && typeof parsed.data === 'object') return parsed;
    } catch {
      // fall through to a fresh artifact
    }
  }
  return {
    generatedAt: new Date(0).toISOString(),
    sources: { ratios: 'https://ticker.finology.in' },
    count: 0,
    data: {},
  };
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

interface AnalysisLike {
  stocks?: Record<
    string,
    {
      symbol?: string;
      sector?: string | null;
      industry?: string | null;
      marketCap?: number | null;
      financials?: {
        broadSector?: string | null;
        sector?: string | null;
        industry?: string | null;
        sectorKind?: 'bank' | 'nbfc' | 'insurance' | 'realty' | 'amc' | 'generic';
        defaultView?: ConsolidationView;
        views?: Partial<Record<ConsolidationView, unknown>>;
      } | null;
    }
  >;
}

function preferredViewFor(
  stock: NonNullable<AnalysisLike['stocks']>[string] | undefined,
): ConsolidationView {
  const fin = stock?.financials;
  const available = (['consolidated', 'standalone'] as ConsolidationView[]).filter((view) => Boolean(fin?.views?.[view]));
  if (!available.length) return fin?.defaultView === 'standalone' ? 'standalone' : 'consolidated';
  const policy = sectorBasisPolicy(
    fin?.broadSector ?? fin?.sector ?? stock?.sector ?? null,
    fin?.industry ?? stock?.industry ?? null,
    fin?.sectorKind ?? null,
  );
  return resolveBasisView(available, policy).selected;
}

interface UniverseLike {
  liquid?: string[];
}

function selectSymbols(artifact: RatiosArtifact): string[] {
  const explicit = process.env.FINOLOGY_RATIOS_SYMBOLS?.split(',')
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean);
  if (explicit && explicit.length) return explicit;

  const batch = Number(process.env.FINOLOGY_RATIOS_BATCH ?? 300);
  const staleDays = Number(process.env.FINOLOGY_RATIOS_STALE_DAYS ?? 14);
  const cutoff = Date.now() - staleDays * 86_400_000;

  const rank = new Map<string, number>();
  const analysis = readJson<AnalysisLike>(join(process.cwd(), 'frontend', 'public', 'analysis.json'));
  for (const stock of Object.values(analysis?.stocks ?? {})) {
    const symbol = String(stock.symbol ?? '').trim().toUpperCase();
    if (!symbol) continue;
    rank.set(symbol, Number(stock.marketCap ?? 0) || 0);
  }

  const universe = readJson<UniverseLike>(join(process.cwd(), 'frontend', 'public', 'universe.json'));
  for (const raw of universe?.liquid ?? []) {
    const symbol = String(raw).trim().toUpperCase();
    if (symbol && !rank.has(symbol)) rank.set(symbol, 0);
  }

  return [...rank.entries()]
    .filter(([symbol]) => {
      const existing = artifact.data[symbol];
      if (!existing) return true;
      if (existing.version !== ENTRY_VERSION) return true;
      const fetched = Date.parse(existing.fetchedAt);
      return !Number.isFinite(fetched) || fetched < cutoff;
    })
    .sort((a, b) => b[1] - a[1])
    .map(([symbol]) => symbol)
    .slice(0, Number.isFinite(batch) && batch > 0 ? batch : 300);
}

async function main(): Promise<void> {
  const publicDir = join(process.cwd(), 'frontend', 'public');
  const outPath = join(publicDir, 'finology-ratios.json');
  const artifact = readArtifact(outPath);
  const symbols = selectSymbols(artifact);
  const analysis = readJson<AnalysisLike>(join(publicDir, 'analysis.json'));
  const preferredViews = new Map<string, ConsolidationView>();
  for (const symbol of symbols) {
    const stock = analysis?.stocks?.[symbol];
    preferredViews.set(symbol, preferredViewFor(stock));
  }

  if (!symbols.length) {
    console.log('finology-ratios: nothing to refresh');
    return;
  }

  const concurrency = Number(process.env.FINOLOGY_RATIOS_CONCURRENCY ?? 3);
  const gapMs = Number(process.env.FINOLOGY_RATIOS_GAP_MS ?? 200);
  console.log(`finology-ratios: refreshing ${symbols.length} symbols (concurrency ${concurrency})`);

  let updated = 0;
  let failed = 0;
  let cards = 0;

  await mapLimit(symbols, concurrency, async (symbol) => {
    try {
      // Fetch the SAME statement basis the stock page defaults to. Never
      // publish a consolidated artifact for a standalone-default lender/AMC.
      const preferred = preferredViews.get(symbol) ?? 'consolidated';
      const fin = analysis?.stocks?.[symbol]?.financials;
      const available = (['consolidated', 'standalone'] as ConsolidationView[]).filter((v) => Boolean(fin?.views?.[v]));
      let view: ConsolidationView = preferred;
      let html = await fetchRatiosPage(symbol, view === 'consolidated');
      let parsed = html ? parseFinologyRatios(html) : null;
      if (!parsed || !hasUsableRatios(parsed)) {
        const other: ConsolidationView = view === 'consolidated' ? 'standalone' : 'consolidated';
        // Only borrow the other view when the company publishes ONLY that view.
        if (available.length === 1 && available[0] === other) {
          const altHtml = await fetchRatiosPage(symbol, other === 'consolidated');
          const altParsed = altHtml ? parseFinologyRatios(altHtml) : null;
          if (altParsed && hasUsableRatios(altParsed)) {
            html = altHtml;
            parsed = altParsed;
            view = other;
          }
        }
      }
      if (!html) throw new Error('ratio section not found');
      if (!parsed) throw new Error('no ratio cards parsed');
      artifact.data[symbol] = {
        symbol,
        asOf: parsed.asOf,
        fetchedAt: new Date().toISOString(),
        version: ENTRY_VERSION,
        view,
        cards: parsed.cards,
        essentials: parsed.essentials,
      };
      updated += 1;
      cards += parsed.cards.length;
      console.log(`finology-ratios: ${symbol} cards=${parsed.cards.length} view=${view} asOf=${parsed.asOf ?? '?'}`);
    } catch (error) {
      failed += 1;
      console.warn(`finology-ratios: ${symbol} failed (${(error as Error).message})`);
    }
    await sleep(Number.isFinite(gapMs) && gapMs > 0 ? gapMs : 200);
  });

  artifact.generatedAt = new Date().toISOString();
  artifact.count = Object.keys(artifact.data).length;
  const tmp = `${outPath}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, outPath);
  console.log(
    `finology-ratios: updated=${updated} failed=${failed} cards=${cards} total=${artifact.count} size=${(
      JSON.stringify(artifact).length / 1024
    ).toFixed(0)} KB`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
