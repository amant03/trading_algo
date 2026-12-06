/**
 * Run the repository's existing test files with the Node test runner.
 *
 * The suites under frontend/src and scripts/ci were written as executable
 * scripts (top-level assertions) and are not Vitest suites yet. Node treats
 * each file as a test case, so a thrown assertion fails CI without a rewrite.
 *
 * New tests should be added as *.test.ts under one of the scanned roots; they
 * will be picked up automatically.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const roots = ['frontend/src', 'scripts/ci', 'services'];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (['node_modules', 'dist', 'build', 'coverage', '__snapshots__'].includes(entry)) continue;
      walk(full, out);
    } else if (entry.endsWith('.test.ts') || entry.endsWith('.spec.ts')) {
      out.push(full);
    }
  }
  return out;
}

const files = roots.flatMap((dir) => walk(join(root, dir))).sort();

if (files.length === 0) {
  console.error('No test files found.');
  process.exit(1);
}

console.log(`Running ${files.length} test file(s):`);
for (const file of files) console.log(`  ${relative(root, file)}`);

const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...files], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

process.exit(result.status ?? 1);
