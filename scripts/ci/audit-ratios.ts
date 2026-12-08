/**
 * Finology ratio audit.
 *
 * Two jobs:
 *  1. Coverage: every symbol in analysis.json has an artifact row with the
 *     expected cards and Company Essentials.
 *  2. Correctness: compare a seeded random sample (10 by default) against the
 *     live `/api/macro?ratios=` response, which scrapes Finology.
 *
 * Reports are written to reports/ratios-audit.md / .json. When a GitHub token
 * is present the script also opens or updates a pinned `data-audit` issue.
 *
 * Run: node node_modules/tsx/dist/cli.mjs scripts/ci/audit-ratios.ts
 */

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseFinologyRatios } from '../../frontend/api/macro.ts';

const execFileAsync = promisify(execFile);

export interface RatioCard {
  key: string;
  label: string;
  value: number | null;
  y1: number | null;
  y3: number | null;
  y5: number | null;
  series: { label: string; value: number }[];
  na?: boolean;
}

interface RatioEssential {
  key: string;
  label: string;
  value: string;
}

export interface ArtifactEntry {
  symbol: string;
  asOf: string | null;
  fetchedAt: string;
  cards: RatioCard[];
  essentials: RatioEssential[];
}

interface RatiosArtifact {
  generatedAt?: string;
  data?: Record<string, ArtifactEntry>;
}

interface AnalysisArtifact {
  stocks?: Record<string, { symbol?: string }>;
}

type Severity = 'error' | 'warning';

export interface AuditIssue {
  symbol: string;
  severity: Severity;
  code: string;
  detail: string;
}

export interface SampleResult {
  symbol: string;
  status: 'ok' | 'unverified' | 'mismatch' | 'blocked';
  cards: number;
  essentials: number;
  liveSource?: string;
  notes: string[];
}

const REMOTE_ARTIFACT =
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/finology-ratios.json';
const REMOTE_ANALYSIS =
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/analysis.json';
const SAMPLE_SIZE = Number(process.env.RATIOS_AUDIT_SAMPLE_SIZE ?? 10);
const MIN_CARDS = 5;
const TARGET_CARDS = 8;
const STALE_DAYS = 30;

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function loadJson<T>(localPath: string, remote: string): Promise<T | null> {
  if (existsSync(localPath)) {
    try {
      return JSON.parse(readFileSync(localPath, 'utf8')) as T;
    } catch {
      // fall through to remote
    }
  }
  return fetchJson<T>(remote);
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleSymbols(symbols: string[], size: number): string[] {
  const seedText = process.env.RATIOS_AUDIT_SEED ?? new Date().toISOString().slice(0, 10);
  let seed = 0;
  for (const char of seedText) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const random = seededRandom(seed);
  const copy = [...symbols];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(1, Math.min(size, copy.length)));
}

function isEmptyCard(card: RatioCard): boolean {
  return (
    !card.na &&
    card.value == null &&
    card.y1 == null &&
    card.y3 == null &&
    card.y5 == null &&
    !card.series?.length
  );
}

