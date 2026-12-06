/**
 * Apply Screener.in top-strip ratios to analysis.json.
 *
 * Screener is the authority for Indian fundamentals. The nightly shareholding
 * collector already fetches the Screener page; this step reuses those parsed
 * ratios (no extra network calls) and overwrites conflicting Yahoo/Finology
 * values for the refreshed batch.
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

export function applyScreenerRatios(
  analysis: Analysis,
  shareholding: ShareArtifact,
  source = 'https://www.screener.in',
): ReconcileResult {
  let updated = 0;
  const symbols: string[] = [];
  for (const [symbol, row] of Object.entries(shareholding.data ?? {})) {
    const stock = analysis.stocks?.[symbol];
    if (!stock || !row.ratios) continue;
    const metrics = (stock.metrics ??= {});
    let touched = false;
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
