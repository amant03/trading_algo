/**
 * Institutional stock/sector activity — derived from quarterly shareholding.
 *
 * `fii-dii.json` is market-level cash flow: it tells you how much foreign or
 * domestic money moved, never *where*. Screener.in publishes the quarterly
 * FII/DII stake for every company, so the change between the last two quarters
 * is the honest stock-level signal available to this project.
 *
 * This script turns `shareholding.json` + `sector-analysis.json` into a small,
 * pre-aggregated artifact:
 *   - per-stock change in FII/DII stake (percentage points)
 *   - an estimated ₹ value (stake change × latest market cap)
 *   - the same sums rolled up by sector
 *
 * It is directional and quarterly, not a daily cash-flow attribution. The UI
 * labels it that way; do not present the ₹ value as an actual trade print.
 *
 * Run: npx tsx scripts/ci/institutional-activity.ts
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface HoldingPoint {
  date: string;
  label: string;
  value: number | null;
}

export interface ShareholdingRow {
  symbol: string;
  asOf: string;
  fii: number | null;
  dii: number | null;
  fiiSeries?: HoldingPoint[];
  diiSeries?: HoldingPoint[];
  ratios?: { marketCapCr?: number | null } | null;
}

export interface ShareholdingArtifact {
  data?: Record<string, ShareholdingRow>;
}

export interface SectorAnalysisArtifact {
  sectors?: { slug: string; name: string }[];
  members?: Record<string, { symbol: string; name: string }[]>;
  symbolSectors?: Record<string, string>;
}

export interface AnalysisArtifact {
  stocks?: Record<string, { price?: number | null }>;
}

export interface InstitutionalStock {
  symbol: string;
  name: string;
  sector: string | null;
  sectorName: string | null;
  marketCapCr: number | null;
  /** Last close used to turn the estimated ₹ value into shares. */
  price: number | null;
  /** Latest quarter level, % of equity. */
  fiiPct: number | null;
  diiPct: number | null;
  /** Change vs the previous quarter, percentage points. */
  fiiDeltaPp: number | null;
  diiDeltaPp: number | null;
  /** Estimate: delta fraction × latest market cap, ₹ crore. */
  fiiValueCr: number | null;
  diiValueCr: number | null;
  /** Estimate: ₹ value ÷ last close, number of shares. */
  fiiQty: number | null;
  diiQty: number | null;
  from: string | null;
  to: string | null;
}

export interface InstitutionalSector {
  slug: string;
  name: string;
  stocks: number;
  /** Market-cap weighted change in stake, percentage points. */
  fiiDeltaPp: number | null;
  diiDeltaPp: number | null;
  fiiValueCr: number;
  diiValueCr: number;
  marketCapCr: number;
}

