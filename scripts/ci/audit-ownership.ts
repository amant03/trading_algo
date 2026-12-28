/**
 * Ownership consistency audit (promoter / FII vs management + opinion copy).
 *
 * Catches the "Promoter holding just 1% — weak insider alignment" class of bug:
 * a legacy Yahoo `heldPercentInsiders` proxy shipped as promoter holding while
 * the authoritative shareholding pattern (NSE/BSE XBRL -> shareholding.json)
 * either says something much higher (HINDCOPPER: 1% vs 60.14%) or is missing.
 *
 * Used by validate-artifacts.ts as a pre-publish gate and runnable standalone
 * to list every offending symbol:
 *   node node_modules/tsx/dist/cli.mjs scripts/ci/audit-ownership.ts \
 *     --root frontend/public
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type OwnershipSeverity = 'error' | 'warning';

export interface OwnershipFinding {
  symbol: string;
  kind:
    | 'proxy-without-pattern'
    | 'metric-shareholding-mismatch'
    | 'management-promoter-without-metric'
    | 'management-metric-mismatch'
    | 'management-shareholding-mismatch'
    | 'risk-promoter-without-metric'
    | 'risk-metric-mismatch'
    | 'risk-shareholding-mismatch';
  severity: OwnershipSeverity;
  message: string;
}

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function parsePromoterCheckPercent(label: unknown): number | null {
  if (typeof label !== 'string') return null;
  const match = label.match(/Promoter holding\s+(?:just\s+)?(\d+(?:\.\d+)?)%/i);
  return match ? Number(match[1]) : null;
}

export function parsePromoterRiskPercent(risk: unknown): number | null {
  if (typeof risk !== 'string') return null;
  const match = risk.match(/^Promoter holding only\s+(\d+(?:\.\d+)?)%/i);
  return match ? Number(match[1]) : null;
}

function differs(a: number, b: number, tolerance = 0.51): boolean {
  return Math.abs(a - b) > tolerance;
}

/** Pure cross-artifact consistency check over analysis.json + shareholding.json. */
export function auditOwnership(analysis: unknown, shareholding: unknown): OwnershipFinding[] {
  const findings: OwnershipFinding[] = [];
  if (!isRecord(analysis) || !isRecord(analysis.stocks)) return findings;
  const stocks = analysis.stocks;
  const rows = isRecord(shareholding) && isRecord(shareholding.data) ? shareholding.data : {};

  for (const [symbol, rawStock] of Object.entries(stocks)) {
    if (!isRecord(rawStock)) continue;
    const metrics = isRecord(rawStock.metrics) ? rawStock.metrics : {};
    const metric = num(metrics.promoterHolding);
    const row = Object.prototype.hasOwnProperty.call(rows, symbol) ? rows[symbol] : undefined;
    const rowRecord = isRecord(row) ? row : null;
    const hasPatternRow = rowRecord !== null;
    const pattern = rowRecord && typeof rowRecord.promoter === 'number' ? num(rowRecord.promoter) : null;

    if (!hasPatternRow && metric != null) {
      findings.push({
        symbol,
        kind: 'proxy-without-pattern',
        severity: 'error',
        message: `promoterHolding=${metric}% has no shareholding pattern row — legacy quote-feed proxy must be cleared`,
      });
    } else if (hasPatternRow && pattern != null && pattern > 0 && metric != null && differs(metric, pattern)) {
      findings.push({
        symbol,
        kind: 'metric-shareholding-mismatch',
        severity: 'error',
        message: `metrics.promoterHolding=${metric}% disagrees with shareholding pattern ${pattern}%`,
      });
    }

    const management = isRecord(rawStock.management) ? rawStock.management : null;
    const checks = management && Array.isArray(management.checks) ? management.checks : [];
    for (const rawCheck of checks) {
      if (!isRecord(rawCheck) || rawCheck.key !== 'promoter') continue;
      const label = typeof rawCheck.label === 'string' ? rawCheck.label : '';
      const claimed = parsePromoterCheckPercent(label);
      if (claimed == null) continue;
      if (metric == null) {
        findings.push({
          symbol,
          kind: 'management-promoter-without-metric',
          severity: 'error',
          message: `management check "${label}" has no promoter holding metric`,
        });
      } else if (differs(claimed, metric)) {
        findings.push({
          symbol,
          kind: 'management-metric-mismatch',
          severity: 'error',
          message: `management check claims ${claimed}% but metrics.promoterHolding=${metric}%`,
        });
      }
      if (pattern != null && pattern > 0 && differs(claimed, pattern)) {
        findings.push({
          symbol,
          kind: 'management-shareholding-mismatch',
          severity: 'error',
          message: `management check claims ${claimed}% but shareholding pattern=${pattern}%`,
        });
      }
    }

    const opinion = isRecord(rawStock.opinion) ? rawStock.opinion : null;
    const risks = opinion && Array.isArray(opinion.risks) ? opinion.risks : [];
    for (const risk of risks) {
      const claimed = parsePromoterRiskPercent(risk);
      if (claimed == null) continue;
      if (metric == null) {
        findings.push({
          symbol,
          kind: 'risk-promoter-without-metric',
          severity: 'error',
          message: `opinion risk "${risk}" has no promoter holding metric`,
        });
      } else if (differs(claimed, metric)) {
        findings.push({
          symbol,
          kind: 'risk-metric-mismatch',
          severity: 'error',
          message: `opinion risk claims ${claimed}% but metrics.promoterHolding=${metric}%`,
        });
      }
      if (pattern != null && pattern > 0 && differs(claimed, pattern)) {
        findings.push({
          symbol,
          kind: 'risk-shareholding-mismatch',
          severity: 'error',
          message: `opinion risk claims ${claimed}% but shareholding pattern=${pattern}%`,
        });
      }
    }
  }

  return findings.sort((a, b) => a.symbol.localeCompare(b.symbol) || a.kind.localeCompare(b.kind));
}