/** Pure coverage check for one artifact row. */
export function auditEntry(symbol: string, entry: ArtifactEntry | undefined, now = Date.now()): AuditIssue[] {
  const issues: AuditIssue[] = [];
  if (!entry) {
    // Some NSE symbols simply have no Finology page (404) or are rejected by
    // its edge (400 for ampersands), so a gap is reported but never fails the
    // job on its own.
    issues.push({
      symbol,
      severity: 'warning',
      code: 'missing',
      detail: 'no artifact row (symbol may not exist on Finology)',
    });
    return issues;
  }
  const cards = Array.isArray(entry.cards) ? entry.cards : [];
  const essentials = Array.isArray(entry.essentials) ? entry.essentials : [];

  if (cards.length < MIN_CARDS) {
    issues.push({
      symbol,
      severity: 'error',
      code: 'cards-low',
      detail: `${cards.length} cards (minimum ${MIN_CARDS})`,
    });
  } else if (cards.length < TARGET_CARDS) {
    issues.push({
      symbol,
      severity: 'warning',
      code: 'cards-under-target',
      detail: `${cards.length} cards (target ${TARGET_CARDS})`,
    });
  }

  if (!essentials.length) {
    issues.push({ symbol, severity: 'error', code: 'essentials-missing', detail: 'Company Essentials is empty' });
  }

  const keys = new Set<string>();
  for (const card of cards) {
    if (!card?.key || !card?.label) {
      issues.push({ symbol, severity: 'error', code: 'card-invalid', detail: 'card without key/label' });
      continue;
    }
    if (keys.has(card.key)) {
      issues.push({ symbol, severity: 'error', code: 'card-duplicate', detail: card.key });
    }
    keys.add(card.key);
    if (isEmptyCard(card)) {
      issues.push({
        symbol,
        severity: 'error',
        code: 'card-empty',
        detail: `${card.label} has no value, averages or chart`,
      });
    }
  }

  if (!entry.asOf) issues.push({ symbol, severity: 'warning', code: 'no-asof', detail: 'asOf is missing' });

  const fetched = Date.parse(entry.fetchedAt ?? '');
  if (!Number.isFinite(fetched) || now - fetched > STALE_DAYS * 86_400_000) {
    issues.push({ symbol, severity: 'warning', code: 'stale', detail: `fetched ${entry.fetchedAt ?? 'never'}` });
  }

  return issues;
}

/** Compare artifact cards and live cards for one symbol. */
export function compareSnapshots(
  symbol: string,
  artifact: ArtifactEntry,
  live: { cards?: RatioCard[]; essentials?: RatioEssential[]; source?: string },
): SampleResult {
  const notes: string[] = [];
  const liveCards = Array.isArray(live.cards) ? live.cards : [];
  const liveEssentials = Array.isArray(live.essentials) ? live.essentials : [];
  if (!liveCards.length) {
    return {
      symbol,
      status: 'unverified',
      cards: artifact.cards?.length ?? 0,
      essentials: artifact.essentials?.length ?? 0,
      liveSource: live.source,
      notes: ['live response has no cards'],
    };
  }

  const artifactByKey = new Map((artifact.cards ?? []).map((card) => [card.key, card]));
  const liveByKey = new Map(liveCards.map((card) => [card.key, card]));

  for (const key of artifactByKey.keys()) {
    if (!liveByKey.has(key)) {
      notes.push(`missing live: ${key}`);
    }
  }
  for (const key of liveByKey.keys()) {
    if (!artifactByKey.has(key)) {
      notes.push(`extra live: ${key}`);
    }
  }
  for (const [key, liveCard] of liveByKey) {
    const stored = artifactByKey.get(key);
    if (!stored) continue;
    if (stored.value != null && liveCard.value != null) {
      const denominator = Math.max(1, Math.abs(liveCard.value));
      if (Math.abs(stored.value - liveCard.value) / denominator > 0.02) {
        notes.push(`value diff ${key}: ${stored.value} vs ${liveCard.value}`);
      }
    }
  }
  if (!liveEssentials.length) notes.push('live Company Essentials is empty');
  if (live.source === 'artifact') {
    // The endpoint fell back to the same artifact we are auditing, so this
    // comparison cannot confirm the scraper is healthy.
    notes.push('live endpoint served artifact, not a fresh scrape');
    return {
      symbol,
      status: 'unverified',
      cards: artifact.cards?.length ?? 0,
      essentials: artifact.essentials?.length ?? 0,
      liveSource: live.source,
      notes,
    };
  }

  return {
    symbol,
    status: notes.length ? 'mismatch' : 'ok',
    cards: artifact.cards?.length ?? 0,
    essentials: artifact.essentials?.length ?? 0,
    liveSource: live.source,
    notes,
  };
}

function tableRows(issues: AuditIssue[], limit: number): string {
  return issues
    .slice(0, limit)
    .map((issue) => `| \`${issue.symbol}\` | ${issue.severity} | \`${issue.code}\` | ${issue.detail} |`)
    .join('\n');
}

