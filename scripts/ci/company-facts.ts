// Company facts (sector, industry, founded, CEO, exchange details and key
// executives) from StockAnalysis' public company pages:
//
//   https://stockanalysis.com/quote/nse/{SYMBOL}/company/
//
// Only factual table fields are collected — never their authored company
// description prose, which stays with our Screener/Finology About text.
// Pages are fetched unauthenticated (plain fetch, no cookies; robots.txt
// allows /quote/*), paced serially, and merged with the previous artifact
// so coverage rotates: missing symbols first, then the oldest entries.
//
// Writes: frontend/public/company-facts.json
// Run: npx tsx scripts/ci/company-facts.ts
//
// Env knobs:
//   COMPANY_FACTS_MAX     symbols fetched per run (default 250)
//   COMPANY_FACTS_GAP_MS  pacing between fetches (default 300)

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { INSTRUMENTS as SEED } from '../../services/shared/src/instruments-data.js';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = join(PUB, 'company-facts.json');
const ANALYSIS_FILE = join(PUB, 'analysis.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const MAX_EXECUTIVES = 8;
const STALE_DAYS = 30;

export interface CompanyFacts {
  symbol: string;
  country?: string;
  founded?: string;
  industry?: string;
  sector?: string;
  ceo?: string;
  address?: string;
  phone?: string;
  website?: string;
  exchange?: string;
  fiscalYear?: string;
  reportingCurrency?: string;
  isin?: string;
  sic?: string;
  executives: { name: string; position: string }[];
  fetchedAt: string;
}

export interface CompanyFactsArtifact {
  generatedAt: string;
  source: string;
  sourceUrl: string;
  stats: { symbols: number };
  facts: Record<string, CompanyFacts>;
}

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');
}

function textOf(html: string): string {
  // Closed comments first, then an unterminated trailing one (slices can
  // cut mid-comment, leaving a "<!--[0-" fragment behind).
  const noComments = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<!--[\s\S]*$/, ' ');
  return decodeEntities(noComments.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** Label → value rows from every table on the page (first occurrence wins). */
function tableRows(html: string): Map<string, { text: string; href?: string }> {
  const rows = new Map<string, { text: string; href?: string }>();
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
    if (cells.length < 2) continue;
    const label = textOf(cells[0]);
    if (!label || rows.has(label)) continue;
    const href = cells[1].match(/href="(https?:\/\/[^"]+)"/i)?.[1];
    rows.set(label, { text: textOf(cells[1]), ...(href ? { href } : {}) });
  }
  return rows;
}

function parseExecutives(html: string): { name: string; position: string }[] {
  const at = html.search(/key executives/i);
  if (at < 0) return [];
  const table = html.slice(at).match(/<table\b[^>]*>([\s\S]*?)<\/table>/i)?.[1] ?? '';
  const out: { name: string; position: string }[] = [];
  for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => textOf(m[1]));
    if (cells.length < 2) continue;
    const [name, position] = cells;
    if (!name || !position || /^name$/i.test(name)) continue;
    out.push({ name, position });
    if (out.length >= MAX_EXECUTIVES) break;
  }
  return out;
}

/**
 * Factual fields from one StockAnalysis company page. Returns null when the
 * page carries neither the info table nor stock details (404 shells and
 * layouts we do not recognise), so a miss never writes empty facts.
 */