function readJson(path: string): unknown {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

function renderMarkdown(findings: OwnershipFinding[], root: string): string {
  const byKind = new Map<string, OwnershipFinding[]>();
  for (const finding of findings) {
    const list = byKind.get(finding.kind) ?? [];
    list.push(finding);
    byKind.set(finding.kind, list);
  }
  const lines: string[] = [];
  lines.push('# Ownership consistency audit');
  lines.push('');
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push(`Source: \`${root}\``);
  lines.push(`Findings: **${findings.length}** across ${new Set(findings.map((f) => f.symbol)).size} symbols`);
  lines.push('');
  if (!findings.length) {
    lines.push('No promoter/shareholding inconsistencies found.');
    lines.push('');
    return lines.join('\n');
  }
  lines.push('| Kind | Count | Example symbols |');
  lines.push('|---|---:|---|');
  for (const [kind, list] of [...byKind.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const examples = [...new Set(list.map((f) => f.symbol))].slice(0, 25).join(', ');
    lines.push(`| \`${kind}\` | ${list.length} | ${examples}${list.length > 25 ? ', …' : ''} |`);
  }
  lines.push('');
  lines.push('## All findings');
  lines.push('');
  lines.push('| Symbol | Kind | Message |');
  lines.push('|---|---|---|');
  for (const finding of findings.slice(0, 2000)) {
    lines.push(`| ${finding.symbol} | \`${finding.kind}\` | ${finding.message.replace(/\|/g, '\\|')} |`);
  }
  lines.push('');
  return lines.join('\n');
}

function readArg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function main(): void {
  const root = resolve(readArg('--root') ?? join('frontend', 'public'));
  const out = resolve(readArg('--out') ?? join('reports', 'ownership-audit.md'));
  const analysis = readJson(join(root, 'analysis.json'));
  const shareholding = readJson(join(root, 'shareholding.json'));
  if (!analysis || !shareholding) {
    console.error(`audit-ownership: analysis.json or shareholding.json missing under ${root}`);
    process.exit(1);
  }
  const findings = auditOwnership(analysis, shareholding);
  const markdown = renderMarkdown(findings, root);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, markdown);
  console.log(markdown.split('\n').slice(0, 26).join('\n'));
  if (findings.length) {
    console.error(`audit-ownership: FAILED with ${findings.length} findings (report: ${out})`);
    process.exitCode = 1;
  } else {
    console.log(`audit-ownership: PASS (report: ${out})`);
  }
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
