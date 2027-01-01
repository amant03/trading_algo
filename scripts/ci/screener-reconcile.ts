/**
 * Apply Screener.in top-strip ratios to analysis.json.
 *
 * Screener is the authority for Indian fundamentals. The nightly shareholding
 * collector already fetches the Screener page; this step reuses those parsed
 * ratios (no extra network calls) and overwrites conflicting Yahoo/Finology
 * values for the refreshed batch. The same rows carry promoter/FII holdings,
 * which overwrite the quote feed's insiders/institutions proxy (0 for Lupin
 * despite a 46.84% pattern promoter stake).
 *
 * Stocks with no shareholding row are cleared to null: the only prior source
 * for those fields was Yahoo's insiders/institutions proxy (HINDCOPPER showed
 * "Promoter holding just 1%" while its NSE filing reports 60.14%). Leaving the
 * proxy in place makes the management panel lie; null renders as "—" until a
 * filing row is collected.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncManagementPromoter, type MgmtAnalysis } from './management.ts';
import { applyScreener, buildEntry, emptyMetrics, type ScreenerFundamentals } from '../../frontend/src/lib/funda.ts';

interface Ratios {
  pe: number | null;
  bookValue: number | null;
  dividendYield: number | null;
  roce: number | null;
  roe: number | null;
  high: number | null;
  low: number | null;
}

interface ShareRow {
  asOf?: string;
  /** Screener shareholding pattern: promoter + promoter group %, FII %. */
  promoter?: number | null;
  fii?: number | null;
  ratios?: Ratios | null;
}

interface ShareArtifact {
  data?: Record<string, ShareRow>;
}

interface Stock {
  symbol?: string;
  name?: string | null;
  sector?: string | null;
  industry?: string | null;
  price?: number | null;
  marketCap?: number | null;
  metrics?: Record<string, number | null>;
  screens?: unknown;
  verdict?: Record<string, unknown>;
  opinion?: { risks?: string[] };
  management?: MgmtAnalysis | null;
  financials?: ScreenerFundamentals | null;
  screener?: { asOf: string; source: string };
}

interface Analysis {
  stocks?: Record<string, Stock>;
  screenerReconciledAt?: string;
}

export interface ReconcileResult {
  updated: number;
  symbols: string[];
}

function setIfNumber(metrics: Record<string, number | null>, key: string, value: number | null | undefined): boolean {
  if (value == null || !Number.isFinite(value)) return false;
  metrics[key] = value;
  return true;
}

/**
 * Holdings follow the codebase convention (lib/funda.ts buildEntry): a real
 * figure is kept, anything else becomes null so the UI shows "—" instead of
 * a fabricated 0%. The artifact spells "no such bucket" as null (HDFC Bank
 * publishes no Promoters row) and omits the key entirely on rows that carry
 * ratios only — absent key leaves metrics alone, a present null clears a
 * stale quote-feed value.
 */
function setHolding(metrics: Record<string, number | null>, key: string, value: number | null | undefined): boolean {
  if (value === undefined) return false;
  const next = value != null && Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
  if (metrics[key] === next) return false;
  metrics[key] = next;
  return true;
}

/**
 * The opinion risk line is built at fundamentals time from whatever promoter
 * figure was on the entry then (for years: the Yahoo insiders proxy, e.g.
 * "Promoter holding only 1%" for BAJAJHLDNG at a real 51.46%). Rebuild that
 * one line from the Screener figure so the two never disagree on screen.
 */
function syncPromoterRisk(stock: Stock, promoter: number | null | undefined): boolean {
  if (promoter === undefined || !stock.opinion || !Array.isArray(stock.opinion.risks)) return false;
  const kept = stock.opinion.risks.filter((r) => !/^Promoter holding only /i.test(r));
  if (promoter != null && promoter > 0 && promoter < 40) {
    kept.push(`Promoter holding only ${Math.round(promoter)}%`);
  }
  const unchanged = kept.length === stock.opinion.risks.length
    && kept.every((r, i) => r === stock.opinion!.risks![i]);
  if (unchanged) return false;
  stock.opinion.risks = kept;
  return true;
}

