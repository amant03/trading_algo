// Revenue split between India and outside India for every covered stock.
//
// Tijori Finance's public company pages publish a "Location Wise Break-Up"
// table (from the latest geographic segment disclosure, e.g. Sep 2026). We
// store the India share and derive the outside-India share as 100 - India.
// Where the company's disclosure has no explicit India line (or no location
// table at all) the entry is kept with null values so the UI can say so.
//
// Writes: frontend/public/revenue-geography.json
// Run: npx tsx scripts/ci/revenue-geography.ts
//
// Env knobs:
//   REVENUE_GEO_MAX     symbols fetched per run (default 250)
//   REVENUE_GEO_GAP_MS  pacing between symbol fetches (default 300)

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = join(PUB, 'revenue-geography.json');
const ANALYSIS_FILE = process.env.REVENUE_GEO_ANALYSIS || join(PUB, 'analysis.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const SEARCH_URL = 'https://www.tijorifinance.com/api/v1/ind/company_search/?q=';
const COMPANY_URL = 'https://www.tijorifinance.com/company/';
const STALE_DAYS = 30;

export interface RevenueGeographyPart {
  label: string;
  pct: number;
}

export interface RevenueGeographyEntry {
  symbol: string;
  period: string | null;
  indiaPct: number | null;
  outsidePct: number | null;
  parts: RevenueGeographyPart[];
  sourceUrl: string | null;
  fetchedAt: string;
}

export interface RevenueGeographyArtifact {
  generatedAt: string;
  source: string;
  sourceUrl: string;
  stats: { symbols: number; withData: number };
  stocks: Record<string, RevenueGeographyEntry>;
}

interface LocationTable {
  title: string;
  caption: string;
  period: string | null;
  parts: RevenueGeographyPart[];
  indiaPct: number | null;
  outsidePct: number | null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function cellText(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

function parsePct(text: string): number | null {
  const cleaned = text.replace(/[%,\s]/g, '');
  if (!/^[-+]?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function periodFromCaption(caption: string): string | null {
  const match = caption.match(/(?:^|,\s*)([A-Z][a-z]{2,8}\s+\d{4})\s*$/);
  return match?.[1] ?? null;
}

/** All Location Wise Break-Up tables on a Tijori company page. */
export function extractLocationTables(html: string): LocationTable[] {
  const out: LocationTable[] = [];
  const blocks = html.split(/<div[^>]*class="[^"]*rmix_graph_block[^"]*"[^>]*>/i).slice(1);
  for (const block of blocks) {
    const title = cellText(block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ?? '');
    if (!/^Location Wise Break-Up$/i.test(title)) continue;
    const tableHtml = block.match(/<table[^>]*>([\s\S]*?)<\/table>/i)?.[1];
    if (!tableHtml) continue;
    const caption = cellText(tableHtml.match(/<caption[^>]*>([\s\S]*?)<\/caption>/i)?.[1] ?? '');
    const parts: RevenueGeographyPart[] = [];
    for (const row of tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const label = cellText(row[1].match(/<th[^>]*>([\s\S]*?)<\/th>/i)?.[1] ?? '');
      const valueText = cellText(row[1].match(/<td[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? '');
      if (!label || !valueText || /^break-up$/i.test(label)) continue;
      const pct = parsePct(valueText);
      if (pct == null) continue;
      parts.push({ label, pct: round2(pct) });
    }
    if (!parts.length) continue;
    const total = parts.reduce((sum, part) => sum + part.pct, 0);
    // Real share tables add up to ~100. Reject country-presence or count tables.
    if (total < 80 || total > 120) continue;
    const india = parts.find((part) => /^(india|domestic)(\b|$)/i.test(part.label));
    const indiaPct = india ? round2(Math.max(0, Math.min(100, india.pct))) : null;
    out.push({
      title,
      caption,
      period: periodFromCaption(caption),
      parts,
      indiaPct,
      outsidePct: indiaPct == null ? null : round2(100 - indiaPct),
    });
  }
  return out;
}

/** Best base Location Wise Break-Up table (not a product-segment sub-chart). */
export function parseRevenueGeography(html: string): LocationTable | null {
  const tables = extractLocationTables(html);
  if (!tables.length) return null;
  const exact = tables.find((table) => /^Location Wise Break-Up$/i.test(table.title));
  return exact ?? tables[0] ?? null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithRetry(url: string, attempts = 3): Promise<Response> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/json,*/*' },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 429) {
      await sleep(4000 * attempt);
      continue;
    }
    if (res.ok) return res;
    if (res.status >= 500) {
      await sleep(1500 * attempt);
      continue;
    }
    return res;
  }
  throw new Error(`http retries exhausted for ${url}`);
}

interface SearchHit {
  name?: string;
  slug?: string;
  type?: string;
}

async function searchCandidates(query: string): Promise<string[]> {
  const res = await fetchWithRetry(`${SEARCH_URL}${encodeURIComponent(query)}`);
  if (!res.ok) return [];
  let hits: SearchHit[] = [];
  try {
    const parsed = JSON.parse(await res.text()) as unknown;
    if (Array.isArray(parsed)) hits = parsed as SearchHit[];
  } catch {
    return [];
  }
  return hits
    .filter((hit) => hit && typeof hit.slug === 'string' && (hit.type === 'companies' || !hit.type))
    .slice(0, 8)
    .map((hit) => hit.slug as string);
}

async function resolvePage(symbol: string, name?: string): Promise<{ html: string; url: string } | null> {
  const queries = [symbol];
  const trimmedName = (name ?? '').replace(/\b(?:limited|ltd|company|corporation|corp)\.?\s*$/i, '').trim();
  if (trimmedName.length >= 3) queries.push(trimmedName, name ?? '');
  const tried = new Set<string>();
  for (const query of queries) {
    if (!query) continue;
    for (const slug of await searchCandidates(query)) {
      if (tried.has(slug)) continue;
      tried.add(slug);
      const url = `${COMPANY_URL}${slug}/`;
      const page = await fetchWithRetry(url);
      if (!page.ok) continue;
      const html = await page.text();
      const pageSymbol = cellText(html.match(/<p class="symbol">([\s\S]*?)<\/p>/i)?.[1] ?? '')
        .split(/\s+/)[0]
        ?.toUpperCase();
      if (pageSymbol === symbol) return { html, url };
    }
  }
  return null;
}

async function fetchSymbol(symbol: string, fetchedAt: string, name?: string): Promise<RevenueGeographyEntry> {
  const page = await resolvePage(symbol, name);
  if (!page) {
    return {
      symbol,
      period: null,
      indiaPct: null,
      outsidePct: null,
      parts: [],
      sourceUrl: null,
      fetchedAt,
    };
  }
  const table = parseRevenueGeography(page.html);
  return {
    symbol,
    period: table?.period ?? null,
    indiaPct: table?.indiaPct ?? null,
    outsidePct: table?.outsidePct ?? null,
    parts: table?.parts ?? [],
    sourceUrl: page.url,
    fetchedAt,
  };
}

function wantedSymbols(): Map<string, string> {
  const wanted = new Map<string, string>();
  try {
    const parsed = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as {
      stocks?: Record<string, { symbol?: string; name?: string } | undefined>;
    };
    for (const [key, stock] of Object.entries(parsed.stocks ?? {})) {
      const symbol = (stock?.symbol || key).trim().toUpperCase();
      if (symbol) wanted.set(symbol, String(stock?.name ?? '').trim());
    }
  } catch {
    // no analysis book yet
  }
  return wanted;
}

function readPrevious(): Record<string, RevenueGeographyEntry> {
  try {
    const parsed = JSON.parse(readFileSync(OUT, 'utf8')) as { stocks?: Record<string, RevenueGeographyEntry> };
    return parsed.stocks ?? {};
  } catch {
    return {};
  }
}

async function main(): Promise<void> {
  const stocks = readPrevious();
  const wanted = wantedSymbols();
  if (!wanted.size) {
    console.log('revenue-geography: no analysis symbols; nothing to do');
    return;
  }
  const max = Math.max(1, Number(process.env.REVENUE_GEO_MAX ?? 250) || 250);
  const gapMs = Math.max(0, Number(process.env.REVENUE_GEO_GAP_MS ?? 300) || 0);
  const concurrency = Math.max(1, Math.min(8, Number(process.env.REVENUE_GEO_CONCURRENCY ?? 1) || 1));
  const staleBefore = Date.now() - STALE_DAYS * 86_400_000;
  const queue = [...wanted.keys()]
    .filter((symbol) => {
      const hit = stocks[symbol];
      return !hit || !Number.isFinite(Date.parse(hit.fetchedAt)) || Date.parse(hit.fetchedAt) < staleBefore;
    })
    .sort((a, b) => {
      const ta = stocks[a] ? Date.parse(stocks[a].fetchedAt) || 0 : 0;
      const tb = stocks[b] ? Date.parse(stocks[b].fetchedAt) || 0 : 0;
      return ta - tb;
    })
    .slice(0, max);

  let fetched = 0;
  let withData = 0;
  let failures = 0;
  let stopped = false;
  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (!stopped) {
      const index = cursor;
      cursor += 1;
      if (index >= queue.length) return;
      const symbol = queue[index];
      try {
        const entry = await fetchSymbol(symbol, new Date().toISOString(), wanted.get(symbol));
        stocks[symbol] = entry;
        fetched += 1;
        if (entry.indiaPct != null) withData += 1;
        failures = 0;
      } catch (error) {
        failures += 1;
        console.warn(`revenue-geography: ${symbol} failed (${error instanceof Error ? error.message : error})`);
        if (failures >= 3) {
          console.warn('revenue-geography: three consecutive failures — stopping this run, keeping previous entries');
          stopped = true;
          return;
        }
      }
      await sleep(gapMs);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, () => worker()));

  const artifact: RevenueGeographyArtifact = {
    generatedAt: new Date().toISOString(),
    source: 'Tijori Finance public company pages — Location Wise Break-Up (latest geographic disclosure)',
    sourceUrl: 'https://www.tijorifinance.com/company/{slug}',
    stats: {
      symbols: Object.keys(stocks).length,
      withData: Object.values(stocks).filter((entry) => entry.indiaPct != null).length,
    },
    stocks,
  };
  mkdirSync(PUB, { recursive: true });
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  console.log(
    `revenue-geography: fetched ${fetched}/${queue.length} this run (${withData} with split) · ` +
      `${artifact.stats.withData}/${artifact.stats.symbols} symbols with data -> ${OUT}`,
  );
}

const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('revenue-geography.ts');
if (isDirectRun) {
  main().catch((error) => {
    console.error('revenue-geography failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
