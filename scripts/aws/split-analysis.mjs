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

let n = 0;
const generatedAt = typeof raw.generatedAt === 'string' ? raw.generatedAt : null;
for (const [symbol, stock] of Object.entries(raw.stocks)) {
  if (!stock || typeof stock !== 'object') continue;
  writeFileSync(
    join(outDir, `${symbol}.json`),
    JSON.stringify({ generatedAt, stock, sparkline: raw.sparklines?.[symbol] ?? null }),
  );
  n += 1;
}
console.log(`split-analysis: wrote ${n} symbol files to ${outDir}`);