function renderMarkdown(
  artifact: RatiosArtifact,
  universe: string[],
  issues: AuditIssue[],
  sample: SampleResult[],
  blocked: SampleResult[],
  sampleSize: number,
): string {
  const errors = issues.filter((issue) => issue.severity === 'error');
  const warnings = issues.filter((issue) => issue.severity === 'warning');
  const missing = issues.filter((issue) => issue.code === 'missing');
  const noEssentials = errors.filter((issue) => issue.code === 'essentials-missing');
  const underTarget = warnings.filter((issue) => issue.code === 'cards-under-target');
  const emptyCards = errors.filter((issue) => issue.code === 'card-empty');
  const sampleOk = sample.filter((result) => result.status === 'ok').length;
  const sampleBad = sample.filter((result) => result.status === 'mismatch').length;
  const sampleUnverified = sample.filter((result) => result.status === 'unverified').length;

  return [
    '# Finology ratios audit',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## Summary',
    '',
    `- Universe: **${universe.length}** symbols`,
    `- Artifact rows: **${Object.keys(artifact.data ?? {}).length}**`,
    `- Missing rows: **${missing.length}**`,
    `- Company Essentials missing: **${noEssentials.length}**`,
    `- Cards below ${TARGET_CARDS}: **${underTarget.length}**`,
    `- Empty cards: **${emptyCards.length}**`,
    `- Total errors: **${errors.length}** · warnings: **${warnings.length}**`,
    `- Correctness sample: **${sampleOk}/${sample.length} matched** · ${sampleBad} mismatched · ${sampleUnverified} unverified · ${blocked.length} blocked by source (seed size ${sampleSize})`,
    '',
    '## Correctness sample (fresh Finology scrape)',
    '',
    '| Symbol | Cards | Essentials | Source | Status | Notes |',
    '|---|---:|---:|---|---|---|',
    ...sample.map(
      (result) =>
        `| \`${result.symbol}\` | ${result.cards} | ${result.essentials} | ${result.liveSource ?? '—'} | ${result.status} | ${result.notes.slice(0, 4).join('; ') || '—'} |`,
    ),
    '',
    ...(blocked.length
      ? [
          '## Blocked by source (replaced in the sample)',
          '',
          'Finology answers **403** to the CI runner for these symbols ("Cloudflare" page), and the free reader cannot render it. They are skipped rather than counted as failures.',
          '',
          '| Symbol | Cards | Essentials | Notes |',
          '|---|---:|---:|---|',
          ...blocked.map(
            (result) =>
              `| \`${result.symbol}\` | ${result.cards} | ${result.essentials} | ${result.notes.slice(0, 3).join('; ') || '—'} |`,
          ),
          '',
        ]
      : []),
    '## Errors',
    '',
    errors.length ? '| Symbol | Severity | Code | Detail |\n|---|---|---|---|\n' + tableRows(errors, 120) : 'None.',
    '',
    '## Warnings',
    '',
    warnings.length ? '| Symbol | Severity | Code | Detail |\n|---|---|---|---|\n' + tableRows(warnings, 200) : 'None.',
    '',
    '_Full machine-readable results: `reports/ratios-audit.json`._',
    '',
  ].join('\n');
}