export function parseCompanyFacts(html: string, symbol: string, fetchedAt: string): CompanyFacts | null {
  if (!html || !/company description|key executives/i.test(html)) return null;
  const rows = tableRows(html);
  const get = (label: string): string | undefined => {
    const value = rows.get(label)?.text;
    return value ? value : undefined;
  };
  const addressAt = html.search(/address\s*:/i);
  const addressRaw =
    addressAt >= 0 ? textOf(html.slice(addressAt, addressAt + 300)).replace(/^address\s*:\s*/i, '') : undefined;
  // The contact block runs Address … Phone … Website in one text flow.
  const address = addressRaw?.split(/\bphone\b/i)[0].trim() || undefined;
  const executives = parseExecutives(html);
  const facts: CompanyFacts = {
    symbol: symbol.toUpperCase(),
    country: get('Country'),
    founded: get('Founded'),
    industry: get('Industry'),
    sector: get('Sector'),
    ceo: get('CEO'),
    ...(address ? { address: address.slice(0, 160) } : {}),
    phone: get('Phone'),
    website: rows.get('Website')?.href,
    exchange: get('Exchange'),
    fiscalYear: get('Fiscal Year'),
    reportingCurrency: get('Reporting Currency'),
    isin: get('ISIN Number'),
    sic: get('SIC Code'),
    executives,
    fetchedAt,
  };
  const hasFacts =
    facts.sector || facts.industry || facts.ceo || facts.isin || facts.exchange || executives.length > 0;
  return hasFacts ? facts : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchFacts(symbol: string): Promise<CompanyFacts | null> {
  const url = `https://stockanalysis.com/quote/nse/${encodeURIComponent(symbol.toUpperCase())}/company/`;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*' },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseCompanyFacts(await res.text(), symbol, new Date().toISOString());
}

function wantedSymbols(): string[] {
  const wanted = new Map<string, true>();
  for (const s of SEED) wanted.set(s.symbol.toUpperCase(), true);
  if (existsSync(ANALYSIS_FILE)) {
    try {
      const a = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as { stocks?: Record<string, unknown> };
      for (const sym of Object.keys(a.stocks ?? {})) wanted.set(sym.toUpperCase(), true);
    } catch {
      // SEED coverage alone still works
    }
  }
  return [...wanted.keys()];
}

function readPrevious(): Record<string, CompanyFacts> {
  if (!existsSync(OUT)) return {};
  try {
    const prev = JSON.parse(readFileSync(OUT, 'utf8')) as { facts?: Record<string, CompanyFacts> };
    return prev.facts ?? {};
  } catch {
    return {};
  }
}

async function main(): Promise<void> {
  const facts = readPrevious();
  const max = Math.max(1, Number(process.env.COMPANY_FACTS_MAX ?? 250) || 250);
  const gapMs = Math.max(0, Number(process.env.COMPANY_FACTS_GAP_MS ?? 300) || 0);
  const staleBefore = Date.now() - STALE_DAYS * 86_400_000;

  const wanted = wantedSymbols();
  const queue = wanted
    .filter((sym) => {
      const hit = facts[sym];
      return !hit || Date.parse(hit.fetchedAt) < staleBefore;
    })
    .sort((a, b) => {
      const ta = facts[a] ? Date.parse(facts[a].fetchedAt) : 0;
      const tb = facts[b] ? Date.parse(facts[b].fetchedAt) : 0;
      return ta - tb;
    })
    .slice(0, max);

  let fetched = 0;
  let failures = 0;
  for (const sym of queue) {
    try {
      const hit = await fetchFacts(sym);
      if (hit) {
        facts[sym] = hit;
        fetched += 1;
        failures = 0;
      }
    } catch (err) {
      failures += 1;
      console.warn(`company-facts: ${sym} failed (${err instanceof Error ? err.message : err})`);
      if (failures >= 3) {
        console.warn('company-facts: three consecutive failures — stopping this run, keeping previous artifact entries');
        break;
      }
    }
    await sleep(gapMs);
  }

  const artifact: CompanyFactsArtifact = {
    generatedAt: new Date().toISOString(),
    source: 'StockAnalysis company facts (S&P Global Market Intelligence / EOD Historical Data, via stockanalysis.com)',
    sourceUrl: 'https://stockanalysis.com/quote/nse/{symbol}/company/',
    stats: { symbols: Object.keys(facts).length },
    facts,
  };
  mkdirSync(PUB, { recursive: true });
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  console.log(
    `company-facts: fetched ${fetched}/${queue.length} this run · ${artifact.stats.symbols} symbols on file -> ${OUT}`,
  );
}

const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('company-facts.ts');
if (isDirectRun) {
  main().catch((e) => {
    console.error('company-facts failed:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
