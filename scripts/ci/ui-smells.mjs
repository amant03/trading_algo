#!/usr/bin/env node
/**
 * Advisory UI-smell scan. Reports the tells described in
 * docs/agents/ui-standards.md. It never fails the build: legacy sheets still
 * contain uppercase labels and gradients that are being removed incrementally.
 *
 *   node scripts/ci/ui-smells.mjs           # report
 *   node scripts/ci/ui-smells.mjs --fail    # exit 1 when JSX symbols are found
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = new URL('../../frontend/src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const failOnSymbols = process.argv.includes('--fail');

const files = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (/\.(tsx?|css)$/.test(entry.name)) files.push(full);
  }
}
await walk(root);

const marketing = /\b(elevate|supercharge|unleash|seamless|cutting-edge|next-gen|empower|revolutioni[sz]e|game-chang\w*|effortless|blazing|delight\w*)\b/i;
const checks = [
  { id: 'emoji', label: 'Emoji or pictographs in source', match: (line) => /\p{Extended_Pictographic}/u.test(line) },
  { id: 'arrow', label: 'Arrow used as an icon/decoration', match: (line) => /(?:^|[\s>"'])[→↗⬈⬉](?:[\s<"']|$)/.test(line) },
  { id: 'gradient', label: 'CSS gradient', match: (line) => /(linear|radial|conic)-gradient/i.test(line) },
  { id: 'blur', label: 'Backdrop blur', match: (line) => /-?backdrop-filter:\s*(?!none\b)[a-z]/i.test(line) },
  { id: 'uppercase', label: 'Uppercase label rule', match: (line) => /text-transform:\s*uppercase/i.test(line) },
  { id: 'motion', label: 'Decorative motion (pulse / shimmer / marquee)', match: (line) => /animation:\s*[^;]*(pulse|shimmer|ticker|fade-up)/i.test(line) },
  { id: 'copy', label: 'Marketing verb in copy', match: (line) => marketing.test(line) },
];

const hits = new Map(checks.map((c) => [c.id, []]));
for (const file of files) {
  const text = await readFile(file, 'utf8');
  text.split(/\r?\n/).forEach((line, i) => {
    for (const check of checks) {
      if (check.match(line)) hits.get(check.id).push(`${relative(root, file)}:${i + 1}  ${line.trim().slice(0, 120)}`);
    }
  });
}

let total = 0;
for (const check of checks) {
  const rows = hits.get(check.id);
  total += rows.length;
  if (!rows.length) continue;
  console.log(`\n${check.label} — ${rows.length}`);
  for (const row of rows.slice(0, 12)) console.log(`  ${row}`);
  if (rows.length > 12) console.log(`  … ${rows.length - 12} more`);
}

console.log(`\n${total} hits across ${files.length} files. Advisory only; fix the ones on the screen you are touching.`);
if (failOnSymbols) {
  const blocking = hits.get('emoji').length + hits.get('arrow').length;
  if (blocking) process.exit(1);
}
