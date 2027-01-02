/**
 * Statement-basis consistency audit across every covered stock.
 *
 * Checks that each stock's published model (metrics, screens, verdict,
 * opinion) and its stored ratio artifacts are computed from the SAME statement
 * view the stock page defaults to (sector policy: consolidated, except
 * banks/NBFCs/AMCs on standalone), and that the TTM growth used by the model
 * equals the TTM growth shown on the page.
 *
 * Usage:
 *   npx tsx scripts/ci/audit-basis.ts           # audit only; exits 1 on errors
 *   npx tsx scripts/ci/audit-basis.ts --fix     # heal analysis.json (+ prune mismatched artifacts)
 *
 * Env:
 *   BASIS_AUDIT_ANALYSIS   analysis.json path (default frontend/public/analysis.json)
 *   BASIS_AUDIT_RATIOS     finology-ratios.json path (default frontend/public/finology-ratios.json)
 *   BASIS_AUDIT_OUT        report JSON path (default reports/basis-audit.json)
 *   BASIS_AUDIT_MD         report Markdown path (default reports/basis-audit.md)
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyScreener,
  buildEntry,
  emptyMetrics,
  resolveBasisView,
  sectorBasisPolicy,
  viewGrowth,
  type ConsolidationView,
  type Metrics,
  type ScreenerFundamentals,
} from '../../frontend/src/lib/funda.ts';
import { syncManagementPromoter, type MgmtAnalysis } from './management.ts';

const PUB = join(process.cwd(), 'frontend', 'public');
const ANALYSIS_FILE = process.env.BASIS_AUDIT_ANALYSIS || join(PUB, 'analysis.json');
const RATIOS_FILE = process.env.BASIS_AUDIT_RATIOS || join(PUB, 'finology-ratios.json');
const REPORT_FILE = process.env.BASIS_AUDIT_OUT || join(process.cwd(), 'reports', 'basis-audit.json');
const REPORT_MD = process.env.BASIS_AUDIT_MD || join(process.cwd(), 'reports', 'basis-audit.md');

interface StockLike {
  symbol?: string;
  name?: string | null;
  sector?: string | null;
  industry?: string | null;
  price?: number | null;
  marketCap?: number | null;
  metrics?: Record<string, number | null>;
  screens?: { buffett?: { score?: number }; lynch?: { score?: number }; graham?: { score?: number } } | null;
  verdict?: {
    score?: number;
    grade?: string;
    rating?: string;
    targetLow?: number | null;
    targetMean?: number | null;
    targetHigh?: number | null;
    analysts?: number | null;
    [key: string]: unknown;
  } | null;
  opinion?: { stance?: string; thesis?: string; risks?: string[] } | null;
  financials?: {
    symbol?: string;
    name?: string | null;
    broadSector?: string | null;
    sector?: string | null;
    industry?: string | null;
    sectorKind?: 'bank' | 'nbfc' | 'insurance' | 'realty' | 'amc' | 'generic';
    defaultView?: ConsolidationView;
    views?: Partial<Record<ConsolidationView, any>>;
    finology?: { view?: ConsolidationView; [key: string]: unknown } | null;
    [key: string]: unknown;
  } | null;
  management?: unknown;
  peers?: unknown;
  reports?: unknown;
  description?: string | null;
  [key: string]: unknown;
}

interface AnalysisLike {
  generatedAt?: string;
  stocks?: Record<string, StockLike>;
  [key: string]: unknown;
}

interface RatiosArtifactLike {
  generatedAt?: string;
  data?: Record<string, { view?: ConsolidationView; [key: string]: unknown }>;
  [key: string]: unknown;
}

export type Severity = 'error' | 'warning';

export interface BasisIssue {
  symbol: string;
  severity: Severity;
  code: string;
  detail: string;
}

export interface BasisAuditResult {
  total: number;
  withFinancials: number;
  bothViews: number;
  onlyConsolidated: number;
  onlyStandalone: number;
  defaultViews: Record<string, number>;
  sectorPolicies: Record<string, number>;
  errors: number;
  warnings: number;
  byCode: Record<string, number>;
  issues: BasisIssue[];
}

const FIELD_TOLERANCE: Record<string, number> = {
  pe: 0.08,
  pb: 0.08,
  ps: 0.1,
  peg: 0.08,
  roe: 0.2,
  roce: 0.2,
  roa: 0.2,
  netMargin: 0.2,
  operatingMargin: 0.2,
  grossMargin: 0.3,
  revenueGrowth: 0.25,
  earningsGrowth: 0.25,
  growth: 0.25,
  debtToEquity: 0.03,
  currentRatio: 0.03,
  quickRatio: 0.03,
  dividendYield: 0.03,
  eps: 0.06,
  bookValue: 0.06,
};

const CORE_FIELDS = [
  'pe',
  'pb',
  'peg',
  'roe',
  'roce',
  'roa',
  'netMargin',
  'operatingMargin',
  'revenueGrowth',
  'earningsGrowth',
  'growth',
  'debtToEquity',
  'currentRatio',
  'quickRatio',
  'eps',
  'bookValue',
  'dividendYield',
] as const;

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function baseMetrics(stock: StockLike, symbol: string): Metrics {
  const m = emptyMetrics(symbol, {
    name: stock.name ?? symbol,
    sector: stock.sector ?? null,
    industry: stock.industry ?? null,
    price: Number(stock.price ?? 0),
  });
  for (const [key, value] of Object.entries(stock.metrics ?? {})) {
    if (value != null && Number.isFinite(Number(value))) {
      (m as unknown as Record<string, unknown>)[key] = Number(value);
    }
  }
  m.price = Number(stock.price ?? m.price ?? 0);
  m.marketCap = stock.marketCap ?? m.marketCap;
  const v = stock.verdict ?? {};
  for (const key of ['targetLow', 'targetMean', 'targetHigh', 'analysts'] as const) {
    if (v[key] != null && Number.isFinite(Number(v[key]))) {
      (m as unknown as Record<string, unknown>)[key] = Number(v[key]);
    }
  }
  return m;
}

export function resolveStockBasis(stock: StockLike): {
  available: ConsolidationView[];
  policy: ReturnType<typeof sectorBasisPolicy>;
  preferred: ConsolidationView;
  selected: ConsolidationView;
  fallbackUsed: boolean;
} {
  const fin = stock.financials;
  const available = (['consolidated', 'standalone'] as ConsolidationView[]).filter((view) => Boolean(fin?.views?.[view]));
  const policy = sectorBasisPolicy(
    fin?.broadSector ?? fin?.sector ?? stock.sector ?? null,
    fin?.industry ?? stock.industry ?? null,
    fin?.sectorKind ?? null,
  );
  if (!available.length) {
    return { available, policy, preferred: policy.view, selected: policy.view, fallbackUsed: false };
  }
  const resolved = resolveBasisView(available, policy);
  return { available, policy, ...resolved };
}

function expectedEntry(stock: StockLike, symbol: string) {
  const fin = stock.financials;
  const view = fin?.views?.[fin.defaultView ?? 'consolidated'];
  if (!fin || !view) return null;
  const m = baseMetrics(stock, symbol);
  applyScreener(m, fin as unknown as ScreenerFundamentals);
  const entry = buildEntry({
    symbol,
    name: stock.name ?? symbol,
    m,
    price: Number(stock.price ?? m.price ?? 0),
    financials: fin as unknown as ScreenerFundamentals,
  });
  return entry;
}

export function auditStock(
  symbol: string,
  stock: StockLike,
  ratiosEntry?: { view?: ConsolidationView } | null,
): BasisIssue[] {
  const issues: BasisIssue[] = [];
  const fin = stock.financials;
  const basis = resolveStockBasis(stock);
  if (fin?.views && basis.available.length) {
    if (fin.defaultView !== basis.selected) {
      issues.push({
        symbol,
        severity: 'error',
        code: 'default-view-mismatch',
        detail: `defaultView=${fin.defaultView ?? 'missing'} but sector policy (${basis.policy.group}) selects ${basis.selected}${basis.fallbackUsed ? ' (fallback: preferred view not published)' : ''}`,
      });
    }
    const view = fin.views?.[fin.defaultView ?? basis.selected];
    if (!view) {
      issues.push({ symbol, severity: 'error', code: 'missing-view', detail: `no view payload for defaultView=${fin.defaultView}` });
    } else {
      const growth = viewGrowth(view);
      const storedRev = finite(stock.metrics?.revenueGrowth);
      const storedProfit = finite(stock.metrics?.earningsGrowth);
      if (growth.revenueGrowth != null && storedRev != null && Math.abs(growth.revenueGrowth - storedRev) > 0.25) {
        issues.push({
          symbol,
          severity: 'error',
          code: 'ttm-growth-mismatch',
          detail: `Sales growth shown (TTM ${growth.revenueGrowth}) vs model revenueGrowth ${storedRev}`,
        });
      }
      if (growth.earningsGrowth != null && storedProfit != null && Math.abs(growth.earningsGrowth - storedProfit) > 0.25) {
        issues.push({
          symbol,
          severity: 'error',
          code: 'ttm-growth-mismatch',
          detail: `Profit growth shown (TTM ${growth.earningsGrowth}) vs model earningsGrowth ${storedProfit}`,
        });
      }
      const expected = expectedEntry(stock, symbol);
      if (expected) {
        for (const field of CORE_FIELDS) {
          const exp = finite((expected.metrics as Record<string, unknown>)[field]);
          const got = finite(stock.metrics?.[field]);
          const tolerance = FIELD_TOLERANCE[field] ?? 0.1;
          if (exp != null && (got == null || Math.abs(exp - got) > tolerance)) {
            issues.push({
              symbol,
              severity: 'error',
              code: 'metric-mismatch',
              detail: `${field}: published ${got ?? 'null'} vs ${fin.defaultView} view ${exp}`,
            });
          } else if (exp == null && got != null) {
            issues.push({
              symbol,
              severity: 'warning',
              code: 'stale-metric',
              detail: `${field}: published ${got} is not on the ${fin.defaultView} view`,
            });
          }
        }
        const storedScore = finite(stock.verdict?.score);
        if (storedScore != null && Math.abs(storedScore - expected.verdict.score) > 0) {
          issues.push({
            symbol,
            severity: 'error',
            code: 'verdict-mismatch',
            detail: `verdict score ${storedScore} vs recomputed ${expected.verdict.score} from ${fin.defaultView} view`,
          });
        }
        for (const screen of ['buffett', 'lynch', 'graham'] as const) {
          const got = finite(stock.screens?.[screen]?.score);
          const exp = expected.screens[screen].score;
          if (got != null && got !== exp) {
            issues.push({
              symbol,
              severity: 'error',
              code: 'screen-mismatch',
              detail: `${screen} score ${got} vs recomputed ${exp} from ${fin.defaultView} view`,
            });
          }
        }
      }
    }
  }
  if (fin?.finology && fin.finology.view !== fin.defaultView) {
    issues.push({
      symbol,
      severity: 'warning',
      code: 'finology-view-mismatch',
      detail: `stored Finology snapshot is ${fin.finology.view ?? 'unlabelled'} but default view is ${fin.defaultView ?? 'unknown'}`,
    });
  }
  if (ratiosEntry?.view && fin?.defaultView && ratiosEntry.view !== fin.defaultView && basis.available.length > 1) {
    issues.push({
      symbol,
      severity: 'warning',
      code: 'artifact-view-mismatch',
      detail: `finology-ratios.json row is ${ratiosEntry.view} but default view is ${fin.defaultView}`,
    });
  }
  return issues;
}

export function auditAnalysis(
  analysis: AnalysisLike,
  ratios?: RatiosArtifactLike | null,
): BasisAuditResult {
  const stocks = analysis.stocks ?? {};
  const result: BasisAuditResult = {
    total: Object.keys(stocks).length,
    withFinancials: 0,
    bothViews: 0,
    onlyConsolidated: 0,
    onlyStandalone: 0,
    defaultViews: {},
    sectorPolicies: {},
    errors: 0,
    warnings: 0,
    byCode: {},
    issues: [],
  };
  for (const [symbol, stock] of Object.entries(stocks)) {
    if (!stock || typeof stock !== 'object') continue;
    const basis = resolveStockBasis(stock);
    result.sectorPolicies[basis.policy.group] = (result.sectorPolicies[basis.policy.group] ?? 0) + 1;
    if (stock.financials?.views && basis.available.length) {
      result.withFinancials += 1;
      if (basis.available.length > 1) result.bothViews += 1;
      else if (basis.available[0] === 'consolidated') result.onlyConsolidated += 1;
      else result.onlyStandalone += 1;
      const view = stock.financials.defaultView ?? 'missing';
      result.defaultViews[view] = (result.defaultViews[view] ?? 0) + 1;
    }
    const issues = auditStock(symbol, stock, ratios?.data?.[symbol]);
    for (const issue of issues) {
      result.issues.push(issue);
      result.byCode[issue.code] = (result.byCode[issue.code] ?? 0) + 1;
      if (issue.severity === 'error') result.errors += 1;
      else result.warnings += 1;
    }
  }
  return result;
}

/** Heal defaultView + model fields from the selected view. Returns changed symbols. */
export function healAnalysis(
  analysis: AnalysisLike,
  ratios?: RatiosArtifactLike | null,
): { changed: string[]; clearedFinology: number; prunedArtifacts: string[] } {
  const stocks = analysis.stocks ?? {};
  const changed: string[] = [];
  let clearedFinology = 0;
  for (const [symbol, stock] of Object.entries(stocks)) {
    if (!stock || typeof stock !== 'object') continue;
    const fin = stock.financials;
    if (!fin?.views || !Object.keys(fin.views).length) continue;
    const basis = resolveStockBasis(stock);
    if (!basis.available.length) continue;
    const before = JSON.stringify({
      view: fin.defaultView,
      metrics: stock.metrics,
      screens: stock.screens,
      verdict: stock.verdict,
      opinion: stock.opinion,
      management: stock.management,
      finologyView: fin.finology?.view ?? null,
    });
    fin.defaultView = basis.selected;
    if (fin.finology && fin.finology.view !== fin.defaultView) {
      fin.finology = null;
      clearedFinology += 1;
    }
    const m = baseMetrics(stock, symbol);
    applyScreener(m, fin as unknown as ScreenerFundamentals);
    const rebuilt = buildEntry({
      symbol,
      name: stock.name ?? symbol,
      m,
      price: Number(stock.price ?? m.price ?? 0),
      financials: fin as unknown as ScreenerFundamentals,
    });
    stock.metrics = { ...(stock.metrics ?? {}), ...rebuilt.metrics } as Record<string, number | null>;
    stock.screens = rebuilt.screens as StockLike['screens'];
    stock.verdict = { ...(stock.verdict ?? {}), ...rebuilt.verdict } as StockLike['verdict'];
    stock.opinion = rebuilt.opinion as StockLike['opinion'];
    // Rebuilding must not leave a management promoter check behind when the
    // authoritative metric is null (CRSL shipped "Promoter holding just 0.07%"
    // with no promoterHolding and blocked validate-artifacts).
    const promoterHolding = stock.metrics?.promoterHolding;
    syncManagementPromoter(
      stock.management as MgmtAnalysis | null | undefined,
      typeof promoterHolding === 'number' && Number.isFinite(promoterHolding) ? promoterHolding : null,
    );
    const after = JSON.stringify({
      view: fin.defaultView,
      metrics: stock.metrics,
      screens: stock.screens,
      verdict: stock.verdict,
      opinion: stock.opinion,
      management: stock.management,
      finologyView: fin.finology?.view ?? null,
    });
    if (after !== before) changed.push(symbol);
  }
  const prunedArtifacts: string[] = [];
  if (ratios?.data) {
    for (const [symbol, entry] of Object.entries(ratios.data)) {
      const stock = stocks[symbol];
      const basis = stock ? resolveStockBasis(stock) : null;
      if (!basis || !basis.available.length || !entry?.view) continue;
      if (entry.view !== basis.selected && basis.available.length > 1) {
        delete ratios.data[symbol];
        prunedArtifacts.push(symbol);
      }
    }
  }
  return { changed, clearedFinology, prunedArtifacts };
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as T;
  } catch {
    return null;
  }
}

function writeJsonAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value)}\n`);
  renameSync(tmp, path);
}

function writeReport(result: BasisAuditResult): void {
  writeJsonAtomic(REPORT_FILE, result);
  const lines: string[] = [];
  lines.push('# Statement-basis audit');
  lines.push('');
  lines.push(`- Stocks scanned: **${result.total}** (${result.withFinancials} with statements)`);
  lines.push(`- Both views: **${result.bothViews}** · consolidated only: **${result.onlyConsolidated}** · standalone only: **${result.onlyStandalone}**`);
  lines.push(`- Default views: ${Object.entries(result.defaultViews).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}`);
  lines.push(`- Errors: **${result.errors}** · warnings: **${result.warnings}**`);
  lines.push('');
  if (Object.keys(result.byCode).length) {
    lines.push('## Issues by code');
    lines.push('');
    for (const [code, count] of Object.entries(result.byCode).sort((a, b) => b[1] - a[1])) {
      lines.push(`- \`${code}\`: ${count}`);
    }
    lines.push('');
    lines.push('## Sample issues');
    lines.push('');
    for (const issue of result.issues.slice(0, 80)) {
      lines.push(`- **${issue.symbol}** (${issue.severity}) \`${issue.code}\`: ${issue.detail}`);
    }
    lines.push('');
  }
  mkdirSync(dirname(REPORT_MD), { recursive: true });
  writeFileSync(REPORT_MD, `${lines.join('\n')}\n`);
}

