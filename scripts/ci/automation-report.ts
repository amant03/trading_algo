/**
 * Automation inventory + health report (daily email + hourly monitor).
 *
 * Reads scripts/ci/automation-catalog.ts (every workflow + major step), pulls
 * the latest GitHub Actions run per workflow, checks the freshness of each
 * published artifact on automation-data, and renders a Markdown + HTML report.
 *
 * Modes:
 *   --mode daily    full inventory report, always emailed to REPORT_TO
 *   --mode monitor  only alerts (email + GitHub issue) when something is failing
 *                   or stale; throttled via one stable GitHub issue (6h reminder)
 *
 * Usage:
 *   node node_modules/tsx/dist/cli.mjs scripts/ci/automation-report.ts \
 *     --root published/frontend/public --mode daily --write-doc docs/devops/AUTOMATIONS.md
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUTOMATIONS, type AutomationCategory, type AutomationDefinition } from './automation-catalog.ts';

const DEFAULT_REPO = process.env.GITHUB_REPOSITORY || 'amant03/trading_algo';
const BRANCH = 'automation-data';
const REMOTE_BASE = `https://raw.githubusercontent.com/${DEFAULT_REPO}/${BRANCH}/frontend/public`;
const UA = 'TradeAlgo-AutomationReport/1.0';

export const CATEGORY_ORDER: AutomationCategory[] = [
  'Scraping & data refresh',
  'Bot & paper trading',
  'Testing, validation & audits',
  'Deployment & infrastructure',
  'Monitoring & alerts',
  'Manual utilities',
];

export type AutomationState = 'ok' | 'warn' | 'fail' | 'manual';

export interface WorkflowRunInfo {
  status?: string | null;
  conclusion?: string | null;
  event?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  url?: string | null;
  displayTitle?: string | null;
}

export interface ArtifactCheck {
  path: string;
  present: boolean;
  timestamp: string | null;
  ageHours: number | null;
  maxAgeHours: number | null;
  stale: boolean;
}

export interface AutomationHealthRow {
  definition: AutomationDefinition;
  state: AutomationState;
  stateLabel: string;
  workflowRun: WorkflowRunInfo | null;
  artifact: ArtifactCheck | null;
  reasons: string[];
}

export interface AutomationHealthReport {
  generatedAt: string;
  mode: 'daily' | 'monitor';
  repo: string;
  summary: {
    total: number;
    ok: number;
    warn: number;
    fail: number;
    manual: number;
  };
  rows: AutomationHealthRow[];
  failures: AutomationHealthRow[];
}

interface RawRun {
  status?: string;
  conclusion?: string | null;
  event?: string;
  created_at?: string;
  updated_at?: string;
  html_url?: string;
  display_title?: string;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toTime(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value < 1e12 ? value * 1000 : value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split('.')) {
    if (!isRecord(cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** Find the best timestamp in an artifact (explicit path or common fields). */
export function artifactTimestamp(data: unknown, preferredPath?: string): string | null {
  if (!isRecord(data)) return null;
  const candidates = preferredPath
    ? [preferredPath]
    : ['generatedAt', 'updatedAt', 'ts', 'asOfUpdatedAt', 'today.updatedAt', 'lastDate', 'asOf'];
  for (const path of candidates) {
    const value = getPath(data, path);
    const t = toTime(value);
    if (t != null) return new Date(t).toISOString();
  }
  return null;
}

export function workflowStateFromRun(run: WorkflowRunInfo | null): { state: 'ok' | 'warn' | 'fail' | 'unknown'; reason: string | null } {
  if (!run) return { state: 'unknown', reason: 'no workflow run found' };
  if (run.status && run.status !== 'completed') {
    return { state: 'ok', reason: `workflow ${run.status}` };
  }
  const conclusion = String(run.conclusion ?? '').toLowerCase();
  if (conclusion === 'success') return { state: 'ok', reason: null };
  if (conclusion === 'cancelled') return { state: 'warn', reason: 'latest workflow run was cancelled' };
  if (conclusion === 'skipped' || conclusion === 'neutral') return { state: 'warn', reason: `latest workflow run ${conclusion}` };
  if (!conclusion) return { state: 'warn', reason: 'latest workflow run has no conclusion yet' };
  return { state: 'fail', reason: `latest workflow run ${conclusion}` };
}

