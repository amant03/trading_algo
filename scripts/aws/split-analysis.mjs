// Create /data/analysis/<SYMBOL>.json alongside a synced automation-data
// frontend/public directory. Used by the Lightsail deploy workflow so the
// server answers /api/macro?analysis=SYMBOL from a ~10-25 KB local file
// instead of parsing the 13+ MB analysis.json into memory.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node scripts/aws/split-analysis.mjs <data-dir>');
  process.exit(1);
}
const src = join(dir, 'analysis.json');
if (!existsSync(src)) {
  console.log(`split-analysis: ${src} missing — skipping`);
  process.exit(0);
}

let raw;
try {
  raw = JSON.parse(readFileSync(src, 'utf8'));
} catch (err) {
  console.warn(`split-analysis: cannot parse ${src}: ${err.message}`);
  process.exit(0);
}
if (!raw?.stocks || typeof raw.stocks !== 'object') {
  console.log('split-analysis: no stocks map — skipping');
  process.exit(0);
}

const outDir = join(dir, 'analysis');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const SUMMARY_METRIC_KEYS = [
  'pe', 'pb', 'ps', 'peg', 'roe', 'roce', 'roa', 'netMargin', 'operatingMargin', 'grossMargin',
  'revenueGrowth', 'earningsGrowth', 'growth', 'debtToEquity', 'currentRatio', 'quickRatio',
  'dividendYield', 'eps', 'bookValue', 'beta', 'fiftyTwoWeekHigh', 'fiftyTwoWeekLow', 'avgVolume',
  'promoterHolding', 'fiiHolding', 'targetLow', 'targetMean', 'targetHigh', 'analysts',
];

function summaryEntry(stock) {
  if (!stock || typeof stock !== 'object') return null;
  const srcMetrics = stock.metrics && typeof stock.metrics === 'object' ? stock.metrics : {};
  const metrics = {};
  for (const key of SUMMARY_METRIC_KEYS) metrics[key] = srcMetrics[key] ?? null;
  const pickScreen = (s) =>
    s && typeof s === 'object'
      ? { score: s.score, grade: s.grade, ...(Array.isArray(s.flags) ? { flags: s.flags } : {}) }
      : null;
  const v = stock.verdict && typeof stock.verdict === 'object' ? stock.verdict : null;
  return {
    symbol: stock.symbol,
    name: stock.name ?? null,
    sector: stock.sector ?? null,
    industry: stock.industry ?? null,
    price: stock.price ?? 0,
    marketCap: stock.marketCap ?? null,
    metrics,
    screens: stock.screens
      ? {
          buffett: pickScreen(stock.screens.buffett),
          lynch: pickScreen(stock.screens.lynch),
          graham: pickScreen(stock.screens.graham),
        }
      : null,
    management: stock.management
      ? { score: stock.management.score ?? null, grade: stock.management.grade ?? null }
      : null,
    verdict: v
      ? {
          score: v.score,
          grade: v.grade,
          rating: v.rating,
          fairValueMid: v.fairValueMid ?? null,
          marginOfSafety: v.marginOfSafety,
          targetMean: v.targetMean ?? null,
          analysts: v.analysts ?? null,
        }
      : null,
  };
}

let n = 0;
const generatedAt = typeof raw.generatedAt === 'string' ? raw.generatedAt : null;
const summaryStocks = {};
for (const [symbol, stock] of Object.entries(raw.stocks)) {
  if (!stock || typeof stock !== 'object') continue;
  if (!/^[A-Z0-9][A-Z0-9&_.-]{0,29}$/i.test(symbol)) continue;
  writeFileSync(
    join(outDir, `${symbol}.json`),
    JSON.stringify({ generatedAt, stock, sparkline: raw.sparklines?.[symbol] ?? null }),
  );
  const summary = summaryEntry(stock);
  if (summary) summaryStocks[symbol] = summary;
  n += 1;
}
const summaryJson = JSON.stringify({ generatedAt, stocks: summaryStocks });
writeFileSync(join(dir, 'analysis-summary.json'), summaryJson);
console.log(
  `split-analysis: wrote ${n} symbol files + summary (${(summaryJson.length / 1024).toFixed(0)} KB) to ${dir}`,
);
