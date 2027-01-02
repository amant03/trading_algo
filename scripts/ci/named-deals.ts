/**
 * Named FII/DII deals from NSE's official large-deal disclosures.
 *
 * Every bulk deal (>= 0.5% of listed equity in a session) and block deal is
 * published after the close with the client name, side, quantity and price.
 * The price column is NSE's "Trade Price / Wght. Avg. Price": a client's
 * weighted-average price for a bulk deal, the single executed trade price
 * for a block deal. It is never the closing price, and when many rows for
 * one stock and date carry the identical price it is one negotiated price
 * split across clients (e.g. a block transfer), not separate trades.
 * This is the only free, official feed that names the counterparty. It does
 * not cover normal market purchases, so it is a *large-deal* view, not the
 * full quarterly change in holdings.
 *
 * The client name is classified conservatively:
 *   DII — Indian mutual funds, insurers, pension/provident funds, domestic AIFs
 *   FII — FPI/foreign funds and named global institutions
 *   null — brokers, prop desks, individuals and anything ambiguous
 * Only FII/DII rows are kept, and the UI says the label comes from the name.
 *
 * Writes: frontend/public/named-deals.json
 * Run: npx tsx scripts/ci/named-deals.ts
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = join(PUB, 'named-deals.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const DAYS = 60;
const MAX_PER_SYMBOL = 40;

export type DealCategory = 'FII' | 'DII' | 'Other';
export type ClassifiedCategory = 'FII' | 'DII';
export type DealSide = 'BUY' | 'SELL';
export type DealType = 'bulk' | 'block';

export interface NamedDeal {
  symbol: string;
  date: string;
  client: string;
  side: DealSide;
  qty: number;
  price: number;
  valueCr: number;
  type: DealType;
  category: DealCategory;
}

export interface NamedDealsArtifact {
  generatedAt: string;
  source: string;
  sourceUrl: string;
  window: { from: string; to: string; days: number };
  stats: { deals: number; symbols: number; fii: number; dii: number; other: number };
  note: string;
  deals: Record<string, NamedDeal[]>;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function isoOf(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (!match) return null;
  const month = MONTHS.indexOf(match[2].toUpperCase()) + 1;
  if (!month) return null;
  return `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

function nseDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}-${month}-${year}`;
}

/** A tiny quoted-CSV reader: NSE quantities contain commas inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function parseDealRows(text: string, type: DealType): NamedDeal[] {
  const rows = parseCsv(text);
  const out: NamedDeal[] = [];
  for (const row of rows.slice(1)) {
    if (row.length < 8) continue;
    const date = isoOf(row[0] ?? '');
    const symbol = (row[1] ?? '').trim().toUpperCase();
    const client = (row[3] ?? '').trim().replace(/\s+/g, ' ');
    const side = (row[4] ?? '').trim().toUpperCase();
    const qty = Number((row[5] ?? '').replace(/,/g, ''));
    const price = Number((row[6] ?? '').replace(/,/g, ''));
    const category = classifyClient(client) ?? 'Other';
    if (!date || !symbol || (side !== 'BUY' && side !== 'SELL')) continue;
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) continue;
    out.push({
      symbol,
      date,
      client,
      side,
      qty: Math.round(qty),
      price: round(price, 2),
      valueCr: round((qty * price) / 1e7, 2),
      type,
      category,
    });
  }
  return out;
}

const DII_PATTERNS = [
  /\bmutual\s*fund\b/i,
  /\blife\s*insurance\b/i,
  /\binsurance\s+(co|company|corporation|limited|ltd)\b/i,
  /\bgeneral\s*insurance\b/i,
  /\breinsurance\b/i,
  /\bprovident\s*fund\b/i,
  /\bpension\s*fund\b/i,
  /\bepfo\b/i,
  /\b(aif|alternative\s*investment\s*fund)\b/i,
  /\bemployees'?\s*provident\b/i,
];

const DII_NAMES = [
  /lic of india/i,
  /life insurance corporation/i,
  /sbi mutual fund/i,
  /hdfc mutual fund/i,
  /icici prudential/i,
  /nippon india/i,
  /kotak mahindra asset/i,
  /axis asset/i,
  /aditya birla/i,
  /franklin templeton mutual fund/i,
  /motilal oswal mutual fund/i,
  /motilal oswal asset management/i,
  /national pension system/i,
  /\bnps trust\b/i,
  /\bdsp india fund\b/i,
  /\bdsp india\b/i,
  /\bcarnelian\b/i,
  /bandhan mutual fund/i,
  /invesco mutual fund/i,
  /trust mutual fund/i,
  /bank of india mutual fund/i,
  /canara robeco/i,
  /dsp mutual fund/i,
  /mirae asset/i,
  /quant mutual fund/i,
  /whiteoak capital/i,
  /ask investment managers/i,
  /pgim india/i,
  /sbi life/i,
  /hdfc life/i,
  /icici pru/i,
  /max life/i,
  /kotak life/i,
  /tata aia/i,
  /bajaj allianz/i,
  /pnb metlife/i,
  /canara hsbc/i,
  /aviva/i,
  /ageas/i,
  /star health/i,
  /care health/i,
  /niva bupa/i,
  /acko/i,
  /gic re/i,
  /new india assurance/i,
  /oriental insurance/i,
  /united india insurance/i,
  /national insurance/i,
];

const FII_PATTERNS = [
  /\bfpi\b/i,
  /\bforeign portfolio\b/i,
  /\b(mauritius|singapore|ireland|luxembourg|cayman|bermuda|delaware|netherlands|switzerland|jersey|guernsey)\b/i,
  /\b(pcc|vcc|sicav|oeic|icav)\b/i,
  /\boffshore\b/i,
  /\bfdi\b/i,
];

const FII_NAMES = [
  /goldman sachs/i,
  /morgan stanley/i,
  /nomura/i,
  /\bubs\b/i,
  /citigroup/i,
  /citi group/i,
  /hsbc bank/i,
  /barclays/i,
  /deutsche bank/i,
  /jpmorgan/i,
  /j\.?p\.? morgan/i,
  /bnp paribas/i,
  /societe generale/i,
  /merrill lynch/i,
  /\bclsa\b/i,
  /macquarie/i,
  /aberdeen/i,
  /blackrock/i,
  /vanguard/i,
  /fidelity funds/i,
  /\bfidelity\b/i,
  /allianz global/i,
  /capital group/i,
  /prudential assurance/i,
  /public employees/i,
  /hsbc institutional trust/i,
  /\bmaster fund\b/i,
  /smallcap world fund/i,
  /\binvestment authority\b/i,
  /william blair/i,
  /wasatch/i,
  /redwheel/i,
  /\brwc\b/i,
  /natixis/i,
  /\bpgim\b/i,
  /american funds/i,
  /new york state common retirement/i,
  /\bicav\b/i,
  /rbc asia pacific/i,
  /contrafund/i,
  /wellington/i,
  /\bgqg\b/i,
  /\badia\b/i,
  /temasek/i,
  /\beqt\b/i,
  /pioneer investment/i,
  /pi opportunities/i,
  /fih mauritius/i,
  /albula/i,
  /pine oak/i,
  /zeta global/i,
  /advent global/i,
  /m7 global/i,
  /craft emerging/i,
  /first sentier/i,
  /scottish oriental/i,
  /india max/i,
  /norges bank/i,
  /government pension fund global/i,
  /pearl deutsche/i,
  /lake street/i,
  /tanuki/i,
  /oxbow/i,
  /acadian/i,
  /alliancebernstein/i,
  /amundi/i,
  /schroder/i,
  /hsbc global/i,
  /jupiter asset/i,
  /m&g/i,
  /manulife/i,
  /north bridge/i,
  /old mission/i,
  /paramount/i,
  /russell/i,
  /state street/i,
  /templeton global/i,
  /threadneedle/i,
  /vontobel/i,
  /wisdomtree/i,
];

/** Conservative name classification. Ambiguous names stay null. */
export function classifyClient(name: string): ClassifiedCategory | null {
  const clean = name.trim();
  if (!clean) return null;
  if (DII_NAMES.some((pattern) => pattern.test(clean))) return 'DII';
  // A named foreign institution can also contain words like "pension fund";
  // resolve those before the generic domestic-fund patterns.
  if (FII_NAMES.some((pattern) => pattern.test(clean))) return 'FII';
  if (DII_PATTERNS.some((pattern) => pattern.test(clean))) return 'DII';
  if (FII_PATTERNS.some((pattern) => pattern.test(clean))) return 'FII';
  return null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchDealsOnce(from: string, to: string, type: DealType): Promise<NamedDeal[]> {
  const url =
    `https://www.nseindia.com/api/historicalOR/bulk-block-short-deals?optionType=${type}_deals` +
    `&from=${nseDate(from)}&to=${nseDate(to)}&csv=true`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'text/csv,application/json,text/plain,*/*',
      Referer: 'https://www.nseindia.com/',
    },
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`NSE ${type} deals returned ${res.status}`);
  const text = await res.text();
  if (!text.includes('Client Name') || text.trim().startsWith('<')) {
    throw new Error(`NSE ${type} deals returned an unexpected body`);
  }
  return parseDealRows(text, type);
}