export function evaluateAutomationHealth(input: {
  now: number;
  mode: 'daily' | 'monitor';
  repo: string;
  definitions: AutomationDefinition[];
  workflowRuns: Map<string, WorkflowRunInfo | null>;
  artifacts: Map<string, unknown>;
}): AutomationHealthReport {
  const rows: AutomationHealthRow[] = [];
  for (const definition of input.definitions) {
    const reasons: string[] = [];
    let failed = false;
    let warned = false;
    const fail = (reason: string) => {
      reasons.push(reason);
      failed = true;
    };
    const warn = (reason: string) => {
      reasons.push(reason);
      warned = true;
    };

    const run = input.workflowRuns.get(definition.workflow) ?? null;
    const wf = workflowStateFromRun(run);
    if (wf.state === 'fail' && wf.reason) fail(wf.reason);
    else if (wf.state === 'warn' && wf.reason) warn(wf.reason);
    else if (wf.state === 'unknown' && wf.reason) warn(wf.reason);

    let artifact: ArtifactCheck | null = null;
    if (definition.artifact) {
      const data = input.artifacts.get(definition.artifact);
      const maxAge = definition.maxAgeHours ?? null;
      if (data == null) {
        artifact = { path: definition.artifact, present: false, timestamp: null, ageHours: null, maxAgeHours: maxAge, stale: true };
        fail(`${definition.artifact} is missing`);
      } else {
        const timestamp = artifactTimestamp(data, definition.timestampPath);
        const t = toTime(timestamp);
        const ageHours = t == null ? null : Math.round(((input.now - t) / 3_600_000) * 10) / 10;
        const stale = maxAge != null && ageHours != null && ageHours > maxAge;
        artifact = { path: definition.artifact, present: true, timestamp, ageHours, maxAgeHours: maxAge, stale };
        if (timestamp == null) {
          warn(`${definition.artifact} has no readable timestamp`);
        } else if (ageHours != null && ageHours < -2) {
          warn(`${definition.artifact} timestamp is in the future (${timestamp})`);
        } else if (stale) {
          fail(`${definition.artifact} is stale: ${ageHours}h old (limit ${maxAge}h)`);
        }
      }
    }

    let state: AutomationState = failed ? 'fail' : warned ? 'warn' : 'ok';
    if (definition.manualOnly && state === 'ok' && !definition.artifact) {
      state = 'manual';
      if (!reasons.length) reasons.push('manual dispatch only');
    }

    const stateLabel =
      state === 'fail'
        ? '❌ Failing'
        : state === 'warn'
          ? '⚠️ Warning'
          : state === 'manual'
            ? '⏸ Manual'
            : '✅ Running';

    rows.push({ definition, state, stateLabel, workflowRun: run, artifact, reasons });
  }

  const count = (s: AutomationState) => rows.filter((r) => r.state === s).length;
  return {
    generatedAt: new Date(input.now).toISOString(),
    mode: input.mode,
    repo: input.repo,
    summary: {
      total: rows.length,
      ok: count('ok'),
      warn: count('warn'),
      fail: count('fail'),
      manual: count('manual'),
    },
    rows,
    failures: rows.filter((r) => r.state === 'fail'),
  };
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function runSummary(row: AutomationHealthRow): string {
  const parts: string[] = [];
  const run = row.workflowRun;
  if (run?.conclusion || run?.status) {
    parts.push(`${run.conclusion ?? run.status}${run.createdAt ? ` @ ${run.createdAt.slice(0, 16).replace('T', ' ')}Z` : ''}`);
  } else {
    parts.push('no run');
  }
  if (row.artifact) {
    parts.push(
      row.artifact.present
        ? `${row.artifact.path} ${row.artifact.ageHours != null ? `${row.artifact.ageHours}h old` : 'no timestamp'}`
        : `${row.artifact.path} missing`,
    );
  }
  return parts.join(' · ');
}

export function renderMarkdown(report: AutomationHealthReport): string {
  const lines: string[] = [];
  const s = report.summary;
  lines.push('# Automation inventory & health report');
  lines.push('');
  lines.push(`Generated: **${report.generatedAt}** · Mode: **${report.mode}** · Repo: \`${report.repo}\` (data branch \`${BRANCH}\`)`);
  lines.push('');
  lines.push(`**Summary:** ${s.total} automations — ✅ ${s.ok} running · ⚠️ ${s.warn} warning · ❌ ${s.fail} failing · ⏸ ${s.manual} manual`);
  lines.push('');
  if (report.failures.length) {
    lines.push('## ❌ Failing right now');
    lines.push('');
    lines.push('| Automation | Workflow | Reason | UI location |');
    lines.push('|---|---|---|---|');
    for (const row of report.failures) {
      lines.push(
        `| ${esc(row.definition.name)} | \`${esc(row.definition.workflow)}\` | ${esc(row.reasons.join('; '))} | ${esc(row.definition.ui)} |`,
      );
    }
    lines.push('');
  }
  for (const category of CATEGORY_ORDER) {
    const rows = report.rows.filter((r) => r.definition.category === category);
    if (!rows.length) continue;
    lines.push(`## ${category} (${rows.length})`);
    lines.push('');
    lines.push('| Automation | UI location | Frequency | Source / part | Status | Last run / artifact freshness |');
    lines.push('|---|---|---|---|---|---|');
    for (const row of rows) {
      const d = row.definition;
      const runLink = row.workflowRun?.url ? `[run](${row.workflowRun.url})` : '';
      const detail = `${runSummary(row)}${runLink ? ` · ${runLink}` : ''}`;
      lines.push(
        `| **${esc(d.name)}** <br>\`${esc(d.workflow)}\` | ${esc(d.ui)} | ${esc(d.frequency)} | ${esc(d.source)} | ${esc(row.stateLabel)}${row.reasons.length ? `<br>${esc(row.reasons.join('; '))}` : ''} | ${esc(detail)} |`,
      );
    }
    lines.push('');
  }
  lines.push('---');
  lines.push('Generated by `scripts/ci/automation-report.ts` from `scripts/ci/automation-catalog.ts`.');
  lines.push('Status combines the latest GitHub Actions run conclusion with published artifact freshness on `automation-data`.');
  lines.push('');
  return lines.join('\n');
}

export function renderHtml(report: AutomationHealthReport): string {
  const s = report.summary;
  const badge = (row: AutomationHealthRow) =>
    row.state === 'fail'
      ? '#b3261e'
      : row.state === 'warn'
        ? '#b06000'
        : row.state === 'manual'
          ? '#5f6368'
          : '#137333';
  const failureBlocks = report.failures.length
    ? `<div class="fail-box"><h2>❌ Failing right now (${report.failures.length})</h2><ul>${report.failures
        .map(
          (row) =>
            `<li><strong>${escapeHtml(row.definition.name)}</strong> <code>${escapeHtml(row.definition.workflow)}</code><br><span class="muted">${escapeHtml(row.reasons.join('; '))}</span> · ${escapeHtml(row.definition.ui)}</li>`,
        )
        .join('')}</ul></div>`
    : '<div class="ok-box"><h2>✅ All checked automations are running</h2></div>';

  const sections = CATEGORY_ORDER.map((category) => {
    const rows = report.rows.filter((r) => r.definition.category === category);
    if (!rows.length) return '';
    return `<h2>${escapeHtml(category)} (${rows.length})</h2>
<table>
<thead><tr><th>Automation</th><th>UI location</th><th>Frequency</th><th>Source / part</th><th>Status</th><th>Last run / artifact freshness</th></tr></thead>
<tbody>${rows
      .map((row) => {
        const d = row.definition;
        const runLink = row.workflowRun?.url
          ? ` <a href="${escapeHtml(row.workflowRun.url)}">run</a>`
          : '';
        return `<tr>
<td><strong>${escapeHtml(d.name)}</strong><br><code>${escapeHtml(d.workflow)}</code></td>
<td>${escapeHtml(d.ui)}</td>
<td>${escapeHtml(d.frequency)}</td>
<td>${escapeHtml(d.source)}</td>
<td style="color:${badge(row)};font-weight:600">${escapeHtml(row.stateLabel)}${row.reasons.length ? `<br><span class="muted">${escapeHtml(row.reasons.join('; '))}</span>` : ''}</td>
<td>${escapeHtml(runSummary(row))}${runLink}</td>
</tr>`;
      })
      .join('')}</tbody></table>`;
  }).join('\n');

  return `<!doctype html><html><head><meta charset="utf-8"><title>Automation inventory & health report</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#14181f;line-height:1.45;margin:24px;background:#fafafa}
h1{margin:0 0 6px} h2{margin:28px 0 8px;font-size:18px}
.muted{color:#5f6368;font-size:12px}
.cards{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 18px}
.card{background:#fff;border:1px solid #e2e5e9;border-radius:8px;padding:10px 14px;min-width:120px}
.card b{display:block;font-size:22px}
table{width:100%;border-collapse:collapse;background:#fff;font-size:12.5px;margin-bottom:16px}
th,td{border:1px solid #e2e5e9;padding:7px 8px;vertical-align:top;text-align:left}
th{background:#f1f3f5;font-size:12px}
code{background:#eef1f4;padding:1px 4px;border-radius:3px;font-size:11.5px}
.fail-box{background:#fdecea;border:1px solid #f5c2bd;border-radius:8px;padding:10px 16px;margin:14px 0}
.ok-box{background:#e8f5e9;border:1px solid #b7dfb9;border-radius:8px;padding:10px 16px;margin:14px 0}
</style></head><body>
<h1>Automation inventory &amp; health report</h1>
<p>Generated: <strong>${escapeHtml(report.generatedAt)}</strong> · Mode: <strong>${escapeHtml(report.mode)}</strong> · Repo: <code>${escapeHtml(report.repo)}</code> (data branch <code>${BRANCH}</code>)</p>
<div class="cards">
<div class="card"><span>Total</span><b>${s.total}</b></div>
<div class="card"><span>✅ Running</span><b style="color:#137333">${s.ok}</b></div>
<div class="card"><span>⚠️ Warning</span><b style="color:#b06000">${s.warn}</b></div>
<div class="card"><span>❌ Failing</span><b style="color:#b3261e">${s.fail}</b></div>
<div class="card"><span>⏸ Manual</span><b style="color:#5f6368">${s.manual}</b></div>
</div>
${failureBlocks}
${sections}
<p class="muted">Generated by <code>scripts/ci/automation-report.ts</code> from <code>scripts/ci/automation-catalog.ts</code>.</p>
</body></html>`;
}

function readArg(argv: string[], name: string): string | undefined {
  const eq = argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

async function fetchLatestRuns(repo: string, workflowFiles: string[]): Promise<Map<string, WorkflowRunInfo | null>> {
  const out = new Map<string, WorkflowRunInfo | null>();
  const token = process.env.GITHUB_TOKEN?.trim();
  const headers: Record<string, string> = {
    'User-Agent': UA,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= workflowFiles.length) return;
      const file = workflowFiles[idx];
      try {
        const res = await fetch(
          `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(file)}/runs?per_page=5`,
          { headers, signal: AbortSignal.timeout(20_000) },
        );
        if (!res.ok) {
          out.set(file, null);
          continue;
        }
        const body = (await res.json()) as { workflow_runs?: RawRun[] };
        const run = Array.isArray(body.workflow_runs) ? body.workflow_runs[0] : undefined;
        out.set(
          file,
          run
            ? {
                status: run.status ?? null,
                conclusion: run.conclusion ?? null,
                event: run.event ?? null,
                createdAt: run.created_at ?? null,
                updatedAt: run.updated_at ?? null,
                url: run.html_url ?? null,
                displayTitle: run.display_title ?? null,
              }
            : null,
        );
      } catch {
        out.set(file, null);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, workflowFiles.length) }, worker));
  return out;
}