/** Recompute screens, verdict and opinion after a ratio update so the
 *  displayed ratios and the model score always come from the same numbers. */
function rebuildModel(stock: Stock, symbol: string): void {
  const price = Number(stock.price ?? 0);
  if (!(price > 0)) return;
  const m = emptyMetrics(symbol, {
    name: stock.name ?? symbol,
    sector: stock.sector ?? null,
    industry: stock.industry ?? null,
    price,
  });
  for (const [key, value] of Object.entries(stock.metrics ?? {})) {
    if (value != null && Number.isFinite(Number(value))) {
      (m as unknown as Record<string, unknown>)[key] = Number(value);
    }
  }
  m.price = price;
  m.marketCap = stock.marketCap ?? m.marketCap;
  const verdict = (stock.verdict ?? {}) as Record<string, unknown>;
  for (const key of ['targetLow', 'targetMean', 'targetHigh', 'analysts'] as const) {
    const value = verdict[key];
    if (value != null && Number.isFinite(Number(value))) (m as unknown as Record<string, unknown>)[key] = Number(value);
  }
  if (stock.financials) applyScreener(m, stock.financials);
  const rebuilt = buildEntry({
    symbol,
    name: stock.name ?? symbol,
    m,
    price,
    financials: stock.financials ?? null,
  });
  // Keep the authoritative holding precision (e.g. 46.84%) that the
  // shareholding pattern stores; buildEntry rounds it to a whole percent.
  stock.metrics = {
    ...rebuilt.metrics,
    promoterHolding: stock.metrics?.promoterHolding ?? rebuilt.metrics.promoterHolding,
    fiiHolding: stock.metrics?.fiiHolding ?? rebuilt.metrics.fiiHolding,
  };
  stock.screens = rebuilt.screens;
  stock.verdict = { ...(stock.verdict ?? {}), ...rebuilt.verdict };
  stock.opinion = rebuilt.opinion;
}

