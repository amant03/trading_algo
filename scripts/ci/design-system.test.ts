// Keeps root DESIGN.md honest: the values an agent reads from DESIGN.md must
// match the runtime custom properties in ui.css, and every agent pointer must
// send UI work to DESIGN.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const designPath = join(root, 'DESIGN.md');
const design = readFileSync(designPath, 'utf8');
const uiCss = readFileSync(join(root, 'frontend', 'src', 'ui.css'), 'utf8');
const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8');
const standards = readFileSync(join(root, 'docs', 'agents', 'ui-standards.md'), 'utf8');

assert(design.startsWith('---\n'), 'DESIGN.md starts with YAML front matter');
const frontEnd = design.indexOf('\n---', 4);
assert(frontEnd > 0, 'DESIGN.md front matter is closed');
const yaml = design.slice(4, frontEnd);

function blockValues(section: string): Map<string, string> {
  const lines = yaml.split(/\r?\n/);
  const out = new Map<string, string>();
  let active = false;
  for (const line of lines) {
    if (new RegExp(`^${section}:\\s*$`).test(line)) {
      active = true;
      continue;
    }
    if (active && /^[a-zA-Z]/.test(line)) break;
    if (!active) continue;
    const m = /^ {2}([a-zA-Z0-9-]+):\s*(.+?)\s*$/.exec(line);
    if (m) out.set(m[1], m[2].trim().replace(/^["']|["']$/g, ''));
  }
  return out;
}

const colorVars: Record<string, string> = {
  primary: '--accent',
  'accent-hover': '--accent-hover',
  ink: '--text',
  muted: '--muted',
  dim: '--dim',
  surface: '--panel',
  'surface-subtle': '--panel2',
  background: '--bg',
  border: '--line',
  'border-strong': '--line2',
  'on-primary': '--ink',
  up: '--up',
  down: '--down',
  warning: '--amber',
};

const colors = blockValues('colors');
for (const [token, cssVar] of Object.entries(colorVars)) {
  const expected = colors.get(token);
  assert(expected, `DESIGN.md defines color ${token}`);
  const re = new RegExp(`${cssVar.replace('-', '\\-')}:\\s*([^;]+);`, 'g');
  const matches = [...uiCss.matchAll(re)];
  assert(matches.length > 0, `ui.css defines ${cssVar}`);
  assert.equal(matches[matches.length - 1]![1].trim().toLowerCase(), expected!.toLowerCase(), `${cssVar} matches DESIGN.md ${token}`);
}

const rounded = blockValues('rounded');
assert.equal(rounded.get('sm'), '12px');
assert.equal(rounded.get('md'), '20px');
assert(!yaml.includes('999px'), 'no capsule radius tokens in DESIGN.md front matter');
assert(design.includes("## Do's and Don'ts"), 'DESIGN.md states explicit Do and Do not rules');
assert(agents.includes('DESIGN.md'), 'AGENTS.md directs UI agents to DESIGN.md');
assert(standards.includes('DESIGN.md'), 'ui-standards.md links DESIGN.md');
console.log('design-system tokens ok');
