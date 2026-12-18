// Builds frontend/public/universe.json from official NSE + BSE listings
// so search/navigation covers the full Indian cash-equity market.
//
// Also exports the listing fetchers/builders so the daily IPO sync
// (scripts/ci/ipo-sync.ts) and tests can reuse the same source of truth.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const NSE_CSV = 'https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv';
const BSE_API =
  'https://api.bseindia.com/BseIndiaAPI/api/ListofScripData/w?Group=&Scripcode=&industry=&segment=Equity&status=Active';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const UNIVERSE_FILE = join(process.cwd(), 'frontend', 'public', 'universe.json');

export interface Stock {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  series: string;
  isin: string;
  cap: 'large' | 'mid' | 'small';
  mktCap: number | null;
  /** NSE "DATE OF LISTING" as YYYY-MM-DD; null when the source has none. */
  listedAt?: string | null;
}

export interface Universe {
  generatedAt: string;
  count: number;
  counts: { large: number; mid: number; small: number; nse: number; bse: number };
  liquid: string[];
  stocks: Stock[];
  sources?: { nse: 'live'; bse: 'live' | 'previous' };
}

const MONTHS: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

/** NSE writes dates as 18-DEC-2026. Return ISO YYYY-MM-DD or null. */
export function parseNseListedDate(raw: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(raw.trim());
  if (!m) return null;
  const month = MONTHS[m[2].toUpperCase()];
  if (!month) return null;
  const day = m[1].padStart(2, '0');
  const iso = `${m[3]}-${month}-${day}`;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

// SEBI bands every listed company by full market capitalisation: rank 1-100 is
// a large cap, 101-250 a mid cap and 251 onwards a small cap. The band cannot be
// decided from one company's market cap in isolation, so it is applied to the
// whole book once the NSE and BSE rows are merged. Stocks with no market cap on
// file are left unranked and stay small: nothing published means no rank to
// claim, and guessing from the series code is what mislabelled them before.
export function applySebiBands(stocks: Stock[]): void {
  const ranked = stocks
    .filter((s) => s.mktCap != null)
    .sort((a, b) => (b.mktCap ?? 0) - (a.mktCap ?? 0));
  ranked.forEach((s, i) => {
    s.cap = i < 100 ? 'large' : i < 250 ? 'mid' : 'small';
  });
  for (const s of stocks) if (s.mktCap == null) s.cap = 'small';
}

export function parseNseRows(text: string): Stock[] {
  const out: Stock[] = [];
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const parts = line.split(',');
    if (parts.length < 8) continue;
    const symbol = parts[0].trim().toUpperCase();
    const series = parts[parts.length - 6].trim().toUpperCase();
    const isin = parts[parts.length - 2].trim();
    const name = parts.slice(1, parts.length - 6).join(',').trim();
    const listedRaw = parts[parts.length - 5]?.trim() ?? '';
    if (!symbol || !/^(EQ|BE|BZ)$/.test(series)) continue;
    if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) continue;
    out.push({
      symbol,
      name,
      exchange: 'NSE',
      series,
      isin: /^INE/.test(isin) ? isin : '',
      // Provisional: applySebiBands rewrites this from the merged ranking.
      cap: 'small',
      mktCap: null,
      listedAt: parseNseListedDate(listedRaw),
    });
  }
  return out;
}

async function nseRows(): Promise<Stock[]> {
  const res = await fetch(NSE_CSV, {
    headers: {
      'User-Agent': UA,
      Referer: 'https://www.nseindia.com/',
    },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`NSE CSV ${res.status}`);
  return parseNseRows(await res.text());
}

export interface BseRow {
  scrip_id?: string;
  Scrip_Name?: string;
  Issuer_Name?: string;
  GROUP?: string;
  ISIN_NUMBER?: string;
  Mktcap?: string;
  Status?: string;
}

export function parseBseRows(rows: BseRow[]): Stock[] {
  const out: Stock[] = [];
  for (const r of rows) {
    const symbol = String(r.scrip_id ?? '').trim().toUpperCase();
    if (!symbol || !/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)) continue;
    const mktCap = r.Mktcap != null && r.Mktcap !== '' ? Number(r.Mktcap) : null;
    const cr = mktCap != null && isFinite(mktCap) ? mktCap : null;
    out.push({
      symbol,
      name: String(r.Issuer_Name || r.Scrip_Name || symbol).trim(),
      exchange: 'BSE',
      series: String(r.GROUP || 'B'),
      isin: String(r.ISIN_NUMBER ?? ''),
      // Provisional: applySebiBands rewrites this from the merged ranking.
      cap: 'small',
      mktCap: cr,
      listedAt: null,
    });
  }
  return out;
}

function readSetCookies(headers: Headers): string[] {
  const maybe = headers as unknown as { getSetCookie?: () => string[] };
  if (typeof maybe.getSetCookie === 'function') return maybe.getSetCookie();
  const single = headers.get('set-cookie');
  if (!single) return [];
  return single.split(/,(?=\s*\w+=)/);
}