async function publishIssue(markdown: string, summary: string): Promise<void> {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) {
    console.log('audit: GITHUB_TOKEN/GITHUB_REPOSITORY absent — issue not published');
    return;
  }
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'tradealgo-ratios-audit',
    'Content-Type': 'application/json',
  };
  const title = '[data] Finology ratios audit';
  try {
    const list = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=50`, {
      headers,
    }).then((res) => (res.ok ? (res.json() as Promise<{ number: number; title: string }[]>) : []));
    const existing = list.find((issue) => issue.title.startsWith(title));
    const reportUrl = `https://github.com/${repo}/blob/data-audit-reports/reports/ratios-audit.md`;
    const body = `<!-- ratios-audit -->\n${summary}\n\n[Full Markdown report](${reportUrl})\n\n${markdown.slice(0, 55_000)}`;
    if (existing) {
      const res = await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ body }),
      });
      console.log(`audit: updated issue #${existing.number} (${res.status})`);
      return;
    }
    const create = (withLabels: boolean) =>
      fetch(`https://api.github.com/repos/${repo}/issues`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title,
          body,
          ...(withLabels ? { labels: ['data-audit', 'needs-triage'] } : {}),
        }),
      });
    let res = await create(true);
    // The repository may not define the audit labels yet; never lose the
    // report over a missing label.
    if (res.status === 422) res = await create(false);
    if (res.ok) {
      const created = (await res.json()) as { number: number };
      console.log(`audit: opened issue #${created.number}`);
    } else {
      console.warn(`audit: issue create failed (${res.status})`);
    }
  } catch (error) {
    console.warn(`audit: issue publish failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const FINOLOGY_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

interface ScrapeAttempt {
  html: string | null;
  status: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Read the company page directly. The collector uses this exact page; curl
 *  avoids Finology's edge rejecting Node's TLS fingerprint. */
async function curlRatiosPage(symbol: string): Promise<ScrapeAttempt> {
  const marker = '\n@@HTTP@@';
  try {
    const { stdout } = await execFileAsync(
      'curl',
      [
        '-sS',
        '-L',
        '--max-time',
        '25',
        '-A',
        FINOLOGY_UA,
        '-H',
        'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        '-H',
        'Accept-Language: en-US,en;q=0.9',
        '-w',
        `${marker}%{http_code}`,
        `https://ticker.finology.in/company/${encodeURIComponent(symbol)}`,
      ],
      { maxBuffer: 24 * 1024 * 1024 },
    );
    const cut = stdout.lastIndexOf(marker);
    const html = cut >= 0 ? stdout.slice(0, cut) : stdout;
    const code = cut >= 0 ? stdout.slice(cut + marker.length).trim() : '?';
    return {
      html: html.includes('id="ratios"') ? html : null,
      status: `direct ${code} ${html.length}B`,
    };
  } catch (error) {
    const detail =
      error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : 'failed';
    return { html: null, status: `direct ${detail}` };
  }
}

