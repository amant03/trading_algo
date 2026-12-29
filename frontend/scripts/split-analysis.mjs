// Split the large automation-data analysis.json into one small file per
// symbol, so opening /stock/TCS downloads ~10-25 KB instead of 13+ MB and
// never blocks the main thread parsing the full fundamentals book.
//
// Mirrors split-signals.mjs: in CI/Vercel it fetches the fresh automation-data
// copy; locally it can reuse an existing split or fetch once. The generated
// directory is git-ignored and served at /analysis/<SYMBOL>.json.
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'analysis');
const localSrc = join(root, 'public', 'analysis.json');
const analysisUrl =
  process.env.ANALYSIS_URL ??
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/analysis.json';

// Fast path for local dev: already split and not a CI/Vercel build.
const hasExisting = existsSync(outDir) && readdirSync(outDir).some((f) => f.endsWith('.json'));
const forceFetch = Boolean(process.env.VERCEL || process.env.CI || process.env.ANALYSIS_SYNC === '1');
if (hasExisting && !forceFetch) {
  console.log('split-analysis: existing split reused');
  process.exit(0);
}

async function loadAnalysis() {
  const local = existsSync(localSrc) ? JSON.parse(readFileSync(localSrc, 'utf8')) : null;
  const shouldFetch = forceFetch || !local;
  if (!shouldFetch) return { raw: local, source: 'local' };
  try {
    const res = await fetch(analysisUrl, {
      headers: { 'User-Agent': 'tradealgo-build', Accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = JSON.parse(await res.text());
    if (!raw?.stocks || typeof raw.stocks !== 'object') throw new Error('missing stocks map');
    return { raw, source: `remote ${analysisUrl}` };
  } catch (err) {
    if (!local) {
      console.warn(`split-analysis: unavailable (${err.message}); per-symbol API fallback will be used`);
      return { raw: null, source: 'unavailable' };
    }
    console.warn(`split-analysis: remote fetch failed (${err.message}); using local analysis.json`);
    return { raw: local, source: 'local fallback' };
  }
}

const { raw, source } = await loadAnalysis();
if (!raw?.stocks) process.exit(0);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const SUMMARY_METRIC_KEYS = [
  'pe', 'pb', 'ps', 'peg', 'roe', 'roce', 'roa', 'netMargin', 'operatingMargin', 'grossMargin',
  'revenueGrowth', 'earningsGrowth', 'growth', 'debtToEquity', 'currentRatio', 'quickRatio',
  'dividendYield', 'eps', 'bookValue', 'beta', 'fiftyTwoWeekHigh', 'fiftyTwoWeekLow', 'avgVolume',
  'promoterHolding', 'fiiHolding', 'targetLow', 'targetMean', 'targetHigh', 'analysts',
];

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d',
  ndash: '\u2013', mdash: '\u2014', hellip: '\u2026', middot: '\u00b7',
  bull: '\u2022', copy: '\u00a9', reg: '\u00ae', trade: '\u2122',
};

/** Scraper feeds occasionally leak HTML entities into company/sector text.
 *  Decode them at build time so no screen can show "&amp;" literally. */
function decodeEntities(value) {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    const key = String(code).toLowerCase();
    if (key in NAMED_ENTITIES) return NAMED_ENTITIES[key];
    const point = key.startsWith('#x')
      ? Number.parseInt(key.slice(2), 16)
      : key.startsWith('#')
        ? Number.parseInt(key.slice(1), 10)
        : Number.NaN;
    return Number.isFinite(point) ? String.fromCodePoint(point) : match;
  });
}

function cleanDeep(value) {
  if (typeof value === 'string') return decodeEntities(value);
  if (Array.isArray(value)) return value.map(cleanDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = cleanDeep(item);
    return out;
  }
  return value;
}

function normalizeManagement(management) {
  if (!management || typeof management !== 'object') return null;
  return {
    ...management,
    score: typeof management.score === 'number' ? management.score : null,
    grade: typeof management.grade === 'string' ? management.grade : null,
    thesis: typeof management.thesis === 'string' ? management.thesis : '',
    checks: Array.isArray(management.checks) ? management.checks : [],
    cases: Array.isArray(management.cases) ? management.cases : [],
    founders: Array.isArray(management.founders) ? management.founders : [],
  };
}

/** Compact row for list screens (Screener/Insights): enough for scores,
 *  filters and tables, but strips financial statements, descriptions, peers,
 *  reports, theses and summaries that only the stock page needs. Management
 *  keeps its full shape (checks/cases/founders) because the stock page renders
 *  this summary entry while the per-symbol payload loads; trimming checks here
 *  used to crash the overview with "checks is not iterable". */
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
    management: normalizeManagement(stock.management),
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
let bytes = 0;
let max = 0;
const generatedAt = typeof raw.generatedAt === 'string' ? raw.generatedAt : null;
const summaryStocks = {};
for (const [symbol, stock] of Object.entries(raw.stocks)) {
  if (!stock || typeof stock !== 'object') continue;
  if (!/^[A-Z0-9][A-Z0-9&_.-]{0,29}$/i.test(symbol)) continue;
  const cleanStock = cleanDeep(stock);
  cleanStock.management = normalizeManagement(cleanStock.management);
  const payload = JSON.stringify({
    generatedAt,
    stock: cleanStock,
    sparkline: raw.sparklines?.[symbol] ?? null,
  });
  // Raw filename: the API URL encodes `&` (M&M -> M%26M.json) and static
  // servers decode the request path back to the real filename.
  writeFileSync(join(outDir, `${symbol}.json`), payload);
  const summary = summaryEntry(cleanStock);
  if (summary) summaryStocks[symbol] = summary;
  n += 1;
  bytes += payload.length;
  if (payload.length > max) max = payload.length;
}

const summaryJson = JSON.stringify({ generatedAt, stocks: summaryStocks });
writeFileSync(join(root, 'public', 'analysis-summary.json'), summaryJson);

console.log(
  `split-analysis: source=${source}; ${n} symbols, ${(bytes / 1024 / 1024).toFixed(2)} MB per-symbol, ` +
    `summary ${(summaryJson.length / 1024).toFixed(0)} KB, largest ${(max / 1024).toFixed(1)} KB`,
);