export interface InstitutionalActivity {
  generatedAt: string;
  asOf: string | null;
  from: string | null;
  basis: string;
  coverage: number;
  stocks: InstitutionalStock[];
  sectors: InstitutionalSector[];
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** ₹ crore ÷ ₹ per share -> shares. 1 crore = 10,000,000. */
function sharesOf(valueCr: number | null, price: number | null): number | null {
  if (valueCr === null || price === null || !(price > 0)) return null;
  const shares = Math.round((valueCr * 1e7) / price);
  return Number.isFinite(shares) ? shares : null;
}

/** The quarter most companies report, so a few early filers don't relabel the page. */
function mostCommon(values: (string | null)[]): string | null {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

export function latestMove(
  series: HoldingPoint[] | undefined,
): { from: string; to: string; delta: number; latest: number } | null {
  if (!series || series.length < 2) return null;
  const to = series[series.length - 1];
  const from = series[series.length - 2];
  const a = num(to?.value);
  const b = num(from?.value);
  if (a === null || b === null) return null;
  return { from: from.label, to: to.label, delta: round(a - b), latest: a };
}

export function buildInstitutionalActivity(
  rows: Record<string, ShareholdingRow>,
  sector: SectorAnalysisArtifact,
  generatedAt = new Date().toISOString(),
  prices: Record<string, number | null> = {},
): InstitutionalActivity {
  const sectorMap = sector.symbolSectors ?? {};
  const sectorNames = new Map((sector.sectors ?? []).map((s) => [s.slug, s.name]));
  const stockNames = new Map<string, string>();
  for (const members of Object.values(sector.members ?? {})) {
    for (const member of members) stockNames.set(member.symbol, member.name);
  }

  const stocks: InstitutionalStock[] = [];
  for (const [symbol, row] of Object.entries(rows)) {
    if (!row) continue;
    const fii = latestMove(row.fiiSeries);
    const dii = latestMove(row.diiSeries);
    if (!fii && !dii) continue;

    const marketCapCr = num(row.ratios?.marketCapCr);
    const price = num(prices[symbol]);
    const fiiValueCr = fii && marketCapCr !== null ? round((fii.delta / 100) * marketCapCr) : null;
    const diiValueCr = dii && marketCapCr !== null ? round((dii.delta / 100) * marketCapCr) : null;
    const slug = sectorMap[symbol] ?? null;
    stocks.push({
      symbol,
      name: stockNames.get(symbol) ?? symbol,
      sector: slug,
      sectorName: slug ? (sectorNames.get(slug) ?? slug) : null,
      marketCapCr,
      price,
      fiiPct: num(row.fii) ?? fii?.latest ?? null,
      diiPct: num(row.dii) ?? dii?.latest ?? null,
      fiiDeltaPp: fii?.delta ?? null,
      diiDeltaPp: dii?.delta ?? null,
      fiiValueCr,
      diiValueCr,
      fiiQty: sharesOf(fiiValueCr, price),
      diiQty: sharesOf(diiValueCr, price),
      from: (fii ?? dii)?.from ?? null,
      to: (fii ?? dii)?.to ?? null,
    });
  }

  stocks.sort((a, b) => {
    const aMax = Math.max(
      Math.abs(a.fiiValueCr ?? 0),
      Math.abs(a.diiValueCr ?? 0),
      Math.abs(a.fiiDeltaPp ?? 0),
      Math.abs(a.diiDeltaPp ?? 0),
    );
    const bMax = Math.max(
      Math.abs(b.fiiValueCr ?? 0),
      Math.abs(b.diiValueCr ?? 0),
      Math.abs(b.fiiDeltaPp ?? 0),
      Math.abs(b.diiDeltaPp ?? 0),
    );
    return bMax - aMax;
  });

  const buckets = new Map<
    string,
    {
      stocks: Set<string>;
      fiiNum: number;
      fiiCap: number;
      diiNum: number;
      diiCap: number;
      fiiValueCr: number;
      diiValueCr: number;
      marketCapCr: number;
    }
  >();

  for (const stock of stocks) {
    if (!stock.sector) continue;
    const bucket = buckets.get(stock.sector) ?? {
      stocks: new Set<string>(),
      fiiNum: 0,
      fiiCap: 0,
      diiNum: 0,
      diiCap: 0,
      fiiValueCr: 0,
      diiValueCr: 0,
      marketCapCr: 0,
    };
    bucket.stocks.add(stock.symbol);
    const cap = stock.marketCapCr ?? 0;
    bucket.marketCapCr += cap;
    if (stock.fiiDeltaPp !== null && cap > 0) {
      bucket.fiiNum += stock.fiiDeltaPp * cap;
      bucket.fiiCap += cap;
      bucket.fiiValueCr += stock.fiiValueCr ?? 0;
    }
    if (stock.diiDeltaPp !== null && cap > 0) {
      bucket.diiNum += stock.diiDeltaPp * cap;
      bucket.diiCap += cap;
      bucket.diiValueCr += stock.diiValueCr ?? 0;
    }
    buckets.set(stock.sector, bucket);
  }

  const sectors: InstitutionalSector[] = [...buckets.entries()].map(([slug, bucket]) => ({
    slug,
    name: sectorNames.get(slug) ?? slug,
    stocks: bucket.stocks.size,
    fiiDeltaPp: bucket.fiiCap ? round(bucket.fiiNum / bucket.fiiCap) : null,
    diiDeltaPp: bucket.diiCap ? round(bucket.diiNum / bucket.diiCap) : null,
    fiiValueCr: round(bucket.fiiValueCr),
    diiValueCr: round(bucket.diiValueCr),
    marketCapCr: round(bucket.marketCapCr),
  }));

  sectors.sort((a, b) => {
    const aMax = Math.max(Math.abs(a.fiiValueCr), Math.abs(a.diiValueCr));
    const bMax = Math.max(Math.abs(b.fiiValueCr), Math.abs(b.diiValueCr));
    return bMax - aMax;
  });

  const asOf = mostCommon(stocks.map((s) => s.to));
  const from = mostCommon(stocks.map((s) => s.from));

  return {
    generatedAt,
    asOf,
    from,
    basis:
      'Quarterly change in FII/DII shareholding (Screener.in). ₹ values are an estimate — change in stake × latest market cap — not daily cash-market trades. Share quantities are that value ÷ the last close.',
    coverage: stocks.length,
    stocks,
    sectors,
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

function main(): void {
  const publicDir = join(process.cwd(), 'frontend', 'public');
  const shareholding = readJson<ShareholdingArtifact>(join(publicDir, 'shareholding.json'));
  const sector = readJson<SectorAnalysisArtifact>(join(publicDir, 'sector-analysis.json'));
  const analysis = readJson<AnalysisArtifact>(join(publicDir, 'analysis.json'));
  if (!shareholding?.data || !sector) {
    console.warn('institutional-activity: shareholding or sector-analysis artifact missing');
    return;
  }

  const prices: Record<string, number | null> = {};
  for (const [symbol, row] of Object.entries(analysis?.stocks ?? {})) {
    prices[symbol] = num(row.price);
  }

  const activity = buildInstitutionalActivity(shareholding.data, sector, new Date().toISOString(), prices);
  const out = join(publicDir, 'institutional-activity.json');
  const tmp = `${out}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(activity)}\n`);
  renameSync(tmp, out);
  console.log(
    `institutional-activity: ${activity.coverage} stocks · ${activity.sectors.length} sectors · ${activity.from ?? '?'} -> ${activity.asOf ?? '?'} -> ${out}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main();
