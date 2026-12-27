/**
 * Mutual-fund portfolio holdings snapshot for the hidden funds page.
 *
 * Reads the free monthly portfolio-holdings feed mirrored from AMFI/AMC
 * disclosures by Tigzig (unauthenticated, no cookies), keeps each fund's
 * latest month and its top equity holdings, and writes:
 *
 *   frontend/public/mutual-funds-holdings.json
 *
 * Run: npx tsx scripts/ci/mutual-funds.ts
 */
import { renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_URL = 'https://api.tigzig.com/downloads/mf_portfolio_holdings.csv';
const OUT = join(process.cwd(), 'frontend', 'public', 'mutual-funds-holdings.json');
const TOP_HOLDINGS = 20;

export interface FundPortfolioHolding {
  symbol: string | null;
  name: string;
  pct: number;
  valueCr: number | null;
}

export interface FundHoldingsEntry {
  fundCode: string;
  category: string | null;
  monthEnd: string;
  holdings: FundPortfolioHolding[];
}

export interface MutualFundHoldingsArtifact {
  generatedAt: string;
  source: string;
  monthEnd: string | null;
  note: string;
  funds: Record<string, FundHoldingsEntry>;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
  }
  return rows;
}

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export function buildHoldingsArtifact(
  csv: string,
  generatedAt = new Date().toISOString(),
): MutualFundHoldingsArtifact {
  const rows = parseCsv(csv);
  if (rows.length < 2) return { generatedAt, source: SOURCE_URL, monthEnd: null, note: '', funds: {} };
  const header = rows[0].map((cell) => cell.trim());
  const col = (name: string): number => header.indexOf(name);
  const idx = {
    fundCode: col('fund_code'),
    fundName: col('fund_name'),
    fundCategory: col('fund_category'),
    monthEnd: col('month_end'),
    securityName: col('security_name'),
    nseSymbol: col('nse_symbol'),
    marketValueLakh: col('market_value_lakh'),
    pct: col('pct_of_fund'),
    assetGroup: col('asset_group'),
    instrumentName: col('instrument_name_as_filed'),
  };

  const latestMonth = new Map<string, string>();
  for (const row of rows.slice(1)) {
    const name = row[idx.fundName]?.trim();
    const month = row[idx.monthEnd]?.trim();
    if (!name || !month) continue;
    const current = latestMonth.get(name);
    if (!current || month > current) latestMonth.set(name, month);
  }

  const funds: Record<string, FundHoldingsEntry> = {};
  const grouped = new Map<string, FundHoldingsEntry>();
  for (const row of rows.slice(1)) {
    const name = row[idx.fundName]?.trim();
    const month = row[idx.monthEnd]?.trim();
    if (!name || !month || latestMonth.get(name) !== month) continue;
    if ((row[idx.assetGroup] ?? '').trim().toLowerCase() !== 'equity') continue;
    const symbol = row[idx.nseSymbol]?.trim().toUpperCase() || null;
    const pct = Number(row[idx.pct]);
    if (!symbol || !Number.isFinite(pct)) continue;
    const entry =
      grouped.get(name) ??
      {
        fundCode: row[idx.fundCode]?.trim() || '',
        category: row[idx.fundCategory]?.trim() || null,
        monthEnd: month,
        holdings: [],
      };
    const lakhs = Number(row[idx.marketValueLakh]);
    entry.holdings.push({
      symbol,
      name: (row[idx.instrumentName] ?? '').trim() || (row[idx.securityName] ?? '').trim() || symbol,
      pct: round(pct, 2),
      valueCr: Number.isFinite(lakhs) ? round(lakhs / 100, 1) : null,
    });
    grouped.set(name, entry);
  }

  let overallMonth: string | null = null;
  for (const [name, entry] of grouped) {
    entry.holdings.sort((a, b) => b.pct - a.pct);
    entry.holdings = entry.holdings.slice(0, TOP_HOLDINGS);
    funds[name] = entry;
    if (!overallMonth || entry.monthEnd > overallMonth) overallMonth = entry.monthEnd;
  }

  return {
    generatedAt,
    source: SOURCE_URL,
    monthEnd: overallMonth,
    note: 'Monthly equity portfolio holdings published by AMCs (via the AMFI mirror on Tigzig). Top holdings by weight; equity only.',
    funds,
  };
}

async function main(): Promise<void> {
  const res = await fetch(SOURCE_URL, {
    headers: { 'User-Agent': 'TradeAlgo/1.0 (unaudited public AMFI mirror)', Accept: 'text/csv' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`holdings feed returned HTTP ${res.status}`);
  const artifact = buildHoldingsArtifact(await res.text());
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  console.log(
    `mutual-funds: ${Object.keys(artifact.funds).length} funds · month ${artifact.monthEnd ?? 'unknown'} -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('mutual-funds failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
