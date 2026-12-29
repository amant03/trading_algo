/**
 * Decode HTML entities in published JSON artifacts before they reach the UI.
 *
 * Producers decode at source now; this is the safety net for artifacts that
 * were scraped before a particular producer fix (old concalls, company facts,
 * carried analysis entries). Only files that actually contain an entity are
 * parsed and rewritten, so untouched artifacts stay byte-identical.
 *
 * Run: npx tsx scripts/ci/clean-entities.ts --root frontend/public
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeEntities } from '../../frontend/src/format.ts';

const ENTITY_RE = /&(?:amp|quot|lt|gt|apos|nbsp|#\d+|#x[0-9a-f]+|rsquo|lsquo|ldquo|rdquo|ndash|mdash);/i;

export function cleanEntitiesDeep<T>(value: T): T {
  if (typeof value === 'string') return decodeEntities(value) as T;
  if (Array.isArray(value)) return value.map((item) => cleanEntitiesDeep(item)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = cleanEntitiesDeep(item);
    return out as T;
  }
  return value;
}

function main(): void {
  const args = process.argv.slice(2);
  const rootArg = args.indexOf('--root');
  const root = rootArg >= 0 ? args[rootArg + 1] : join(process.cwd(), 'frontend', 'public');
  let checked = 0;
  let cleaned = 0;
  let hits = 0;
  const targets: { rel: string; full: string }[] = [];
  for (const [subdir, relPrefix] of [['', ''], ['cc', 'cc/'], ['paper', 'paper/']] as const) {
    const dir = subdir ? join(root, subdir) : root;
    try {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        targets.push({ rel: `${relPrefix}${entry.name}`, full: join(dir, entry.name) });
      }
    } catch {
      // Optional directory missing (e.g. no cc folder yet).
    }
  }
  targets.sort((a, b) => a.rel.localeCompare(b.rel));
  for (const { rel, full } of targets) {
    try {
      checked += 1;
      const raw = readFileSync(full, 'utf8');
      if (!ENTITY_RE.test(raw)) continue;
      const data = JSON.parse(raw.replace(/^\uFEFF/, ''));
      const cleanedData = cleanEntitiesDeep(data);
      writeFileSync(full, JSON.stringify(cleanedData));
      cleaned += 1;
      const matches = raw.match(new RegExp(ENTITY_RE.source, 'gi'));
      hits += matches?.length ?? 1;
      console.log(`clean-entities: decoded ${rel}`);
    } catch {
      // Malformed artifacts are reported by the validator; leave them alone.
    }
  }
  console.log(`clean-entities: ${checked} artifacts checked, ${cleaned} cleaned (${hits} entity occurrences)`);
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main();