export function applyScreenerRatios(
  analysis: Analysis,
  shareholding: ShareArtifact,
  source = 'https://www.screener.in',
): ReconcileResult {
  let updated = 0;
  const symbols: string[] = [];
  for (const [symbol, row] of Object.entries(shareholding.data ?? {})) {
    const stock = analysis.stocks?.[symbol];
    if (!stock) continue;
    const metrics = (stock.metrics ??= {});
    let touched = false;
    let ratiosTouched = false;

    // Promoter/FII from the shareholding pattern itself. The quote feed's
    // insiders/institutions proxy is 0 or missing for many names (Lupin:
    // promoterHolding 0 while the pattern reports 46.84%), which shipped a
    // "0%" peer cell next to a correct pattern panel. Screener wins.
    touched = setHolding(metrics, 'promoterHolding', row.promoter) || touched;
    touched = setHolding(metrics, 'fiiHolding', row.fii) || touched;
    if (row.promoter !== undefined) {
      touched = syncPromoterRisk(stock, metrics.promoterHolding) || touched;
      // Keep the management panel's promoter check/score on the same figure
      // as the shareholding pattern (it used to carry a stale Yahoo 1%).
      touched = syncManagementPromoter(stock.management, metrics.promoterHolding ?? null) || touched;
    }

    const fin = stock.financials;
    const view = fin?.views?.[fin.defaultView ?? 'consolidated'];
    const snap = view?.snapshot;
    // The shareholding page is always Screener's consolidated page. On a
    // standalone-default stock (banks/NBFCs/AMCs) those consolidated ratios
    // must not overwrite the standalone model; use the selected view's own
    // Screener snapshot instead.
    const ratioSource: Record<string, number | null> | undefined =
      fin?.defaultView === 'standalone' && snap
        ? (snap as unknown as Record<string, number | null>)
        : ((row.ratios ?? snap) as unknown as Record<string, number | null> | undefined);
    if (ratioSource) {
      const ratioBefore = JSON.stringify([
        metrics.pe,
        metrics.roe,
        metrics.roce,
        metrics.bookValue,
        metrics.dividendYield,
        metrics.fiftyTwoWeekHigh,
        metrics.fiftyTwoWeekLow,
        metrics.pb,
      ]);
      touched = setIfNumber(metrics, 'pe', ratioSource.pe) || touched;
      touched = setIfNumber(metrics, 'roe', ratioSource.roe) || touched;
      touched = setIfNumber(metrics, 'roce', ratioSource.roce) || touched;
      touched = setIfNumber(metrics, 'bookValue', ratioSource.bookValue) || touched;
      touched = setIfNumber(metrics, 'dividendYield', ratioSource.dividendYield) || touched;
      touched = setIfNumber(metrics, 'fiftyTwoWeekHigh', ratioSource.high) || touched;
      touched = setIfNumber(metrics, 'fiftyTwoWeekLow', ratioSource.low) || touched;
      const price = stock.price;
      const bookValue = ratioSource.bookValue;
      if (price != null && price > 0 && bookValue != null && bookValue > 0) {
        metrics.pb = Math.round((price / bookValue) * 100) / 100;
        touched = true;
      } else if ('pb' in ratioSource) {
        touched = setIfNumber(metrics, 'pb', ratioSource.pb) || touched;
      }
      ratiosTouched =
        JSON.stringify([
          metrics.pe,
          metrics.roe,
          metrics.roce,
          metrics.bookValue,
          metrics.dividendYield,
          metrics.fiftyTwoWeekHigh,
          metrics.fiftyTwoWeekLow,
          metrics.pb,
        ]) !== ratioBefore;
    }

    if (touched) {
      stock.screener = { asOf: row.asOf ?? '', source };
      // Rebuild the model only when a ratio moved; holdings-only updates must
      // keep the existing thesis/opinion wording (promoter line is synced above).
      if (ratiosTouched) rebuildModel(stock, symbol);
      updated += 1;
      symbols.push(symbol);
    }
  }

  // No shareholding row: clear every legacy Yahoo-proxy holding and remove the
  // promoter check/risk lines derived from it. This is what made HINDCOPPER,
  // TCS, RELIANCE etc. claim "Promoter holding just 1%" while the real pattern
  // was missing from the artifact.
  const shareRows = shareholding.data ?? {};
  for (const [symbol, stock] of Object.entries(analysis.stocks ?? {})) {
    if (Object.prototype.hasOwnProperty.call(shareRows, symbol)) continue;
    const metrics = (stock.metrics ??= {});
    let touched = false;
    for (const key of ['promoterHolding', 'fiiHolding'] as const) {
      if (metrics[key] != null) {
        metrics[key] = null;
        touched = true;
      }
    }
    if (syncPromoterRisk(stock, null)) touched = true;
    if (syncManagementPromoter(stock.management, null)) touched = true;
    if (touched) {
      updated += 1;
      symbols.push(symbol);
    }
  }

  analysis.screenerReconciledAt = new Date().toISOString();
  return { updated, symbols };
}

function main(): void {
  const analysisPath = join(process.cwd(), 'frontend', 'public', 'analysis.json');
  const sharePath = join(process.cwd(), 'frontend', 'public', 'shareholding.json');
  if (!existsSync(analysisPath)) throw new Error('analysis.json not found');
  if (!existsSync(sharePath)) throw new Error('shareholding.json not found');

  const analysis = JSON.parse(readFileSync(analysisPath, 'utf8')) as Analysis;
  const shareholding = JSON.parse(readFileSync(sharePath, 'utf8')) as ShareArtifact;
  const result = applyScreenerRatios(analysis, shareholding);

  if (result.updated > 0) {
    const tmp = `${analysisPath}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(analysis)}\n`);
    renameSync(tmp, analysisPath);
  }
  console.log(`screener-reconcile: updated=${result.updated} (${result.symbols.slice(0, 12).join(', ')})`);
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
