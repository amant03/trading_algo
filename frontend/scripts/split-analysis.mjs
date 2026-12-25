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

let n = 0;
let bytes = 0;
let max = 0;
const generatedAt = typeof raw.generatedAt === 'string' ? raw.generatedAt : null;
for (const [symbol, stock] of Object.entries(raw.stocks)) {
  if (!stock || typeof stock !== 'object') continue;
  const payload = JSON.stringify({
    generatedAt,
    stock,
    sparkline: raw.sparklines?.[symbol] ?? null,
  });
  // Raw filename: the API URL encodes `&` (M&M -> M%26M.json) and static
  // servers decode the request path back to the real filename.
  writeFileSync(join(outDir, `${symbol}.json`), payload);
  n += 1;
  bytes += payload.length;
  if (payload.length > max) max = payload.length;
}

console.log(
  `split-analysis: source=${source}; ${n} symbols, ${(bytes / 1024 / 1024).toFixed(2)} MB total, largest ${(max / 1024).toFixed(1)} KB`,
);
