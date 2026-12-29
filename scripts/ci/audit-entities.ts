/**
 * Audit published JSON artifacts for HTML entities leaking into display text.
 *
 * Root cause fixed in the producer: Screener's company page labels Sector /
 * Industry / Broad Sector were read with a raw regex (`title="Sector">...`)
 * and never HTML-decoded, so labels like "Pharmaceuticals &amp; Biotechnology"
 * were written to analysis.json and rendered literally. `funda.ts` now decodes
 * them, `heal-analysis.ts` decodes carried entries, `split-analysis.mjs`
 * decodes at build time, and the UI decodes defensively.
 *
 * This audit is the automation guard: it scans every published root JSON
 * artifact for entity-encoded strings so the regression cannot ship again.
 *
 * Run: npx tsx scripts/ci/audit-entities.ts --root frontend/public
 */
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENTITY_RE = /&(?:amp|quot|lt|gt|apos|nbsp|#\d+|#x[0-9a-f]+);/i;

export interface EntityHit {
  file: string;
  path: string;
  sample: string;
}

export interface EntityAudit {
  root: string;
  files: number;
  hits: EntityHit[];
}

function walkStrings(value: unknown, path: string, out: { path: string; value: string }[]): void {
  if (typeof value === 'string') {
    if (ENTITY_RE.test(value)) out.push({ path, value });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkStrings(item, `${path}[${index}]`, out));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      walkStrings(item, path ? `${path}.${key}` : key, out);
    }
  }
}

export function auditEntities(root: string): EntityAudit {
  const hits: EntityHit[] = [];
  let files = 0;
  let names: string[] = [];
  try {
    names = readdirSync(root).filter((name) => name.endsWith('.json')).sort();
  } catch {
    return { root, files: 0, hits };
  }
  for (const name of names) {
    const full = join(root, name);
    try {
      if (!statSync(full).isFile()) continue;
      const data = JSON.parse(readFileSync(full, 'utf8').replace(/^\uFEFF/, ''));
      files += 1;
      const strings: { path: string; value: string }[] = [];
      walkStrings(data, '', strings);
      for (const row of strings.slice(0, 50)) {
        hits.push({ file: name, path: row.path, sample: row.value.slice(0, 160) });
      }
      if (strings.length > 50) {
        hits.push({ file: name, path: '...', sample: `${strings.length - 50} more matches` });
      }
    } catch {
      // malformed or unreadable artifact: validator reports that separately
    }
  }
  return { root, files, hits };
}

function main(): void {
  const args = process.argv.slice(2);
  const rootArg = args.indexOf('--root');
  const root = rootArg >= 0 ? args[rootArg + 1] : join(process.cwd(), 'frontend', 'public');
  const reportArg = args.indexOf('--report');
  const report = reportArg >= 0 ? args[reportArg + 1] : '';
  const failOnHit = args.includes('--fail-on-hit');
  const result = auditEntities(root);
  console.log(`audit-entities: ${result.files} artifacts scanned, ${result.hits.length} entity hit(s) under ${root}`);
  for (const hit of result.hits.slice(0, 30)) {
    console.log(`  ${hit.file} ${hit.path}: ${hit.sample}`);
  }
  if (result.hits.length > 30) console.log(`  ... ${result.hits.length - 30} more`);
  if (report) {
    mkdirSync(join(report, '..'), { recursive: true });
    writeFileSync(report, `${JSON.stringify(result, null, 2)}\n`);
  }
  if (failOnHit && result.hits.length) process.exitCode = 1;
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main();