async function fetchDeals(from: string, to: string, type: DealType, attempts = 3): Promise<NamedDeal[]> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fetchDealsOnce(from, to, type);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(1_200 * attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`NSE ${type} deals fetch failed`);
}

export function buildArtifact(
  deals: NamedDeal[],
  from: string,
  to: string,
  generatedAt = new Date().toISOString(),
): NamedDealsArtifact {
  const bySymbol = new Map<string, NamedDeal[]>();
  const seen = new Set<string>();
  for (const deal of deals) {
    const key = [deal.symbol, deal.date, deal.client, deal.side, deal.qty, deal.price].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const list = bySymbol.get(deal.symbol ?? '') ?? [];
    list.push(deal);
    bySymbol.set(deal.symbol ?? '', list);
  }
  const out: Record<string, NamedDeal[]> = {};
  for (const [symbol, rows] of bySymbol) {
    if (!symbol) continue;
    rows.sort((a, b) => (a.date === b.date ? b.valueCr - a.valueCr : a.date < b.date ? 1 : -1));
    out[symbol] = rows.slice(0, MAX_PER_SYMBOL);
  }
  const kept = Object.values(out).flat();
  const fii = kept.filter((deal) => deal.category === 'FII').length;
  const dii = kept.filter((deal) => deal.category === 'DII').length;
  const other = kept.filter((deal) => deal.category === 'Other').length;
  return {
    generatedAt,
    source: 'NSE large deals (bulk and block) — official after-close disclosures',
    sourceUrl: 'https://www.nseindia.com/market-data/bulk-deals',
    window: { from, to, days: DAYS },
    stats: { deals: kept.length, symbols: Object.keys(out).length, fii, dii, other },
    note:
      'Only bulk (>=0.5% of listed equity in a session) and block deals are published with a client name. FII/DII labels are classified from that name; Other covers brokers, prop desks, individuals and ambiguous names. Price is the NSE-reported trade / weighted-average price for that client — the single executed price for a block — not the closing price; when many rows for one stock and date show the same price, it is one negotiated price split across clients. NSE does not pair a buy row with a sell row, so opposite-side rows are disclosed deals in the same stock, not confirmed matches.',
    deals: out,
  };
}

function isoDaysAgo(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const to = new Date().toISOString().slice(0, 10);
  const from = isoDaysAgo(DAYS);
  let bulk: NamedDeal[];
  let block: NamedDeal[];
  try {
    [bulk, block] = await Promise.all([
      fetchDeals(from, to, 'bulk'),
      fetchDeals(from, to, 'block'),
    ]);
  } catch (error) {
    const previous = readJson<NamedDealsArtifact>(OUT);
    const detail = error instanceof Error ? error.message : String(error);
    console.warn(
      `named-deals: NSE feed unavailable (${detail}); keeping previous artifact` +
        (previous ? ` (${previous.stats?.deals ?? 0} deals)` : ' (none yet)'),
    );
    return;
  }
  const deals = [...bulk, ...block];
  if (deals.length === 0) {
    console.warn('named-deals: NSE returned no classified FII/DII deals; keeping the previous artifact');
    return;
  }
  const artifact = buildArtifact(deals, from, to);
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  console.log(
    `named-deals: ${artifact.stats.deals} deals · FII ${artifact.stats.fii} · DII ${artifact.stats.dii} · ${artifact.stats.symbols} symbols · ${from} -> ${to} -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('named-deals failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
