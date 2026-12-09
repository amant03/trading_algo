/**
 * Hourly data-quality audit.
 *
 * Reads the published `automation-data` artifacts and reports every stock-page
 * field that is empty, null or missing: Finology key ratios (Company
 * Essentials and ratio cards), the analyst model, ownership, profile, news,
 * documents and chart coverage.
 *
 * It is read-only: no scraping, no cookies, no database, no writes to main.
 * Outputs:
 *   reports/data-quality.md
 *   reports/data-quality.json
 *   a stable `[data] Hourly data quality report` GitHub issue (when a token is
 *   available), updated in place on every run.
 *
 * Usage:
 *   node node_modules/tsx/dist/cli.mjs scripts/ci/audit-data-quality.ts \
 *     --root published/frontend/public
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type Severity = 'error' | 'warning';
type Area = 'Key ratios' | 'Fundamentals' | 'Ownership' | 'Coverage';

export interface Issue {
  symbol: string;
  name: string | null;
  area: Area;
  field: string;
  problem: string;
  severity: Severity;
}

export interface CoverageRow {
  area: string;
  present: number;
  expected: number;
  note?: string;
}

interface StockLike {
  symbol?: string;
  name?: string | null;
  sector?: string | null;
  industry?: string | null;
  description?: string | null;
  price?: number | null;
  marketCap?: number | null;
  metrics?: Record<string, number | null> | null;
  screens?: Record<string, unknown> | null;
  financials?: { finology?: { essentials?: EssentialCard[] } | null } | null;
  peers?: unknown[] | null;
  verdict?: { rating?: string | null } | null;
  reports?: unknown;
}

interface EssentialCard {
  key?: string;
  label?: string;
  value?: number | null;
  unit?: string | null;
}

interface EssentialText {
  key?: string;
  label?: string;
  value?: string;
}

interface RatioCard {
  key?: string;
  label?: string;
  value?: number | null;
  y1?: number | null;
  y3?: number | null;
  y5?: number | null;
  series?: unknown[] | null;
  na?: boolean;
}

interface RatioEntry {
  asOf?: string | null;
  fetchedAt?: string;
  cards?: RatioCard[];
  essentials?: EssentialText[];
}

interface ShareholdingEntry {
  asOf?: string | null;
  promoter?: number | null;
  fii?: number | null;
  dii?: number | null;
}

interface NewsEntry {
  title?: string;
  url?: string;
}

interface AnalysisArtifact {
  generatedAt?: string;
  stocks?: Record<string, StockLike>;
  sparklines?: Record<string, unknown>;
}

interface RatioArtifact {
  generatedAt?: string;
  data?: Record<string, RatioEntry>;
}

interface ShareholdingArtifact {
  generatedAt?: string;
  data?: Record<string, ShareholdingEntry>;
}

interface NewsArtifact {
  generatedAt?: string;
  items?: Record<string, NewsEntry[]>;
}

interface DependenciesArtifact {
  generatedAt?: string;
  universe?: number;
  data?: Record<string, unknown>;
}

interface ConcallsArtifact {
  generatedAt?: string;
  universe?: number;
  data?: Record<string, unknown>;
}

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number') return !Number.isFinite(value);
  if (typeof value === 'string') {
    const text = value.trim();
    return !text || /^(?:na|n\/a|-|--|\u2014)$/i.test(text);
  }
  return false;
}

function normaliseKey(value: string | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/\+$/g, '')
    .replace(/%/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isFinancialCompany(stock: StockLike): boolean {
  return /bank|nbfc|non[- ]?banking|finance|financial services|insurance|housing finance|asset management|\bamc\b|capital markets|broking/i.test(
    `${stock.sector ?? ''} ${stock.industry ?? ''} ${stock.name ?? ''}`,
  );
}

export function isEmptyCard(card: RatioCard): boolean {
  return (
    !card.na &&
    isBlank(card.value) &&
    isBlank(card.y1) &&
    isBlank(card.y3) &&
    isBlank(card.y5) &&
    !(Array.isArray(card.series) && card.series.length)
  );
}

function push(
  issues: Issue[],
  symbol: string,
  name: string | null,
  area: Area,
  field: string,
  problem: string,
  severity: Severity,
): void {
  issues.push({ symbol, name, area, field, problem, severity });
}

export function auditKeyRatios(
  stock: StockLike,
  entry: RatioEntry | undefined,
  issues: Issue[],
): void {
  const symbol = stock.symbol ?? '';
  const name = stock.name ?? null;
  if (!entry) {
    const problem = symbol.includes('&')
      ? 'no Finology ratio row (source rejects symbols containing &)'
      : 'no Finology ratio row';
    push(issues, symbol, name, 'Key ratios', 'Company Essentials', problem, 'warning');
    return;
  }

  const essentials = Array.isArray(entry.essentials) ? entry.essentials : [];
  if (!essentials.length) {
    push(issues, symbol, name, 'Key ratios', 'Company Essentials', 'block is empty', 'error');
  } else {
    for (const item of essentials) {
      if (isBlank(item.value)) {
        push(issues, symbol, name, 'Key ratios', item.label?.trim() || item.key || 'Essentials field', 'empty value', 'warning');
      }
    }
    if (essentials.length < 12) {
      push(
        issues,
        symbol,
        name,
        'Key ratios',
        'Company Essentials',
        `only ${essentials.length} fields (expected 12+)`,
        'warning',
      );
    }
    const identified = Boolean(stock.sector || stock.industry || stock.name);
    if (identified && !isFinancialCompany(stock)) {
      const keys = new Set(essentials.map((item) => normaliseKey(item.key ?? item.label)).filter(Boolean));
      for (const [key, label] of [
        ['enterprise value', 'Enterprise Value'],
        ['cash', 'Cash'],
        ['debt', 'Debt'],
      ]) {
        if (!keys.has(key)) {
          push(issues, symbol, name, 'Key ratios', label, 'not published in Company Essentials', 'warning');
        }
      }
    }
  }

  const cards = Array.isArray(entry.cards) ? entry.cards : [];
  if (!cards.length) {
    push(issues, symbol, name, 'Key ratios', 'Ratio cards', 'block is empty', 'error');
  }
  for (const card of cards) {
    if (isEmptyCard(card)) {
      push(
        issues,
        symbol,
        name,
        'Key ratios',
        `Card: ${card.label?.trim() || card.key || 'unknown'}`,
        'no value, averages or chart series',
        'error',
      );
    }
  }
}

function availableEssentials(stock: StockLike, entry: RatioEntry | undefined): Set<string> {
  const available = new Set<string>();
  for (const item of entry?.essentials ?? []) {
    if (!isBlank(item.value)) available.add(normaliseKey(item.key ?? item.label));
  }
  for (const card of stock.financials?.finology?.essentials ?? []) {
    if (!isBlank(card.value)) available.add(normaliseKey(card.key ?? card.label));
  }
  return available;
}

export function auditFundamentals(
  stock: StockLike,
  entry: RatioEntry | undefined,
  issues: Issue[],
): void {
  const symbol = stock.symbol ?? '';
  const name = stock.name ?? null;
  const metrics = stock.metrics ?? {};

  if (isBlank(stock.price) || Number(stock.price) <= 0) {
    push(issues, symbol, name, 'Fundamentals', 'Price', 'missing or zero', 'error');
  }
  if (isBlank(stock.verdict?.rating)) {
    push(issues, symbol, name, 'Fundamentals', 'Our model', 'rating missing', 'error');
  }
  if (
    !stock.screens ||
    ['buffett', 'lynch', 'graham'].some((key) => stock.screens?.[key] === undefined || stock.screens?.[key] === null)
  ) {
    push(issues, symbol, name, 'Fundamentals', 'Rating screens', 'one or more screens missing', 'error');
  }
  if (isBlank(stock.description)) {
    push(issues, symbol, name, 'Fundamentals', 'About', 'company description empty', 'warning');
  }
  if (!Array.isArray(stock.peers) || !stock.peers.length) {
    push(issues, symbol, name, 'Fundamentals', 'Peers', 'no peer list', 'warning');
  }

  // Only flag a field when neither the analyst metrics nor the Finology
  // Company Essentials can fill it. That is what the stock page actually
  // renders today.
  const available = availableEssentials(stock, entry);
  const core: { label: string; aliases: string[]; value: unknown }[] = [
    { label: 'Market Cap', aliases: ['market cap'], value: stock.marketCap },
    { label: 'P/E', aliases: ['p e', 'stock p e'], value: metrics.pe },
    { label: 'P/B', aliases: ['p b'], value: metrics.pb },
    { label: 'EPS (TTM)', aliases: ['eps ttm', 'eps'], value: metrics.eps },
    { label: 'Book Value (TTM)', aliases: ['book value ttm', 'book value'], value: metrics.bookValue },
    { label: 'ROE', aliases: ['roe'], value: metrics.roe },
    { label: 'ROCE', aliases: ['roce'], value: metrics.roce },
    { label: 'Promoter Holding', aliases: ['promoter holding'], value: metrics.promoterHolding },
  ];
  for (const item of core) {
    if (!isBlank(item.value)) continue;
    if (item.aliases.some((alias) => available.has(alias))) continue;
    push(
      issues,
      symbol,
      name,
      'Fundamentals',
      item.label,
      'no value from analyst metrics or Finology',
      'warning',
    );
  }
}

export function auditOwnership(
  stock: StockLike,
  entry: ShareholdingEntry | undefined,
  issues: Issue[],
): void {
  if (!entry) return;
  const symbol = stock.symbol ?? '';
  const name = stock.name ?? null;
  if (isBlank(entry.asOf)) {
    push(issues, symbol, name, 'Ownership', 'As of', 'quarter missing', 'warning');
  }
  for (const [key, label] of [
    ['promoter', 'Promoter holding'],
    ['fii', 'FII holding'],
    ['dii', 'DII holding'],
  ] as const) {
    if (isBlank(entry[key])) {
      push(issues, symbol, name, 'Ownership', label, 'empty value', 'warning');
    }
  }
}

function pct(present: number, expected: number): string {
  if (!expected) return '-';
  return `${Math.round((present / expected) * 100)}%`;
}

function escapeCell(value: string): string {
  return value
    .replace(/\u2014/g, '-')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ')
    .trim();
}

function ageHours(iso: string | undefined, now: number): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? Math.round(((now - ts) / 3_600_000) * 10) / 10 : null;
}

function issueTable(issues: Issue[], limit: number): string[] {
  if (!issues.length) return ['None.', ''];
  const lines = ['| Symbol | Name | Field | Problem |', '|---|---|---|---|'];
  for (const issue of issues.slice(0, limit)) {
    lines.push(
      `| \`${escapeCell(issue.symbol)}\` | ${escapeCell(issue.name ?? '-')} | ${escapeCell(issue.field)} | ${escapeCell(issue.problem)} |`,
    );
  }
  if (issues.length > limit) lines.push('', `_+${issues.length - limit} more in the JSON report._`);
  lines.push('');
  return lines;
}

function topStocks(issues: Issue[], limit: number): string[] {
  const map = new Map<string, { name: string | null; errors: number; warnings: number; areas: Set<Area> }>();
  for (const issue of issues) {
    const row = map.get(issue.symbol) ?? { name: issue.name, errors: 0, warnings: 0, areas: new Set<Area>() };
    if (issue.severity === 'error') row.errors += 1;
    else row.warnings += 1;
    row.areas.add(issue.area);
    map.set(issue.symbol, row);
  }
  const rows = [...map.entries()]
    .sort((a, b) => b[1].errors - a[1].errors || b[1].warnings - a[1].warnings || a[0].localeCompare(b[0]))
    .slice(0, limit);
  if (!rows.length) return ['None.', ''];
  return [
    '| Symbol | Name | Errors | Warnings | Areas |',
    '|---|---|---:|---:|---|',
    ...rows.map(
      ([symbol, row]) =>
        `| \`${escapeCell(symbol)}\` | ${escapeCell(row.name ?? '-')} | ${row.errors} | ${row.warnings} | ${[...row.areas].join(', ')} |`,
    ),
    '',
  ];
}

function coverageTable(rows: CoverageRow[]): string[] {
  return [
    '| Area | Present | Expected | Coverage | Note |',
    '|---|---:|---:|---:|---|',
    ...rows.map(
      (row) =>
        `| ${escapeCell(row.area)} | ${row.present} | ${row.expected} | ${pct(row.present, row.expected)} | ${escapeCell(row.note ?? '-')} |`,
    ),
    '',
  ];
}

function fieldHotspots(issues: Issue[]): string[] {
  const map = new Map<string, { area: Area; field: string; severity: Severity; count: number }>();
  for (const issue of issues) {
    const key = `${issue.area}\u0000${issue.field}\u0000${issue.severity}`;
    const row = map.get(key) ?? { area: issue.area, field: issue.field, severity: issue.severity, count: 0 };
    row.count += 1;
    map.set(key, row);
  }
  const rows = [...map.values()]
    .sort((a, b) => b.count - a.count || a.area.localeCompare(b.area) || a.field.localeCompare(b.field))
    .slice(0, 30);
  if (!rows.length) return ['None.', ''];
  return [
    '| Area | Field | Severity | Count |',
    '|---|---|---|---:|',
    ...rows.map((row) => `| ${row.area} | ${escapeCell(row.field)} | ${row.severity} | ${row.count} |`),
    '',
  ];
}

function loadJson<T>(root: string, file: string): T | null {
  const path = join(root, file);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

function renderMarkdown(
  root: string,
  now: number,
  universe: number,
  coverage: CoverageRow[],
  issues: Issue[],
  artifacts: { label: string; generatedAt?: string }[],
  coverageGaps: Record<string, string[]>,
): string {
  const errors = issues.filter((issue) => issue.severity === 'error');
  const warnings = issues.filter((issue) => issue.severity === 'warning');
  const byArea = (area: Area): Issue[] => issues.filter((issue) => issue.area === area);
  const fresh = artifacts.map((artifact) => {
    const age = ageHours(artifact.generatedAt, now);
    return `${artifact.label}: ${artifact.generatedAt ?? 'missing'}${age == null ? '' : ` (${age}h old)`}`;
  });

  return [
    '# Hourly data quality report',
    '',
    `Generated: ${new Date(now).toISOString()}`,
    `Artifact root: \`${root}\``,
    `Universe: **${universe}** stocks`,
    '',
    '## Summary',
    '',
    `- Errors: **${errors.length}**`,
    `- Warnings: **${warnings.length}**`,
    `- Stocks with at least one issue: **${new Set(issues.map((issue) => issue.symbol)).size}**`,
    '',
    '### Coverage',
    '',
    ...coverageTable(coverage),
    '### Artifact freshness',
    '',
    ...fresh.map((line) => `- ${line}`),
    '',
    '### Field hotspots',
    '',
    ...fieldHotspots(issues),
    '## Most affected stocks',
    '',
    ...topStocks(issues, 40),
    '## Key ratios',
    '',
    '### Errors',
    '',
    ...issueTable(
      byArea('Key ratios').filter((issue) => issue.severity === 'error'),
      300,
    ),
    '### Warnings',
    '',
    ...issueTable(
      byArea('Key ratios').filter((issue) => issue.severity === 'warning'),
      300,
    ),
    '## Fundamentals',
    '',
    '### Errors',
    '',
    ...issueTable(
      byArea('Fundamentals').filter((issue) => issue.severity === 'error'),
      300,
    ),
    '### Warnings',
    '',
    ...issueTable(
      byArea('Fundamentals').filter((issue) => issue.severity === 'warning'),
      300,
    ),
    '## Ownership',
    '',
    ...issueTable(byArea('Ownership'), 300),
    '## Artifact issues',
    '',
    ...issueTable(byArea('Coverage'), 100),
    '## Coverage gap symbols',
    '',
    'These areas legitimately have no row for every symbol. First 40 missing symbols per area; the full lists are in the JSON report.',
    '',
    '| Area | Missing | First symbols |',
    '|---|---:|---|',
    ...Object.entries(coverageGaps).map(
      ([area, symbols]) =>
        `| ${escapeCell(area)} | ${symbols.length} | ${symbols.slice(0, 40).map((s) => `\`${escapeCell(s)}\``).join(', ') || '-'} |`,
    ),
    '',
  ].join('\n');
}

async function publishIssue(markdown: string, summary: string, issueCount: number): Promise<void> {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) {
    console.log('data-quality: token/repository absent - issue not published');
    return;
  }
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'tradealgo-data-quality',
    'Content-Type': 'application/json',
  };
  const title = '[data] Hourly data quality report';
  const reportUrl = `https://github.com/${repo}/blob/data-quality-reports/reports/data-quality.md`;
  const body = `<!-- data-quality-audit -->\n${summary}\n\n[Full Markdown report](${reportUrl})\n\n<details>\n<summary>Latest issues (${issueCount})</summary>\n\n${markdown.slice(0, 48_000)}\n\n</details>\n`;
  try {
    const list = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=50`, { headers }).then(
      (res) => (res.ok ? (res.json() as Promise<{ number: number; title: string }[]>) : []),
    );
    const existing = list.find((issue) => issue.title.startsWith(title));
    if (existing) {
      const res = await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ body }),
      });
      console.log(`data-quality: updated issue #${existing.number} (${res.status})`);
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
    if (res.status === 422) res = await create(false);
    if (res.ok) {
      const created = (await res.json()) as { number: number };
      console.log(`data-quality: opened issue #${created.number}`);
    } else {
      console.warn(`data-quality: issue create failed (${res.status})`);
    }
  } catch (error) {
    console.warn(`data-quality: issue publish failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function main(): Promise<void> {
  const rootArg = process.argv.indexOf('--root');
  const root = resolve(rootArg >= 0 ? process.argv[rootArg + 1] : 'frontend/public');
  const now = Date.now();

  const analysis = loadJson<AnalysisArtifact>(root, 'analysis.json');
  const ratios = loadJson<RatioArtifact>(root, 'finology-ratios.json');
  const shareholding = loadJson<ShareholdingArtifact>(root, 'shareholding.json');
  const news = loadJson<NewsArtifact>(root, 'news.json');
  const dependencies = loadJson<DependenciesArtifact>(root, 'dependencies.json');
  const concalls = loadJson<ConcallsArtifact>(root, 'concalls.json');

  if (!analysis?.stocks) throw new Error(`analysis.json unavailable under ${root}`);

  const ratioData = ratios?.data ?? {};
  const shareholdingData = shareholding?.data ?? {};
  const newsItems = news?.items ?? {};
  const analysisSymbols = Object.keys(analysis.stocks);
  const symbols = [...new Set([...analysisSymbols, ...Object.keys(ratioData)])].sort();
  const issues: Issue[] = [];

  for (const symbol of symbols) {
    const stock = analysis.stocks[symbol] ?? { symbol };
    auditKeyRatios(stock, ratioData[symbol], issues);
    if (analysis.stocks[symbol]) {
      auditFundamentals(stock, ratioData[symbol], issues);
      auditOwnership(stock, shareholdingData[symbol], issues);
    }
  }

  const coverage: CoverageRow[] = [
    {
      area: 'Key ratios (Finology row)',
      present: Object.keys(ratioData).length,
      expected: symbols.length,
      note: 'Every row carries Company Essentials and ratio cards.',
    },
    {
      area: 'Company Essentials',
      present: Object.values(ratioData).filter((entry) => (entry.essentials?.length ?? 0) > 0).length,
      expected: symbols.length,
    },
    {
      area: 'Shareholding',
      present: Object.keys(shareholdingData).length,
      expected: analysisSymbols.length,
      note: 'Quarterly promoter/FII/DII rows.',
    },
    {
      area: 'Company news',
      present: Object.keys(newsItems).length,
      expected: analysisSymbols.length,
      note: 'Per-stock Google News RSS rows.',
    },
    {
      area: 'Financial statements',
      present: analysisSymbols.filter((symbol) => Boolean(analysis.stocks?.[symbol]?.financials)).length,
      expected: analysisSymbols.length,
      note: 'Nightly analysis; on-demand /api/funda can fill gaps.',
    },
    {
      area: 'Sparklines',
      present: Object.keys(analysis.sparklines ?? {}).length,
      expected: analysisSymbols.length,
    },
    {
      area: 'Dependencies',
      present: Object.keys(dependencies?.data ?? {}).length,
      expected: dependencies?.universe ?? analysisSymbols.length,
      note: 'Only companies with a disclosed supply-chain table have a row.',
    },
    {
      area: 'Concalls',
      present: Object.keys(concalls?.data ?? {}).length,
      expected: concalls?.universe ?? analysisSymbols.length,
      note: 'Only companies with a readable concall have a row.',
    },
    {
      area: 'Company documents',
      present: analysisSymbols.filter((symbol) => Boolean(analysis.stocks?.[symbol]?.reports)).length,
      expected: analysisSymbols.length,
    },
  ];

  // A stale artifact is itself a data-quality issue: the page will keep
  // showing yesterday's numbers until the next successful publish.
  const staleAfterHours = 36;
  const artifacts: { label: string; generatedAt?: string }[] = [
    { label: 'analysis.json', generatedAt: analysis.generatedAt },
    { label: 'finology-ratios.json', generatedAt: ratios?.generatedAt },
    { label: 'shareholding.json', generatedAt: shareholding?.generatedAt },
    { label: 'news.json', generatedAt: news?.generatedAt },
    { label: 'dependencies.json', generatedAt: dependencies?.generatedAt },
    { label: 'concalls.json', generatedAt: concalls?.generatedAt },
  ];
  for (const artifact of artifacts) {
    const age = ageHours(artifact.generatedAt, now);
    if (age == null) {
      issues.push({
        symbol: '-',
        name: null,
        area: 'Coverage',
        field: artifact.label,
        problem: 'artifact missing or has no generatedAt',
        severity: 'warning',
      });
    } else if (age > staleAfterHours) {
      issues.push({
        symbol: '-',
        name: null,
        area: 'Coverage',
        field: artifact.label,
        problem: `stale: generated ${age}h ago`,
        severity: 'warning',
      });
    }
  }

  const coverageGaps: Record<string, string[]> = {
    'Key ratios': symbols.filter((symbol) => !ratioData[symbol]),
    Shareholding: analysisSymbols.filter((symbol) => !shareholdingData[symbol]),
    'Company news': analysisSymbols.filter((symbol) => !(newsItems[symbol]?.length ?? 0)),
    'Financial statements': analysisSymbols.filter((symbol) => !analysis.stocks?.[symbol]?.financials),
    Sparklines: analysisSymbols.filter((symbol) => !analysis.sparklines?.[symbol]),
    Documents: analysisSymbols.filter((symbol) => !analysis.stocks?.[symbol]?.reports),
    Dependencies: analysisSymbols.filter((symbol) => !dependencies?.data?.[symbol]),
    Concalls: analysisSymbols.filter((symbol) => !concalls?.data?.[symbol]),
  };

  const markdown = renderMarkdown(root, now, analysisSymbols.length, coverage, issues, artifacts, coverageGaps);
  const errors = issues.filter((issue) => issue.severity === 'error');
  const warnings = issues.filter((issue) => issue.severity === 'warning');
  const reportDir = resolve('reports');
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(join(reportDir, 'data-quality.md'), markdown);
  writeFileSync(
    join(reportDir, 'data-quality.json'),
    `${JSON.stringify(
      {
        generatedAt: new Date(now).toISOString(),
        root,
        universe: analysisSymbols.length,
        artifacts,
        coverage,
        coverageGaps,
        totals: { errors: errors.length, warnings: warnings.length, issues: issues.length },
        issues,
      },
      null,
      2,
    )}\n`,
  );

  const summary = [
    `Generated: ${new Date(now).toISOString()}`,
    '',
    `- Universe: **${analysisSymbols.length}** stocks`,
    `- Errors: **${errors.length}**`,
    `- Warnings: **${warnings.length}**`,
    `- Stocks with issues: **${new Set(issues.map((issue) => issue.symbol)).size}**`,
    '',
    'Coverage:',
    ...coverage.map((row) => `- ${row.area}: **${row.present}/${row.expected}** (${pct(row.present, row.expected)})`),
    '',
    'The full report is written to `reports/data-quality.md` and the JSON artifact.',
  ].join('\n');

  await publishIssue(markdown, summary, issues.length);
  console.log(`data-quality: ${analysisSymbols.length} stocks, ${errors.length} errors, ${warnings.length} warnings`);
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(`data-quality audit failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
