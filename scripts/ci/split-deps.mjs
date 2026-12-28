// Split the monolithic dependencies.json into per-symbol files served at
// /data/sc/{SYMBOL}.json, so the supply-chain UI fetches one small file instead
// of the entire multi-megabyte store.
//
// Usage: node split-deps.mjs <dependencies.json> <out-dir>

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

function fileKey(symbol) {
  return symbol.replace(/[^A-Za-z0-9]/g, '_');
}

const src = process.argv[2] ?? join(process.cwd(), 'frontend', 'public', 'dependencies.json');
const outDir = process.argv[3] ?? join(process.cwd(), 'frontend', 'public', 'sc');
const store = JSON.parse(readFileSync(src, 'utf8'));
mkdirSync(outDir, { recursive: true });
let count = 0;
for (const [symbol, entry] of Object.entries(store.data ?? {})) {
  writeFileSync(
    join(outDir, `${fileKey(symbol)}.json`),
    JSON.stringify({ ...store, data: { [symbol]: entry } }),
  );
  count += 1;
}
console.log(`split-deps: wrote ${count} per-symbol files to ${outDir}`);