async function loadArtifacts(
  files: string[],
  root: string | undefined,
): Promise<Map<string, unknown>> {
  const out = new Map<string, unknown>();
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= files.length) return;
      const rel = files[idx];
      let data: unknown = null;
      if (root) {
        const path = join(root, rel);
        if (existsSync(path)) {
          try {
            data = JSON.parse(readFileSync(path, 'utf8')) as unknown;
          } catch {
            data = null;
          }
        }
      } else {
        try {
          const res = await fetch(`${REMOTE_BASE}/${rel}`, {
            headers: { 'User-Agent': UA, Accept: 'application/json' },
            signal: AbortSignal.timeout(60_000),
          });
          if (res.ok) data = (await res.json()) as unknown;
        } catch {
          data = null;
        }
      }
      if (data != null) out.set(rel, data);
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, files.length) }, worker));
  return out;
}

async function sendReportEmail(
  report: AutomationHealthReport,
  markdown: string,
  html: string,
  mode: 'daily' | 'monitor',
): Promise<boolean> {
  if (process.env.AUTOMATION_REPORT_EMAIL === '0') {
    console.log('automation-report: email disabled (AUTOMATION_REPORT_EMAIL=0)');
    return false;
  }
  const format = (v: string | undefined) => (v ?? '').trim();
  const user = format(process.env.SMTP_USER);
  const pass = format(process.env.SMTP_PASS).replace(/\s+/g, '');
  const to = format(process.env.REPORT_TO);
  const host = format(process.env.SMTP_HOST) || 'smtp.gmail.com';
  const port = Number(format(process.env.SMTP_PORT) || '587');
  const from = format(process.env.SMTP_FROM) || user;
  if (!user || !pass || !to) {
    console.error('automation-report: email NOT configured — set SMTP_USER, SMTP_PASS and REPORT_TO secrets');
    return false;
  }
  const nodemailer = (await import('nodemailer')).default;
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  const failed = report.summary.fail;
  const date = report.generatedAt.slice(0, 10);
  const subject =
    mode === 'daily'
      ? `[TradeAlgo] Daily automation report — ${report.summary.ok}/${report.summary.total} running, ${failed} failing (${date})`
      : `[TradeAlgo ALERT] Automations failing: ${failed} — ${report.failures
          .slice(0, 3)
          .map((r) => r.definition.id)
          .join(', ')}${failed > 3 ? '…' : ''} (${date})`;
  await transport.sendMail({
    from,
    to,
    subject,
    text: markdown,
    html,
    attachments: [
      { filename: 'automation-report.md', content: markdown, contentType: 'text/markdown' },
      { filename: 'automation-report.json', content: JSON.stringify(report, null, 2), contentType: 'application/json' },
    ],
  });
  console.log(`automation-report: ${mode} email sent to ${to} via ${host}:${port}`);
  return true;
}