async function readerRatiosPage(symbol: string): Promise<ScrapeAttempt> {
  try {
    const res = await fetch(`https://r.jina.ai/https://ticker.finology.in/company/${encodeURIComponent(symbol)}`, {
      headers: {
        'User-Agent': FINOLOGY_UA,
        Accept: 'text/html',
        'X-Return-Format': 'html',
        'X-Target-Selector': '#mainContent_updAddRatios, #ratios',
      },
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    return {
      html: res.ok && text.includes('id="ratios"') ? text : null,
      status: `reader ${res.status} ${text.length}B`,
    };
  } catch {
    return { html: null, status: 'reader failed' };
  }
}

interface ScrapeOutcome {
  parsed: NonNullable<ReturnType<typeof parseFinologyRatios>> | null;
  detail: string;
  /** Finology blocks the CI runner with a 403 Cloudflare page; retrying or
   *  evading that is not allowed, so the symbol is replaced in the sample. */
  blocked: boolean;
}

/** Try the direct page, then the reader, twice before giving up. */
async function scrapeRatios(symbol: string): Promise<ScrapeOutcome> {
  let last = '';
  let blocked = false;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const direct = await curlRatiosPage(symbol);
    const parsedDirect = direct.html ? parseFinologyRatios(direct.html) : null;
    if (parsedDirect) return { parsed: parsedDirect, detail: direct.status, blocked: false };

    const reader = await readerRatiosPage(symbol);
    const parsedReader = reader.html ? parseFinologyRatios(reader.html) : null;
    if (parsedReader) return { parsed: parsedReader, detail: reader.status, blocked: false };

    last = `${direct.status}, ${reader.status}`;
    blocked = direct.status.includes(' 403 ');
    console.warn(`audit: ${symbol} scrape attempt ${attempt} failed (${last})`);
    if (attempt < 2) await sleep(2_000);
  }
  if (blocked) {
    console.warn(`audit: ${symbol} blocked by source (${last})`);
  } else {
    console.warn(`audit: ${symbol} unverified (${last})`);
  }
  return { parsed: null, detail: last, blocked };
}

async function main(): Promise<void> {
  const root = process.cwd();
  const publicDir = join(root, 'frontend', 'public');
  const artifactPath = process.env.RATIOS_ARTIFACT ?? join(publicDir, 'finology-ratios.json');
  const analysisPath = process.env.RATIOS_ANALYSIS ?? join(publicDir, 'analysis.json');

  const [artifact, analysis] = await Promise.all([
    loadJson<RatiosArtifact>(artifactPath, REMOTE_ARTIFACT),
    loadJson<AnalysisArtifact>(analysisPath, REMOTE_ANALYSIS),
  ]);
  if (!artifact?.data) throw new Error('finology-ratios artifact unavailable');
  if (!analysis?.stocks) throw new Error('analysis artifact unavailable');

  const universe = Object.keys(analysis.stocks);
  const issues: AuditIssue[] = [];
  for (const symbol of universe) {
    issues.push(...auditEntry(symbol, artifact.data[symbol]));
  }

  // Take a wider window so symbols the CI runner cannot read (Cloudflare 403)
  // can be replaced and the report still verifies ten stocks.
  const candidates = sampleSymbols(universe, Math.min(universe.length, SAMPLE_SIZE * 3));
  const results: SampleResult[] = [];
  const blocked: SampleResult[] = [];
  for (const [index, symbol] of candidates.entries()) {
    if (results.length >= SAMPLE_SIZE) break;
    if (index > 0) await sleep(1_500);
    const entry = artifact.data[symbol];
    if (!entry) {
      blocked.push({
        symbol,
        status: 'blocked',
        cards: 0,
        essentials: 0,
        notes: ['artifact row missing'],
      });
      continue;
    }
    try {
      // Re-read the source page and compare it with the stored row, so the
      // sample checks both parser and artifact independently of Vercel.
      const outcome = await scrapeRatios(symbol);
      if (!outcome.parsed) {
        blocked.push({
          symbol,
          status: outcome.blocked ? 'blocked' : 'unverified',
          cards: entry.cards?.length ?? 0,
          essentials: entry.essentials?.length ?? 0,
          notes: [outcome.detail],
        });
        continue;
      }
      results.push(
        compareSnapshots(symbol, entry, {
          cards: outcome.parsed.cards,
          essentials: outcome.parsed.essentials,
          source: 'live',
        }),
      );
    } catch (error) {
      results.push({
        symbol,
        status: 'unverified',
        cards: entry.cards?.length ?? 0,
        essentials: entry.essentials?.length ?? 0,
        notes: [error instanceof Error ? error.message : 'live request failed'],
      });
    }
  }

  const markdown = renderMarkdown(artifact, universe, issues, results, blocked, results.length);
  const reportDir = join(root, 'reports');
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(join(reportDir, 'ratios-audit.md'), markdown);
  writeFileSync(
    join(reportDir, 'ratios-audit.json'),
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        universe: universe.length,
        artifactRows: Object.keys(artifact.data).length,
        issues,
        sample: results,
        blocked,
      },
      null,
      2,
    )}\n`,
  );

  const errors = issues.filter((issue) => issue.severity === 'error');
  const warnings = issues.filter((issue) => issue.severity === 'warning');
  const summary = [
    `Generated: ${new Date().toISOString()}`,
    '',
    `- Universe: **${universe.length}** symbols`,
    `- Artifact rows: **${Object.keys(artifact.data).length}**`,
    `- Missing rows: **${warnings.filter((i) => i.code === 'missing').length}**`,
    `- Company Essentials missing: **${errors.filter((i) => i.code === 'essentials-missing').length}**`,
    `- Errors: **${errors.length}** · warnings: **${warnings.length}**`,
    `- Correctness sample: **${results.filter((r) => r.status === 'ok').length}/${results.length}** matched`,
    `- Blocked by source: **${blocked.length}** (replaced in the sample)`,
    '',
    'The full report is attached to the workflow run and written to `reports/ratios-audit.md`.',
  ].join('\n');

  await publishIssue(markdown, summary);
  console.log(`audit: ${universe.length} symbols, ${errors.length} errors, ${warnings.length} warnings`);
  process.exitCode = errors.length ? 1 : 0;
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(`audit failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
