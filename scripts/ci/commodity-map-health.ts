/**
 * Weekly commodity-map health check + email alert.
 *
 * Verifies the published all-stock commodity/cost-map artifact:
 *   - present, valid schema and fresh (weekly cadence)
 *   - full symbol coverage and non-collapsed linkage/cost coverage
 *   - representative stocks map to the right benchmark
 *   - financial names stay unlinked (false-positive guard)
 *   - cost-split breakup exists for major names
 *   - latest completed scheduled commodity-map workflow run succeeded
 *
 * On FAIL it emails REPORT_TO via the existing SMTP secrets and exits 1.
 * Healthy runs stay silent (no email) and exit 0.
 *
 * Local preview:
 *   node node_modules/tsx/dist/cli.mjs scripts/ci/commodity-map-health.ts --root frontend/public --no-email --no-workflow
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateDocument, type Issue } from './validate-artifacts.ts';

const DEFAULT_REPO = process.env.GITHUB_REPOSITORY || 'amant03/trading_algo';
const BRANCH = 'automation-data';
const REMOTE_BASE = `https://raw.githubusercontent.com/${DEFAULT_REPO}/${BRANCH}/frontend/public`;
const UA = 'TradeAlgo-CommodityHealth/1.0';

export interface HealthFinding {
  severity: 'fail' | 'warn';
  code: string;
  message: string;
}

export interface WorkflowInfo {
  latestCompleted?: {
    conclusion?: string | null;
    status?: string | null;
    created_at?: string | null;
    html_url?: string | null;
    name?: string | null;
  } | null;
}

export interface CommodityHealthThresholds {
  staleHours: number;
  warnHours: number;
  workflowMaxHours: number;
  minSymbols: number;
  minLinked: number;
  minCostSplit: number;
  minCommodities: number;
}

const DEFAULT_THRESHOLDS: CommodityHealthThresholds = {
  staleHours: 24 * 8,
  warnHours: 24 * 7,
  workflowMaxHours: 24 * 8,
  minSymbols: 4500,
  minLinked: 1200,
  minCostSplit: 2000,
  minCommodities: 8,
};

export const DEFAULT_REQUIRED_LINKS: Record<string, string> = {
  RELIANCE: 'brent',
  IOC: 'brent',
  MRF: 'brent',
  ASIANPAINT: 'brent',
  TITAN: 'gold',
  HINDALCO: 'aluminium',
  TATASTEEL: 'iron-ore',
  MGL: 'natural-gas',
  COROMANDEL: 'natural-gas',
};
export const DEFAULT_REQUIRED_COST_SPLIT = ['RELIANCE', 'TATASTEEL', 'MRF', 'ASIANPAINT', 'MGL'];
export const DEFAULT_FORBIDDEN_LINKS = ['BAJFINANCE', 'HDFCBANK', 'TCS'];

export interface CommodityHealthInput {
  now: number;
  artifact: unknown;
  workflow?: WorkflowInfo | null;
  thresholds?: Partial<CommodityHealthThresholds>;
  requiredLinks?: Record<string, string>;
  requiredCostSplit?: string[];
  forbiddenLinks?: string[];
}

export interface CommodityHealthReport {
  generatedAt: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  ok: boolean;
  findings: HealthFinding[];
  summary: {
    artifactGeneratedAt: string | null;
    artifactAgeHours: number | null;
    symbols: number | null;
    linked: number | null;
    withCostSplit: number | null;
    commodities: number | null;
    workflowConclusion: string | null;
    workflowCreatedAt: string | null;
    workflowUrl: string | null;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseTime(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function hoursAgo(t: number, now: number): number {
  return Math.round(((now - t) / 3_600_000) * 10) / 10;
}

export function evaluateCommodityMapHealth(input: CommodityHealthInput): CommodityHealthReport {
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(input.thresholds ?? {}) };
  const requiredLinks = input.requiredLinks ?? DEFAULT_REQUIRED_LINKS;
  const requiredCostSplit = input.requiredCostSplit ?? DEFAULT_REQUIRED_COST_SPLIT;
  const forbiddenLinks = input.forbiddenLinks ?? DEFAULT_FORBIDDEN_LINKS;
  const findings: HealthFinding[] = [];
  const fail = (code: string, message: string) => findings.push({ severity: 'fail', code, message });
  const warn = (code: string, message: string) => findings.push({ severity: 'warn', code, message });

  let artifactGeneratedAt: string | null = null;
  let artifactAgeHours: number | null = null;
  let symbols: number | null = null;
  let linked: number | null = null;
  let withCostSplit: number | null = null;
  let commodities: number | null = null;
  let workflowConclusion: string | null = null;
  let workflowCreatedAt: string | null = null;
  let workflowUrl: string | null = null;

  if (!isRecord(input.artifact)) {
    fail('artifact_missing', 'commodity-map.json is missing or not a JSON object');
  } else {
    const artifact = input.artifact;
    const schemaErrors: Issue[] = validateDocument('commodity-map.json', artifact).filter(
      (issue) => issue.severity === 'error',
    );
    if (schemaErrors.length) {
      fail(
        'artifact_invalid_schema',
        `commodity-map.json failed schema validation (${schemaErrors.length} errors): ${schemaErrors
          .slice(0, 3)
          .map((issue) => `${issue.check}: ${issue.message}`)
          .join('; ')}`,
      );
    }

    const timestamp = parseTime(artifact.generatedAt);
    if (timestamp === null) {
      fail('artifact_missing_timestamp', 'commodity-map.json generatedAt is missing or invalid');
    } else {
      artifactGeneratedAt = new Date(timestamp).toISOString();
      const age = (input.now - timestamp) / 3_600_000;
      artifactAgeHours = hoursAgo(timestamp, input.now);
      if (age < -2) {
        fail('artifact_future_timestamp', `commodity-map.json generatedAt is in the future (${artifactGeneratedAt})`);
      } else if (age > thresholds.staleHours) {
        fail(
          'artifact_stale',
          `commodity-map.json is stale: generated ${artifactAgeHours}h ago (limit ${thresholds.staleHours}h)`,
        );
      } else if (age > thresholds.warnHours) {
        warn(
          'artifact_aging',
          `commodity-map.json is ${artifactAgeHours}h old (warn above ${thresholds.warnHours}h, fail above ${thresholds.staleHours}h)`,
        );
      }
    }

    const mapSymbols = isRecord(artifact.symbols) ? artifact.symbols : {};
    symbols = Object.keys(mapSymbols).length;
    const counts = isRecord(artifact.counts) ? artifact.counts : {};
    linked = typeof counts.linked === 'number' ? counts.linked : null;
    withCostSplit = typeof counts.withCostSplit === 'number' ? counts.withCostSplit : null;
    commodities = isRecord(artifact.commodities) ? Object.keys(artifact.commodities).length : 0;

    if (symbols < thresholds.minSymbols) {
      fail('coverage_symbols_low', `commodity-map.json covers ${symbols} symbols, expected at least ${thresholds.minSymbols}`);
    }
    if (typeof counts.symbols === 'number' && counts.symbols !== symbols) {
      fail('coverage_count_mismatch', `counts.symbols=${counts.symbols} does not match symbols map size ${symbols}`);
    }
    if ((linked ?? 0) < thresholds.minLinked) {
      fail('coverage_linked_low', `commodity-map.json links ${linked ?? 0} symbols, expected at least ${thresholds.minLinked}`);
    }
    if ((withCostSplit ?? 0) < thresholds.minCostSplit) {
      fail(
        'coverage_cost_split_low',
        `commodity-map.json has cost split for ${withCostSplit ?? 0} symbols, expected at least ${thresholds.minCostSplit}`,
      );
    }
    if (commodities < thresholds.minCommodities) {
      fail('commodities_low', `commodity-map.json has ${commodities} commodity benchmarks, expected at least ${thresholds.minCommodities}`);
    }

    for (const [symbol, expectedCommodity] of Object.entries(requiredLinks)) {
      const entry = isRecord(mapSymbols[symbol]) ? mapSymbols[symbol] : null;
      const links = entry && Array.isArray(entry.links) ? entry.links : [];
      const ids = links
        .map((link) => (isRecord(link) && typeof link.id === 'string' ? link.id : null))
        .filter((id): id is string => Boolean(id));
      if (!ids.includes(expectedCommodity)) {
        fail(
          'required_link_missing',
          `${symbol} must link to ${expectedCommodity}; found [${ids.join(', ') || 'none'}]`,
        );
      }
    }
    for (const symbol of requiredCostSplit) {
      const entry = isRecord(mapSymbols[symbol]) ? mapSymbols[symbol] : null;
      if (!entry || !Array.isArray(entry.costSplit) || entry.costSplit.length === 0) {
        fail('required_cost_split_missing', `${symbol} has no cost-split rows in commodity-map.json`);
      }
    }
    for (const symbol of forbiddenLinks) {
      const entry = isRecord(mapSymbols[symbol]) ? mapSymbols[symbol] : null;
      if (entry && Array.isArray(entry.links) && entry.links.length > 0) {
        fail('forbidden_link_present', `${symbol} should not have a commodity link (false-positive guard)`);
      }
    }
  }

  if (input.workflow !== undefined && input.workflow !== null) {
    const latest = input.workflow.latestCompleted ?? null;
    if (!latest) {
      warn('workflow_unknown', 'No completed scheduled commodity-map workflow run was found');
    } else {
      workflowConclusion = typeof latest.conclusion === 'string' ? latest.conclusion : null;
      workflowCreatedAt = typeof latest.created_at === 'string' ? latest.created_at : null;
      workflowUrl = typeof latest.html_url === 'string' ? latest.html_url : null;
      if (workflowConclusion !== 'success') {
        fail(
          'workflow_not_success',
          `Latest scheduled commodity-map run concluded "${workflowConclusion ?? 'unknown'}"${workflowUrl ? ` (${workflowUrl})` : ''}`,
        );
      }
      const created = parseTime(workflowCreatedAt);
      if (created !== null && input.now - created > thresholds.workflowMaxHours * 3_600_000) {
        fail(
          'workflow_stale',
          `Latest scheduled commodity-map run is ${hoursAgo(created, input.now)}h old (limit ${thresholds.workflowMaxHours}h)`,
        );
      }
    }
  }

  const status: CommodityHealthReport['status'] = findings.some((f) => f.severity === 'fail')
    ? 'FAIL'
    : findings.some((f) => f.severity === 'warn')
      ? 'WARN'
      : 'PASS';
  return {
    generatedAt: new Date(input.now).toISOString(),
    status,
    ok: status !== 'FAIL',
    findings,
    summary: {
      artifactGeneratedAt,
      artifactAgeHours,
      symbols,
      linked,
      withCostSplit,
      commodities,
      workflowConclusion,
      workflowCreatedAt,
      workflowUrl,
    },
  };
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderMarkdown(report: CommodityHealthReport, repo: string): string {
  const lines = [
    `# Commodity & cost map health — ${report.status}`,
    '',
    `Generated: ${report.generatedAt}`,
    '',
    '| Check | Value |',
    '|---|---|',
    `| Artifact generated | ${report.summary.artifactGeneratedAt ?? '—'} |`,
    `| Artifact age | ${report.summary.artifactAgeHours ?? '—'} h |`,
    `| Symbols | ${report.summary.symbols ?? '—'} |`,
    `| Linked symbols | ${report.summary.linked ?? '—'} |`,
    `| Cost-split symbols | ${report.summary.withCostSplit ?? '—'} |`,
    `| Commodity benchmarks | ${report.summary.commodities ?? '—'} |`,
    `| Latest scheduled workflow | ${report.summary.workflowConclusion ?? '—'} ${report.summary.workflowUrl ?? ''} |`,
    '',
  ];
  if (!report.findings.length) {
    lines.push('All checks passed. No alert email sent.');
  } else {
    lines.push('## Findings', '');
    for (const finding of report.findings) {
      lines.push(`- **${finding.severity.toUpperCase()}** \`${finding.code}\` — ${finding.message}`);
    }
  }
  lines.push('', `Source data: https://raw.githubusercontent.com/${repo}/${BRANCH}/frontend/public/commodity-map.json`);
  return `${lines.join('\n')}\n`;
}

function renderHtml(markdown: string): string {
  return `<pre style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;white-space:pre-wrap">${escapeHtml(markdown)}</pre>`;
}

async function loadArtifact(root: string | undefined): Promise<unknown> {
  if (root) {
    const path = join(root, 'commodity-map.json');
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as unknown;
    } catch {
      return null;
    }
  }
  try {
    const res = await fetch(`${REMOTE_BASE}/commodity-map.json`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

async function fetchLatestWorkflow(repo: string): Promise<WorkflowInfo | null> {
  try {
    const token = process.env.GITHUB_TOKEN?.trim();
    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/commodity-map.yml/runs?event=schedule&per_page=15`,
      {
        headers: {
          'User-Agent': UA,
          Accept: 'application/vnd.github+json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { workflow_runs?: Array<Record<string, unknown>> };
    const runs = Array.isArray(data.workflow_runs) ? data.workflow_runs : [];
    const completed = runs.find((run) => run.status === 'completed');
    if (!completed) return { latestCompleted: null };
    return {
      latestCompleted: {
        conclusion: typeof completed.conclusion === 'string' ? completed.conclusion : null,
        status: typeof completed.status === 'string' ? completed.status : null,
        created_at: typeof completed.created_at === 'string' ? completed.created_at : null,
        html_url: typeof completed.html_url === 'string' ? completed.html_url : null,
        name: typeof completed.name === 'string' ? completed.name : null,
      },
    };
  } catch {
    return null;
  }
}

async function sendAlertEmail(report: CommodityHealthReport, markdown: string, html: string): Promise<void> {
  if (process.env.COMMODITY_MAP_HEALTH_EMAIL === '0') {
    console.log('commodity-map-health: email disabled (COMMODITY_MAP_HEALTH_EMAIL=0)');
    return;
  }
  const format = (value: string | undefined) => (value ?? '').trim();
  const user = format(process.env.SMTP_USER);
  const pass = format(process.env.SMTP_PASS).replace(/\s+/g, '');
  const to = format(process.env.REPORT_TO);
  const host = format(process.env.SMTP_HOST) || 'smtp.gmail.com';
  const port = Number(format(process.env.SMTP_PORT) || '587');
  const from = format(process.env.SMTP_FROM) || user;
  if (!user || !pass || !to) {
    console.error(
      'commodity-map-health: alert email NOT configured — set SMTP_USER, SMTP_PASS and REPORT_TO secrets',
    );
    return;
  }
  const nodemailer = (await import('nodemailer')).default;
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  const failures = report.findings.filter((finding) => finding.severity === 'fail').length;
  const subject = `[TradeAlgo ALERT] Commodity map ${report.status} — ${failures} failure${failures === 1 ? '' : 's'} (${report.generatedAt.slice(0, 10)})`;
  await transport.sendMail({
    from,
    to,
    subject,
    text: markdown,
    html,
    attachments: [
      { filename: 'commodity-map-health.md', content: markdown, contentType: 'text/markdown' },
      { filename: 'commodity-map-health.json', content: JSON.stringify(report, null, 2), contentType: 'application/json' },
    ],
  });
  console.log(`commodity-map-health: alert sent to ${to} via ${host}:${port}`);
}

interface CliArgs {
  root?: string;
  noEmail: boolean;
  noWorkflow: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { noEmail: false, noWorkflow: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') {
      args.root = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--root=')) {
      args.root = arg.slice('--root='.length);
    } else if (arg === '--no-email') {
      args.noEmail = true;
    } else if (arg === '--no-workflow') {
      args.noWorkflow = true;
    }
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const repo = DEFAULT_REPO;
  if (args.noEmail) process.env.COMMODITY_MAP_HEALTH_EMAIL = '0';
  const [artifact, workflow] = await Promise.all([
    loadArtifact(args.root),
    args.noWorkflow ? Promise.resolve(null) : fetchLatestWorkflow(repo),
  ]);
  const report = evaluateCommodityMapHealth({ now: Date.now(), artifact, workflow });
  const markdown = renderMarkdown(report, repo);
  const html = renderHtml(markdown);

  mkdirSync(join(process.cwd(), 'reports'), { recursive: true });
  writeFileSync(join(process.cwd(), 'reports', 'commodity-map-health.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(process.cwd(), 'reports', 'commodity-map-health.md'), markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
    } catch {
      // best-effort summary
    }
  }
  console.log(markdown);

  if (!report.ok) {
    try {
      await sendAlertEmail(report, markdown, html);
    } catch (err) {
      console.error(
        `commodity-map-health: failed to send alert email: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error('commodity-map-health failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