/**
 * Daily inventory delivery through GitHub itself: one stable issue that gets
 * a fresh report comment each morning, so the owner's GitHub notification
 * email receives it even when SMTP secrets are not configured.
 */
async function syncDailyIssue(report: AutomationHealthReport, markdown: string): Promise<void> {
  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = (process.env.GITHUB_REPOSITORY || DEFAULT_REPO).trim();
  if (!token || !repo || process.env.AUTOMATION_REPORT_ISSUE === '0') return;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': UA,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
  const title = '[automation-report] Daily automation inventory & health';
  const listRes = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=100`, { headers });
  if (!listRes.ok) return;
  const issues = (await listRes.json()) as Array<{ number: number; title: string; pull_request?: unknown }>;
  const existing = issues.find((issue) => issue.title === title && !issue.pull_request);
  const body = `${markdown}\n\n_${report.summary.ok}/${report.summary.total} running · ${report.summary.fail} failing · generated ${report.generatedAt}_`;
  if (!existing) {
    const createRes = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title, body }),
    });
    if (createRes.ok) console.log('automation-report: created daily GitHub issue');
    return;
  }
  const commentRes = await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}/comments`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ body }),
  });
  if (commentRes.ok) console.log(`automation-report: posted daily report to GitHub issue #${existing.number}`);
}

