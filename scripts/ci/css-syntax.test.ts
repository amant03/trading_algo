// Regression: an unclosed @media block in ui.css nested every following rule
// (including fonts, :root tokens and base theme rules) so the deployed site
// rendered with no styling at all. Catch unbalanced CSS before it ships.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const root = fileURLToPath(new URL('../../frontend/src', import.meta.url));

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.css')) out.push(full);
  }
  return out;
}

function checkBraces(css: string): { balance: number; firstNegativeLine: number | null } {
  let balance = 0;
  let line = 1;
  let firstNegativeLine: number | null = null;
  let quote: string | null = null;
  let inComment = false;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '\n') line++;
    if (inComment) {
      if (ch === '*' && css[i + 1] === '/') {
        inComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      inComment = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '{') balance++;
    else if (ch === '}') {
      balance--;
      if (balance < 0 && firstNegativeLine === null) firstNegativeLine = line;
    }
  }
  return { balance, firstNegativeLine };
}

const files = walk(root);
assert(files.length > 0, 'Expected CSS files under frontend/src');
for (const file of files) {
  const { balance, firstNegativeLine } = checkBraces(readFileSync(file, 'utf8'));
  assert(
    balance === 0 && firstNegativeLine === null,
    `${relative(root, file)} has unbalanced braces (balance ${balance}, first negative line ${firstNegativeLine ?? 'n/a'})`,
  );
}
