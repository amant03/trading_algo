// Split the monolithic signals.json into one small file per symbol.
// The stock page used to JSON.parse the whole ~11MB file in the browser,
// which froze and crashed tabs. Each file is the last 40 signals only.
//
// In CI/Vercel the build fetches the latest signals from the `automation-data`
// branch. That removes the old need to push build inputs to protected `main`:
// the data branch is the source of truth, and a daily deploy rebuilds /sig.
// Local builds keep using the checked-in copy unless it is missing.
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'public', 'signals.json');
const outDir = join(root, 'public', 'sig');
const signalsUrl =
  process.env.SIGNALS_URL ??
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/signals.json';

async function loadSignals() {
  const local = existsSync(src) ? JSON.parse(readFileSync(src, 'utf8')) : null;
  const shouldFetch = Boolean(process.env.VERCEL || process.env.CI) || !local;
  if (!shouldFetch) return { raw: local, source: 'local' };

  try {
    // Unauthenticated, cookie-free fetch (incognito-equivalent). Never use a
    // browser profile or a logged-in session for data collection.
    const res = await fetch(signalsUrl, {
      headers: { 'User-Agent': 'tradealgo-build' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = JSON.parse(await res.text());
    if (!raw?.data || typeof raw.data !== 'object') throw new Error('missing data map');
    return { raw, source: `remote ${signalsUrl}` };
  } catch (err) {
    if (!local) throw new Error(`signals.json unavailable locally and remote fetch failed: ${err.message}`);
    console.warn(`split-signals: remote fetch failed (${err.message}); using local signals.json`);
    return { raw: local, source: 'local fallback' };
  }
}

const { raw, source } = await loadSignals();
const data = raw?.data && typeof raw.data === 'object' ? raw.data : {};

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

let n = 0;
let bytes = 0;
let max = 0;
for (const [sym, sigs] of Object.entries(data)) {
  if (!Array.isArray(sigs) || sigs.length === 0) continue;
  const body = JSON.stringify({ symbol: sym, signals: sigs.slice(0, 40) });
  writeFileSync(join(outDir, `${encodeURIComponent(sym)}.json`), body);
  n += 1;
  bytes += body.length;
  if (body.length > max) max = body.length;
}

if (!n) {
  console.error('split-signals: signals.json had no per-symbol data');
  process.exit(1);
}

console.log(
  `split-signals: source=${source}; ${n} symbols, ${(bytes / 1024 / 1024).toFixed(2)} MB total, largest ${(max / 1024).toFixed(1)} KB`,
);

// Keep the Finology artifacts close to the deployment. The nightly workflows
// publish them to `automation-data`; local builds keep any checked-in copy and
// the live APIs still answer per symbol.
async function syncArtifact(fileName, url) {
  if (!(process.env.VERCEL || process.env.CI)) return;
  const dest = join(root, 'public', fileName);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'tradealgo-build' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = JSON.parse(await res.text());
    if (!raw?.data || typeof raw.data !== 'object' || !Object.keys(raw.data).length) {
      throw new Error('missing data map');
    }
    writeFileSync(dest, JSON.stringify(raw));
    console.log(`split-signals: ${fileName} synced (${Object.keys(raw.data).length} symbols)`);
  } catch (err) {
    console.warn(`split-signals: ${fileName} sync failed (${err.message}); keeping local artifact`);
  }
}

const artifactBase = 'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public';
await syncArtifact(
  'finology-ratios.json',
  process.env.RATIOS_URL ?? `${artifactBase}/finology-ratios.json`,
);
await syncArtifact(
  'perplexity-finance.json',
  process.env.PERPLEXITY_URL ?? `${artifactBase}/perplexity-finance.json`,
);
await syncArtifact(
  'company-profiles.json',
  process.env.PROFILES_URL ?? `${artifactBase}/company-profiles.json`,
);