async function main(): Promise<void> {
  const fix = process.argv.includes('--fix');
  const analysis = readJson<AnalysisLike>(ANALYSIS_FILE);
  if (!analysis?.stocks) throw new Error(`analysis file not found or invalid: ${ANALYSIS_FILE}`);
  const ratios = readJson<RatiosArtifactLike>(RATIOS_FILE);

  let healed: ReturnType<typeof healAnalysis> | null = null;
  if (fix) {
    healed = healAnalysis(analysis, ratios);
    analysis.generatedAt = new Date().toISOString();
    if (healed.changed.length) writeJsonAtomic(ANALYSIS_FILE, analysis);
    if (ratios && healed.prunedArtifacts.length) writeJsonAtomic(RATIOS_FILE, ratios);
  }

  const result = auditAnalysis(analysis, ratios);
  writeReport(result);
  console.log(
    `audit-basis: ${result.total} stocks · both=${result.bothViews} onlyC=${result.onlyConsolidated} onlyS=${result.onlyStandalone} · errors=${result.errors} warnings=${result.warnings}`,
  );
  console.log(`  defaultViews: ${JSON.stringify(result.defaultViews)}`);
  console.log(`  byCode: ${JSON.stringify(result.byCode)}`);
  if (healed) {
    console.log(
      `  healed=${healed.changed.length} clearedFinology=${healed.clearedFinology} prunedArtifacts=${healed.prunedArtifacts.length}`,
    );
  }
  for (const issue of result.issues.slice(0, 20)) {
    console.log(`  ${issue.severity.toUpperCase()} ${issue.symbol} ${issue.code} ${issue.detail}`);
  }
  if (result.errors > 0) process.exitCode = 1;
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('audit-basis failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