async function bseRequest(cookie = ''): Promise<Response> {
  return fetch(BSE_API, {
    headers: {
      'User-Agent': UA,
      Referer: 'https://www.bseindia.com/',
      Accept: 'application/json',
      Origin: 'https://www.bseindia.com',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    signal: AbortSignal.timeout(25_000),
  });
}

async function bseRows(): Promise<Stock[]> {
  let res = await bseRequest();
  if (!res.ok) {
    // Mint a fresh anonymous cookie from the public BSE homepage, then retry
    // once. Never a browser profile or persisted session.
    try {
      const home = await fetch('https://www.bseindia.com/', {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(15_000),
      });
      const cookie = readSetCookies(home.headers)
        .map((line) => line.split(';')[0].trim())
        .filter(Boolean)
        .join('; ');
      if (cookie) res = await bseRequest(cookie);
    } catch {
      // fall through to the status error below
    }
  }
  if (!res.ok) throw new Error(`BSE ${res.status}`);
  const rows = (await res.json()) as BseRow[];
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('BSE returned no rows');
  return parseBseRows(rows);
}

export function mergeStocks(nse: Stock[], bse: Stock[]): Stock[] {
  const byIsin = new Map<string, Stock>();
  const bySym = new Map<string, Stock>();
  const take = (s: Stock, preferNse: boolean) => {
    const prev = s.isin ? byIsin.get(s.isin) : bySym.get(s.symbol);
    if (prev) {
      if (preferNse && s.exchange === 'NSE' && prev.exchange === 'BSE') {
        s.mktCap = s.mktCap ?? prev.mktCap;
        bySym.delete(prev.symbol);
        byIsin.set(s.isin || s.symbol, s);
        bySym.set(s.symbol, s);
      } else if (prev.exchange === 'NSE' && s.exchange === 'BSE') {
        prev.mktCap = prev.mktCap ?? s.mktCap;
      }
      return;
    }
    if (s.isin) byIsin.set(s.isin, s);
    bySym.set(s.symbol, s);
  };
  for (const s of nse) take(s, true);
  for (const s of bse) take(s, false);
  return [...new Map([...bySym.values()].map((s) => [s.symbol, s])).values()].sort((a, b) =>
    a.symbol.localeCompare(b.symbol),
  );
}

export interface BuildUniverseResult {
  universe: Universe;
  newSymbols: string[];
  bseSource: 'live' | 'previous';
}

/**
 * Fetch both official listing books and merge them into one ranked universe.
 * NSE is required (it carries listing dates and catches new IPOs); if BSE is
 * blocked we keep its previous rows instead of wiping BSE-only scrips.
 */
export async function buildUniverse(previous?: Universe | null): Promise<BuildUniverseResult> {
  const [nseRes, bseRes] = await Promise.allSettled([nseRows(), bseRows()]);
  if (nseRes.status === 'rejected') {
    throw new Error(`NSE listing refresh failed: ${nseRes.reason instanceof Error ? nseRes.reason.message : nseRes.reason}`);
  }
  const nse = nseRes.value;

  let bse: Stock[] = [];
  let bseSource: 'live' | 'previous' = 'live';
  if (bseRes.status === 'fulfilled') {
    bse = bseRes.value;
  } else {
    bseSource = 'previous';
    bse = (previous?.stocks ?? [])
      .filter((s) => s.exchange === 'BSE')
      .map((s) => ({ ...s, listedAt: s.listedAt ?? null }));
    console.warn(
      `universe: BSE listing fetch failed (${bseRes.reason instanceof Error ? bseRes.reason.message : bseRes.reason}) - keeping ${bse.length} previous BSE rows`,
    );
  }

  const stocks = mergeStocks(nse, bse);
  applySebiBands(stocks);
  const liquid = [...stocks]
    .filter((s) => s.mktCap != null)
    .sort((a, b) => (b.mktCap ?? 0) - (a.mktCap ?? 0))
    .slice(0, 120)
    .map((s) => s.symbol);
  const counts = { large: 0, mid: 0, small: 0, nse: 0, bse: 0 };
  for (const s of stocks) {
    counts[s.cap] += 1;
    if (s.exchange === 'NSE') counts.nse += 1;
    else counts.bse += 1;
  }
  const prevSymbols = new Set((previous?.stocks ?? []).map((s) => String(s.symbol ?? '').toUpperCase()));
  const newSymbols = stocks
    .filter((s) => !prevSymbols.has(s.symbol))
    .map((s) => s.symbol);
  const universe: Universe = {
    generatedAt: new Date().toISOString(),
    count: stocks.length,
    counts,
    liquid,
    stocks,
    sources: { nse: 'live', bse: bseSource },
  };
  return { universe, newSymbols, bseSource };
}

function readPrevious(): Universe | null {
  if (!existsSync(UNIVERSE_FILE)) return null;
  try {
    return JSON.parse(readFileSync(UNIVERSE_FILE, 'utf8')) as Universe;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const previous = readPrevious();
  const { universe, newSymbols, bseSource } = await buildUniverse(previous);
  mkdirSync(join(process.cwd(), 'frontend', 'public'), { recursive: true });
  writeFileSync(UNIVERSE_FILE, JSON.stringify(universe));
  console.log(
    `universe: ${universe.count} stocks (NSE ${universe.counts.nse} / BSE ${universe.counts.bse}, bse=${bseSource}) liquid=${universe.liquid.length} new=${newSymbols.length}` +
      (newSymbols.length ? ` (${newSymbols.slice(0, 20).join(', ')}${newSymbols.length > 20 ? ', ...' : ''})` : ''),
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