/**
 * Keep one stable GitHub issue in sync with automation failures (also reaches
 * the owner's inbox via GitHub notifications). Returns whether a NEW/reminder
 * alert should be emailed in monitor mode.
 */
async function syncGithubIssue(
  report: AutomationHealthReport,
  markdown: string,
): Promise<{ openBefore: boolean; reminded: boolean }> {
  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = (process.env.GITHUB_REPOSITORY || DEFAULT_REPO).trim();
  if (!token || !repo || process.env.AUTOMATION_REPORT_ISSUE === '0') return { openBefore: false, reminded: false };
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': UA,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
  const title = '[automation-health] Failing automations';
  const listRes = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=100`, { headers });
  if (!listRes.ok) return { openBefore: false, reminded: false };
  const issues = (await listRes.json()) as Array<{ number: number; title: string; updated_at?: string; pull_request?: unknown }>;
  const existing = issues.find((issue) => issue.title === title && !issue.pull_request);
  const runUrl =
    process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : '';
  const body = `${markdown}${runUrl ? `\nWorkflow run: ${runUrl}\n` : ''}`;
  if (report.failures.length) {
    if (!existing) {
      const createRes = await fetch(`https://api.github.com/repos/${repo}/issues`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title, body }),
      });
      if (createRes.ok) console.log('automation-report: opened GitHub issue alert');
      return { openBefore: false, reminded: false };
    }
    const updatedAt = Date.parse(existing.updated_at ?? '');
    const staleFor = Number.isFinite(updatedAt) ? Date.now() - updatedAt : Infinity;
    const reminded = staleFor > 6 * 3_600_000;
    if (reminded) {
      const commentRes = await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ body }),
      });
      if (commentRes.ok) console.log(`automation-report: reminded on GitHub issue #${existing.number}`);
    }
    return { openBefore: true, reminded };
  }
  if (existing) {
    await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}/comments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ body: `All automations recovered (${report.summary.ok}/${report.summary.total} running).\n\n${body}` }),
    });
    await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ state: 'closed' }),
    });
    console.log(`automation-report: closed recovered GitHub issue #${existing.number}`);
  }
  return { openBefore: Boolean(existing), reminded: false };
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const modeArg = readArg(argv, '--mode');
  const mode: 'daily' | 'monitor' = modeArg === 'monitor' ? 'monitor' : 'daily';
  const rootArg = readArg(argv, '--root');
  const root = rootArg ? resolve(rootArg) : undefined;
  const outDir = resolve(readArg(argv, '--out-dir') ?? 'reports');
  const docPath = readArg(argv, '--write-doc');
  const noWorkflow = argv.includes('--no-workflow');
  const noEmail = argv.includes('--no-email') || process.env.AUTOMATION_REPORT_EMAIL === '0';
  const noIssue = argv.includes('--no-issue') || process.env.AUTOMATION_REPORT_ISSUE === '0';
  const repo = process.env.GITHUB_REPOSITORY || DEFAULT_REPO;

  const workflowFiles = [...new Set(AUTOMATIONS.map((a) => a.workflow))].sort();
  const artifactFiles = [...new Set(AUTOMATIONS.map((a) => a.artifact).filter((a): a is string => Boolean(a)))].sort();
  const [workflowRuns, artifacts] = await Promise.all([
    noWorkflow ? Promise.resolve(new Map<string, WorkflowRunInfo | null>()) : fetchLatestRuns(repo, workflowFiles),
    loadArtifacts(artifactFiles, root),
  ]);

  const report = evaluateAutomationHealth({
    now: Date.now(),
    mode,
    repo,
    definitions: AUTOMATIONS,
    workflowRuns,
    artifacts,
  });
  const markdown = renderMarkdown(report);
  const html = renderHtml(report);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'automation-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(outDir, 'automation-report.md'), markdown);
  if (docPath) {
    const resolved = resolve(docPath);
    mkdirSync(dirname(resolved), { recursive: true });
    writeFileSync(resolved, markdown);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
    } catch {
      // best-effort summary
    }
  }
  console.log(
    `automation-report: ${report.summary.total} automations — ok=${report.summary.ok} warn=${report.summary.warn} fail=${report.summary.fail} manual=${report.summary.manual} mode=${mode}`,
  );
  for (const row of report.failures.slice(0, 30)) {
    console.log(`  FAIL ${row.definition.id} (${row.definition.workflow}): ${row.reasons.join('; ')}`);
  }

  let issueState = { openBefore: false, reminded: false };
  if (!noIssue && !noWorkflow) {
    try {
      if (mode === 'daily') await syncDailyIssue(report, markdown);
      else issueState = await syncGithubIssue(report, markdown);
    } catch (err) {
      console.error(`automation-report: GitHub issue sync failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const shouldEmail =
    !noEmail &&
    (mode === 'daily' || (report.failures.length > 0 && (!issueState.openBefore || issueState.reminded)));
  if (shouldEmail) {
    try {
      await sendReportEmail(report, markdown, html, mode);
    } catch (err) {
      console.error(`automation-report: failed to send email: ${err instanceof Error ? err.message : String(err)}`);
    }
  } else if (mode === 'monitor' && report.failures.length > 0) {
    console.log('automation-report: failure alert already active (throttled by open GitHub issue)');
  }
  // Report workflow stays green after rendering/sending so it does not become
  // a self-referential failure in the next hourly run; failures are surfaced
  // by the email, the GitHub issue, the artifact and the step summary.
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error('automation-report failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
