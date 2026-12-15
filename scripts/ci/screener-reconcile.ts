/**
 * Apply Screener.in top-strip ratios to analysis.json.
 *
 * Screener is the authority for Indian fundamentals. The nightly shareholding
 * collector already fetches the Screener page; this step reuses those parsed
 * ratios (no extra network calls) and overwrites conflicting Yahoo/Finology
 * values for the refreshed batch. The same rows carry promoter/FII holdings,
 * which overwrite the quote feed's insiders/institutions proxy (0 for Lupin
 * despite a 46.84% pattern promoter stake).
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  price?: number | null;
  metrics?: Record<string, number | null>;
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

    // Promoter/FII from the shareholding pattern itself. The quote feed's
    // insiders/institutions proxy is 0 or missing for many names (Lupin:
    // promoterHolding 0 while the pattern reports 46.84%), which shipped a
    // "0%" peer cell next to a correct pattern panel. Screener wins.
    touched = setHolding(metrics, 'promoterHolding', row.promoter) || touched;
    touched = setHolding(metrics, 'fiiHolding', row.fii) || touched;

    if (row.ratios) {
      touched = setIfNumber(metrics, 'pe', row.ratios.pe) || touched;
      touched = setIfNumber(metrics, 'roe', row.ratios.roe) || touched;
      touched = setIfNumber(metrics, 'roce', row.ratios.roce) || touched;
      touched = setIfNumber(metrics, 'bookValue', row.ratios.bookValue) || touched;
      touched = setIfNumber(metrics, 'dividendYield', row.ratios.dividendYield) || touched;
      touched = setIfNumber(metrics, 'fiftyTwoWeekHigh', row.ratios.high) || touched;
      touched = setIfNumber(metrics, 'fiftyTwoWeekLow', row.ratios.low) || touched;

      const price = stock.price;
      const bookValue = row.ratios.bookValue;
      if (price != null && price > 0 && bookValue != null && bookValue > 0) {
        metrics.pb = Math.round((price / bookValue) * 100) / 100;
        touched = true;
      }
    }

    if (touched) {
      stock.screener = { asOf: row.asOf ?? '', source };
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
