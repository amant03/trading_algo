import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUTOMATIONS } from './automation-catalog.ts';
import {
  artifactTimestamp,
  evaluateAutomationHealth,
  renderHtml,
  renderMarkdown,
  workflowStateFromRun,
  type AutomationHealthReport,
} from './automation-report.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const workflowFiles = readdirSync(join(root, '.github', 'workflows')).filter((f) => f.endsWith('.yml'));

// Every workflow in the repo must be represented in the inventory.
const covered = new Set(AUTOMATIONS.map((a) => a.workflow));
const missing = workflowFiles.filter((file) => !covered.has(file));
assert.deepEqual(missing, [], `automation-catalog.ts is missing workflow(s): ${missing.join(', ')}`);

assert.equal(new Set(AUTOMATIONS.map((a) => a.id)).size, AUTOMATIONS.length, 'automation ids are unique');
for (const entry of AUTOMATIONS) {
  assert.ok(entry.name.trim(), `${entry.id} has a name`);
  assert.ok(entry.frequency.trim(), `${entry.id} has a frequency`);
  assert.ok(entry.ui.trim(), `${entry.id} has a UI location`);
  assert.ok(entry.source.trim(), `${entry.id} has a source`);
  assert.ok(covered.has(entry.workflow));
}

// Timestamp detection: generatedAt, ts, nested today.updatedAt, date-only lastDate
assert.equal(artifactTimestamp({ generatedAt: '2026-12-28T01:00:00.000Z' }), '2026-12-28T01:00:00.000Z');
assert.equal(artifactTimestamp({ ts: '2026-12-28T01:00:00.000Z' }), '2026-12-28T01:00:00.000Z');
assert.equal(
  artifactTimestamp({ today: { updatedAt: '2026-12-28T01:00:00.000Z' } }, 'today.updatedAt'),
  '2026-12-28T01:00:00.000Z',
);
assert.equal(artifactTimestamp({ lastDate: '2026-12-28' }), '2026-12-28T00:00:00.000Z');
assert.equal(artifactTimestamp({ nothing: true }), null);

assert.equal(workflowStateFromRun({ status: 'completed', conclusion: 'success' }).state, 'ok');
assert.equal(workflowStateFromRun({ status: 'completed', conclusion: 'failure' }).state, 'fail');
assert.equal(workflowStateFromRun({ status: 'completed', conclusion: 'cancelled' }).state, 'warn');
assert.equal(workflowStateFromRun({ status: 'in_progress', conclusion: null }).state, 'ok');
assert.equal(workflowStateFromRun(null).state, 'unknown');

const now = Date.parse('2026-12-28T12:00:00.000Z');
const definitions = [
  {
    id: 'a',
    name: 'Healthy job',
    category: 'Scraping & data refresh' as const,
    workflow: 'automation.yml',
    frequency: 'daily',
    ui: 'Somewhere',
    source: 'Yahoo',
    artifact: 'a.json',
    maxAgeHours: 24,
  },
  {
    id: 'b',
    name: 'Stale job',
    category: 'Scraping & data refresh' as const,
    workflow: 'automation.yml',
    frequency: 'daily',
    ui: 'Stock page',
    source: 'NSE',
    artifact: 'b.json',
    maxAgeHours: 24,
  },
  {
    id: 'c',
    name: 'Failed job',
    category: 'Bot & paper trading' as const,
    workflow: 'paper-live.yml',
    frequency: '15m',
    ui: 'Paper Lab',
    source: 'Quotes',
  },
  {
    id: 'd',
    name: 'Manual job',
    category: 'Manual utilities' as const,
    workflow: 'import-symbol.yml',
    frequency: 'manual',
    ui: 'No UI',
    source: 'Yahoo',
    manualOnly: true,
  },
];

const report: AutomationHealthReport = evaluateAutomationHealth({
  now,
  mode: 'daily',
  repo: 'amant03/trading_algo',
  definitions,
  workflowRuns: new Map([
    ['automation.yml', { status: 'completed', conclusion: 'success', createdAt: '2026-12-28T01:00:00.000Z' }],
    ['paper-live.yml', { status: 'completed', conclusion: 'failure', createdAt: '2026-12-28T10:00:00.000Z' }],
    ['import-symbol.yml', { status: 'completed', conclusion: 'success', createdAt: '2026-12-01T00:00:00.000Z' }],
  ]),
  artifacts: new Map([
    ['a.json', { generatedAt: '2026-12-28T10:00:00.000Z' }],
    // 500 hours old → stale; workflow success proves silent-stale detection.
    ['b.json', { generatedAt: '2026-12-07T00:00:00.000Z' }],
  ]),
});
assert.equal(report.summary.ok, 1);
assert.equal(report.summary.fail, 2);
assert.equal(report.summary.manual, 1);
const stale = report.rows.find((r) => r.definition.id === 'b');
assert.equal(stale?.state, 'fail');
assert.match(stale?.reasons.join(' ') ?? '', /stale: 516h old \(limit 24h\)/);
assert.equal(report.rows.find((r) => r.definition.id === 'c')?.state, 'fail');
assert.equal(report.rows.find((r) => r.definition.id === 'd')?.state, 'manual');

const md = renderMarkdown(report);
assert.match(md, /## Scraping & data refresh \(2\)/);
assert.match(md, /## Bot & paper trading \(1\)/);
assert.match(md, /## Manual utilities \(1\)/);
assert.match(md, /Failing right now/);
assert.match(md, /b\.json is stale/);
const html = renderHtml(report);
assert.match(html, /Automation inventory &amp; health report/);
assert.match(html, /Stale job/);

console.log('automation-report: ok');
