/**
 * News scraper health check + email alert.
 *
 * Runs after the scheduled backend automation and verifies the published
 * artifacts directly: news.json must be fresh, the nightly full-universe run
 * must have completed recently, Google News failures must stay low, required
 * symbols (including MAHABANK) must have fresh headlines, sector-news.json must
 * have a live Finance basket with regulator wires, and the latest scheduled
 * automation workflow run must have succeeded.
 *
 * On FAIL the script emails REPORT_TO via the repo's existing SMTP secrets
 * (SMTP_USER / SMTP_PASS, optional SMTP_FROM, SMTP_HOST, SMTP_PORT) and exits 1.
 * Healthy runs are silent (no email) and exit 0.
 *
 * Local preview:
 *   node node_modules/tsx/dist/cli.mjs scripts/ci/news-health.ts --root frontend/public --no-email --no-workflow
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_REPO = process.env.GITHUB_REPOSITORY || 'amant03/trading_algo';
const BRANCH = 'automation-data';
const REMOTE_BASE = `https://raw.githubusercontent.com/${DEFAULT_REPO}/${BRANCH}/frontend/public`;
const UA = 'TradeAlgo-NewsHealth/1.0';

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
    event?: string | null;
  } | null;
}

export interface HealthThresholds {
  newsStaleHours: number;
  newsWarnHours: number;
  fullRunMaxHours: number;
  sectorStaleHours: number;
  sectorWarnHours: number;
  workflowMaxHours: number;
  minTotalSymbols: number;
  minSymbolsWithNews: number;
  minFinanceItems: number;
  minFinanceWires: number;
  maxFailedQueryRatio: number;
  warnFailedQueryRatio: number;
  minXSymbols: number;
  minDistinctSources: number;
}

const DEFAULT_THRESHOLDS: HealthThresholds = {
  newsStaleHours: 6,
  newsWarnHours: 3,
  fullRunMaxHours: 26,
  sectorStaleHours: 6,
  sectorWarnHours: 3,
  workflowMaxHours: 6,
  minTotalSymbols: 3000,
  minSymbolsWithNews: 300,
  minFinanceItems: 5,
  minFinanceWires: 1,
  maxFailedQueryRatio: 0.1,
  warnFailedQueryRatio: 0.02,
  minXSymbols: 100,
  minDistinctSources: 20,
};

export const DEFAULT_REQUIRED_SYMBOLS = ['MAHABANK', 'RELIANCE', 'HDFCBANK', 'TCS', 'SBIN'];

export interface NewsHealthInput {
  now: number;
  news: unknown;
  sectorNews: unknown;
  workflow?: WorkflowInfo | null;
  requiredSymbols?: string[];
  thresholds?: Partial<HealthThresholds>;
}

export interface NewsHealthReport {
  generatedAt: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  ok: boolean;
  findings: HealthFinding[];
  summary: {
    newsGeneratedAt: string | null;
    newsAgeHours: number | null;
    symbolsWithNews: number | null;
    metaTotalSymbols: number | null;
    metaCheckedSymbols: number | null;
    lastFullRunAt: string | null;
    lastFullRunAgeHours: number | null;
    queries: number | null;
    failedQueries: number | null;
    failedQueryRatio: number | null;
    failedSymbols: number | null;
    sectorNewsGeneratedAt: string | null;
    sectorNewsAgeHours: number | null;
    sectorCount: number | null;
    financeItems: number | null;
    financeWires: number | null;
    requiredMissing: string[];
    xArticles: number | null;
    xSymbols: number | null;
    directFeedsOk: number | null;
    directFeedsFailed: number | null;
    directFetched: number | null;
    distinctSources: number | null;
    workflowConclusion: string | null;
    workflowCreatedAt: string | null;
    workflowUrl: string | null;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

function parseTime(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function hoursAgo(t: number, now: number): number {
  return Math.round(((now - t) / 3_600_000) * 10) / 10;
}

function checkTimestamp(
  findings: HealthFinding[],
  codePrefix: string,
  label: string,
  value: unknown,
  now: number,
  failHours: number,
  warnHours: number,
): { iso: string | null; ageHours: number | null } {
  const t = parseTime(value);
  if (t === null) {
    findings.push({ severity: 'fail', code: `${codePrefix}_missing_timestamp`, message: `${label} generatedAt is missing or invalid` });
    return { iso: null, ageHours: null };
  }
  const age = (now - t) / 3_600_000;
  const iso = new Date(t).toISOString();
  const ageHours = hoursAgo(t, now);
  if (age < -2) {
    findings.push({ severity: 'fail', code: `${codePrefix}_future_timestamp`, message: `${label} generatedAt is in the future (${iso})` });
  } else if (age > failHours) {
    findings.push({
      severity: 'fail',
      code: `${codePrefix}_stale`,
      message: `${label} is stale: generated ${ageHours}h ago (limit ${failHours}h)`,
    });
  } else if (age > warnHours) {
    findings.push({
      severity: 'warn',
      code: `${codePrefix}_aging`,
      message: `${label} is ${ageHours}h old (warn above ${warnHours}h, fail above ${failHours}h)`,
    });
  }
  return { iso, ageHours };
}

function checkQueryFailures(
  findings: HealthFinding[],
  prefix: string,
  queries: number | null,
  failed: number | null,
  thresholds: HealthThresholds,
): number | null {
  if (queries === null || failed === null || queries <= 0) return null;
  const ratio = failed / queries;
  if (ratio > thresholds.maxFailedQueryRatio) {
    findings.push({
      severity: 'fail',
      code: `${prefix}_query_failures`,
      message: `${prefix}: ${failed}/${queries} queries failed (${(ratio * 100).toFixed(1)}%, limit ${(thresholds.maxFailedQueryRatio * 100).toFixed(0)}%)`,
    });
  } else if (ratio > thresholds.warnFailedQueryRatio) {
    findings.push({
      severity: 'warn',
      code: `${prefix}_query_failures_warn`,
      message: `${prefix}: ${failed}/${queries} queries failed (${(ratio * 100).toFixed(1)}%)`,
    });
  }
  return ratio;
}

/**
 * Pure health evaluation over the published artifacts. Exported for the unit
 * tests; the CLI below only handles I/O, report writing and email delivery.
 */
export function evaluateNewsHealth(input: NewsHealthInput): NewsHealthReport {
  const thresholds: HealthThresholds = { ...DEFAULT_THRESHOLDS, ...(input.thresholds ?? {}) };
  const requiredSymbols = input.requiredSymbols ?? DEFAULT_REQUIRED_SYMBOLS;
  const now = input.now;
  const findings: HealthFinding[] = [];

  const news = isRecord(input.news) ? input.news : null;
  let newsGen: { iso: string | null; ageHours: number | null } = { iso: null, ageHours: null };
  let symbolsWithNews: number | null = null;
  let metaTotalSymbols: number | null = null;
  let metaCheckedSymbols: number | null = null;
  let lastFullRunAt: string | null = null;
  let lastFullRunAgeHours: number | null = null;
  let queries: number | null = null;
  let failedQueries: number | null = null;
  let failedQueryRatio: number | null = null;
  let failedSymbols: number | null = null;
  let xArticles: number | null = null;
  let xSymbols: number | null = null;
  let directFeedsOk: number | null = null;
  let directFeedsFailed: number | null = null;
  let directFetched: number | null = null;
  let distinctSources: number | null = null;
  const requiredMissing: string[] = [];

  if (!news) {
    findings.push({ severity: 'fail', code: 'news_missing', message: 'news.json is missing or not an object' });
  } else {
    newsGen = checkTimestamp(findings, 'news', 'news.json', news.generatedAt, now, thresholds.newsStaleHours, thresholds.newsWarnHours);

    const items = isRecord(news.items) ? news.items : null;
    if (!items) {
      findings.push({ severity: 'fail', code: 'news_items_missing', message: 'news.json has no items map' });
    } else {
      symbolsWithNews = Object.keys(items).length;
      if (symbolsWithNews < thresholds.minSymbolsWithNews) {
        findings.push({
          severity: 'fail',
          code: 'news_coverage_low',
          message: `only ${symbolsWithNews} symbols have news (minimum ${thresholds.minSymbolsWithNews})`,
        });
      }
      let xCount = 0;
      let xSymbolCount = 0;
      const sourceSet = new Set<string>();
      for (const rows of Object.values(items)) {
        if (!Array.isArray(rows)) continue;
        let hasX = false;
        for (const row of rows) {
          if (!isRecord(row)) continue;
          if (typeof row.source === 'string' && row.source.trim()) sourceSet.add(row.source.trim());
          if (row.via === 'x') {
            hasX = true;
            xCount += 1;
          }
        }
        if (hasX) xSymbolCount += 1;
      }
      xArticles = xCount;
      xSymbols = xSymbolCount;
      distinctSources = sourceSet.size;
      if (xArticles === 0) {
        findings.push({ severity: 'fail', code: 'x_news_missing', message: 'no X/Twitter posts in the news window' });
      } else if (xSymbolCount < thresholds.minXSymbols) {
        findings.push({
          severity: 'fail',
          code: 'x_coverage_low',
          message: `only ${xSymbolCount} symbols have X/Twitter news (minimum ${thresholds.minXSymbols})`,
        });
      } else if (xSymbolCount < thresholds.minXSymbols * 3) {
        findings.push({
          severity: 'warn',
          code: 'x_coverage_thin',
          message: `X/Twitter news covers ${xSymbolCount} symbols (target ${thresholds.minXSymbols * 3}+)`,
        });
      }
      if (distinctSources < thresholds.minDistinctSources) {
        findings.push({
          severity: 'fail',
          code: 'source_coverage_low',
          message: `only ${distinctSources} distinct news sources (minimum ${thresholds.minDistinctSources})`,
        });
      }
      for (const symbol of requiredSymbols) {
        const rows = items[symbol];
        const fresh =
          Array.isArray(rows) &&
          rows.some((row) => {
            const t = parseTime(isRecord(row) ? row.publishedAt : null);
            return t !== null && now - t <= 7 * 86_400_000;
          });
        if (!fresh) requiredMissing.push(symbol);
      }
      if (requiredMissing.length) {
        findings.push({
          severity: 'fail',
          code: 'required_symbols_missing',
          message: `no fresh (7d) company news for: ${requiredMissing.join(', ')}`,
        });
      }
    }

    const meta = isRecord(news.meta) ? news.meta : null;
    if (!meta) {
      findings.push({
        severity: 'warn',
        code: 'news_meta_missing',
        message: 'news.json has no scrape meta block (run scripts/ci/news.ts to add coverage/failure stats)',
      });
    } else {
      metaTotalSymbols = asNumber(meta.totalSymbols);
      metaCheckedSymbols = asNumber(meta.checkedSymbols);
      queries = asNumber(meta.queries);
      failedQueries = asNumber(meta.failedQueries);
      failedSymbols = asNumber(meta.failedSymbols);
      failedQueryRatio = checkQueryFailures(findings, 'news', queries, failedQueries, thresholds);

      if (metaTotalSymbols === null || metaTotalSymbols < thresholds.minTotalSymbols) {
        findings.push({
          severity: 'fail',
          code: 'news_universe_small',
          message: `scraper universe has ${metaTotalSymbols ?? 'unknown'} symbols (minimum ${thresholds.minTotalSymbols}); full listed-equity universe is expected`,
        });
      }

      const fullT = parseTime(meta.lastFullRunAt);
      if (fullT === null) {
        findings.push({
          severity: 'fail',
          code: 'full_run_missing',
          message: 'no completed full-universe news run recorded (meta.lastFullRunAt missing)',
        });
      } else {
        lastFullRunAt = new Date(fullT).toISOString();
        lastFullRunAgeHours = hoursAgo(fullT, now);
        const fullAge = (now - fullT) / 3_600_000;
        if (fullAge < -2) {
          findings.push({ severity: 'fail', code: 'full_run_future', message: `lastFullRunAt is in the future (${lastFullRunAt})` });
        } else if (fullAge > thresholds.fullRunMaxHours) {
          findings.push({
            severity: 'fail',
            code: 'full_run_stale',
            message: `no full-universe news run in ${lastFullRunAgeHours}h (limit ${thresholds.fullRunMaxHours}h)`,
          });
        } else if (fullAge > thresholds.fullRunMaxHours * 0.75) {
          findings.push({
            severity: 'warn',
            code: 'full_run_aging',
            message: `last full-universe news run was ${lastFullRunAgeHours}h ago`,
          });
        }
      }

      const fetched = asNumber(meta.fetchedArticles);
      if (fetched !== null && fetched <= 0) {
        findings.push({ severity: 'fail', code: 'news_no_articles_fetched', message: 'last run fetched 0 live articles' });
      }
      const xSearchFetched = asNumber(meta.xSearchFetched);
      if (xSearchFetched !== null) {
        if (xSearchFetched <= 0) {
          findings.push({
            severity: 'fail',
            code: 'x_search_empty',
            message: 'X/Twitter public search returned 0 posts in the last run',
          });
        }
      }
      directFeedsOk = asNumber(meta.directFeedsOk);
      directFeedsFailed = asNumber(meta.directFeedsFailed);
      directFetched = asNumber(meta.directFetched);
      if (directFeedsOk !== null) {
        if (directFeedsOk <= 0) {
          findings.push({
            severity: 'fail',
            code: 'direct_feeds_failed',
            message: `all direct publisher feeds failed (${directFeedsFailed ?? '?'} failed)`,
          });
        } else if ((directFeedsFailed ?? 0) > 0) {
          findings.push({
            severity: 'warn',
            code: 'direct_feeds_partial',
            message: `${directFeedsFailed} direct publisher feeds failed (${directFeedsOk} ok)`,
          });
        }
        if ((directFetched ?? 0) <= 0) {
          findings.push({
            severity: 'fail',
            code: 'direct_feeds_empty',
            message: 'direct publisher feeds returned 0 articles',
          });
        }
      }
      if (failedSymbols !== null && failedSymbols > 0 && metaCheckedSymbols) {
        const ratio = failedSymbols / metaCheckedSymbols;
        const sample = Array.isArray(meta.failedSymbolsSample)
          ? meta.failedSymbolsSample.filter((s): s is string => typeof s === 'string').slice(0, 12).join(', ')
          : '';
        const msg = `${failedSymbols} symbols had every query fail${sample ? ` (e.g. ${sample})` : ''}`;
        if (failedSymbols > Math.max(20, metaCheckedSymbols * 0.01)) {
          findings.push({ severity: 'fail', code: 'news_symbol_failures', message: msg });
        } else {
          findings.push({ severity: 'warn', code: 'news_symbol_failures_warn', message: msg });
        }
        if (ratio > thresholds.maxFailedQueryRatio) {
          findings.push({ severity: 'fail', code: 'news_symbol_failure_ratio', message: `${(ratio * 100).toFixed(1)}% of checked symbols failed` });
        }
      }
    }
  }

  const sectorNews = isRecord(input.sectorNews) ? input.sectorNews : null;
  let sectorGen: { iso: string | null; ageHours: number | null } = { iso: null, ageHours: null };
  let sectorCount: number | null = null;
  let financeItems: number | null = null;
  let financeWires: number | null = null;

  if (!sectorNews) {
    findings.push({ severity: 'fail', code: 'sector_news_missing', message: 'sector-news.json is missing or not an object' });
  } else {
    sectorGen = checkTimestamp(
      findings,
      'sector_news',
      'sector-news.json',
      sectorNews.generatedAt,
      now,
      thresholds.sectorStaleHours,
      thresholds.sectorWarnHours,
    );
    const sectors = isRecord(sectorNews.sectors) ? sectorNews.sectors : null;
    if (!sectors) {
      findings.push({ severity: 'fail', code: 'sector_map_missing', message: 'sector-news.json has no sectors map' });
    } else {
      sectorCount = Object.keys(sectors).length;
      if (sectorCount < 10) {
        findings.push({ severity: 'fail', code: 'sector_coverage_low', message: `sector-news.json has only ${sectorCount} sectors` });
      }
      const finance = sectors.Finance;
      const rows = Array.isArray(finance) ? finance : null;
      if (!rows) {
        findings.push({ severity: 'fail', code: 'finance_sector_missing', message: 'sector-news.json has no Finance basket' });
      } else {
        const freshRows = rows.filter((row) => {
          const t = parseTime(isRecord(row) ? row.publishedAt : null);
          return t !== null && now - t <= 7 * 86_400_000;
        });
        financeItems = freshRows.length;
        financeWires = freshRows.filter((row) => isRecord(row) && row.kind === 'sector').length;
        if (financeItems < thresholds.minFinanceItems) {
          findings.push({
            severity: 'fail',
            code: 'finance_sector_empty',
            message: `Finance sector has only ${financeItems} fresh (7d) headlines (minimum ${thresholds.minFinanceItems})`,
          });
        }
        if (financeWires < thresholds.minFinanceWires) {
          findings.push({
            severity: 'fail',
            code: 'finance_wires_missing',
            message: `Finance sector has ${financeWires} regulator/policy wire items (minimum ${thresholds.minFinanceWires})`,
          });
        } else if (financeWires < 5) {
          findings.push({
            severity: 'warn',
            code: 'finance_wires_low',
            message: `Finance sector has only ${financeWires} regulator/policy wire items`,
          });
        }
      }
    }
    const meta = isRecord(sectorNews.meta) ? sectorNews.meta : null;
    if (meta) {
      checkQueryFailures(
        findings,
        'sector_news',
        asNumber(meta.wireQueries),
        asNumber(meta.wireFailedQueries),
        thresholds,
      );
    }
  }

  let workflowConclusion: string | null = null;
  let workflowCreatedAt: string | null = null;
  let workflowUrl: string | null = null;
  if (input.workflow) {
    const run = input.workflow.latestCompleted;
    if (!run) {
      findings.push({
        severity: 'warn',
        code: 'workflow_run_unavailable',
        message: 'could not read the latest scheduled automation workflow run',
      });
    } else {
      workflowConclusion = typeof run.conclusion === 'string' ? run.conclusion : null;
      workflowCreatedAt = typeof run.created_at === 'string' ? run.created_at : null;
      workflowUrl = typeof run.html_url === 'string' ? run.html_url : null;
      if (workflowConclusion !== 'success') {
        findings.push({
          severity: 'fail',
          code: 'workflow_not_success',
          message: `latest completed scheduled automation run is ${workflowConclusion ?? 'unknown'}${workflowCreatedAt ? ` (${workflowCreatedAt})` : ''}${workflowUrl ? ` — ${workflowUrl}` : ''}`,
        });
      }
      const runT = parseTime(run.created_at);
      if (runT !== null) {
        const age = (now - runT) / 3_600_000;
        if (age > thresholds.workflowMaxHours) {
          findings.push({
            severity: 'fail',
            code: 'workflow_stale',
            message: `no scheduled automation run completed in ${hoursAgo(runT, now)}h (limit ${thresholds.workflowMaxHours}h)`,
          });
        }
      }
    }
  }

  const failed = findings.filter((f) => f.severity === 'fail').length;
  const warned = findings.filter((f) => f.severity === 'warn').length;
  const status: NewsHealthReport['status'] = failed > 0 ? 'FAIL' : warned > 0 ? 'WARN' : 'PASS';

  return {
    generatedAt: new Date(now).toISOString(),
    status,
    ok: status !== 'FAIL',
    findings,
    summary: {
      newsGeneratedAt: newsGen.iso,
      newsAgeHours: newsGen.ageHours,
      symbolsWithNews,
      metaTotalSymbols,
      metaCheckedSymbols,
      lastFullRunAt,
      lastFullRunAgeHours,
      queries,
      failedQueries,
      failedQueryRatio,
      failedSymbols,
      sectorNewsGeneratedAt: sectorGen.iso,
      sectorNewsAgeHours: sectorGen.ageHours,
      sectorCount,
      financeItems,
      financeWires,
      requiredMissing,
      xArticles,
      xSymbols,
      directFeedsOk,
      directFeedsFailed,
      directFetched,
      distinctSources,
      workflowConclusion,
      workflowCreatedAt,
      workflowUrl,
    },
  };
}

function renderMarkdown(report: NewsHealthReport, repo: string): string {
  const s = report.summary;
  const lines: string[] = [];
  lines.push(`# News scraper health — ${report.status}`);
  lines.push('');
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`Repository: \`${repo}\` (branch \`${BRANCH}\`)`);
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('|---|---|');
  lines.push(`| news.json generated | ${s.newsGeneratedAt ?? 'missing'} (${s.newsAgeHours ?? '?'}h ago) |`);
  lines.push(`| symbols with news | ${s.symbolsWithNews ?? '?'} |`);
  lines.push(`| scraper universe / last batch | ${s.metaTotalSymbols ?? '?'} / ${s.metaCheckedSymbols ?? '?'} |`);
  lines.push(`| last full-universe run | ${s.lastFullRunAt ?? 'missing'} (${s.lastFullRunAgeHours ?? '?'}h ago) |`);
  lines.push(`| Google News queries / failed | ${s.queries ?? '?'} / ${s.failedQueries ?? '?'}${s.failedQueryRatio !== null ? ` (${(s.failedQueryRatio * 100).toFixed(1)}%)` : ''} |`);
  lines.push(`| failed symbols | ${s.failedSymbols ?? '?'} |`);
  lines.push(`| X/Twitter items / symbols | ${s.xArticles ?? '?'} / ${s.xSymbols ?? '?'} |`);
  lines.push(`| direct feeds ok / failed / articles | ${s.directFeedsOk ?? '?'} / ${s.directFeedsFailed ?? '?'} / ${s.directFetched ?? '?'} |`);
  lines.push(`| distinct news sources | ${s.distinctSources ?? '?'} |`);
  lines.push(`| sector-news.json generated | ${s.sectorNewsGeneratedAt ?? 'missing'} (${s.sectorNewsAgeHours ?? '?'}h ago) |`);
  lines.push(`| sectors / Finance items / wires | ${s.sectorCount ?? '?'} / ${s.financeItems ?? '?'} / ${s.financeWires ?? '?'} |`);
  lines.push(`| missing required symbols | ${s.requiredMissing.length ? s.requiredMissing.join(', ') : 'none'} |`);
  lines.push(`| latest scheduled workflow | ${s.workflowConclusion ?? 'not checked'}${s.workflowCreatedAt ? ` at ${s.workflowCreatedAt}` : ''}${s.workflowUrl ? ` — ${s.workflowUrl}` : ''} |`);
  lines.push('');
  lines.push('## Findings');
  if (!report.findings.length) {
    lines.push('None — news scraping is running normally.');
  } else {
    for (const f of report.findings) {
      lines.push(`- **${f.severity.toUpperCase()}** \`${f.code}\`: ${f.message}`);
    }
  }
  lines.push('');
  lines.push('Artifacts checked:');
  lines.push(`- https://raw.githubusercontent.com/${repo}/${BRANCH}/frontend/public/news.json`);
  lines.push(`- https://raw.githubusercontent.com/${repo}/${BRANCH}/frontend/public/sector-news.json`);
  lines.push(`- https://github.com/${repo}/actions/workflows/news-scrape.yml`);
  lines.push('');
  return lines.join('\n');
}

function renderHtml(report: NewsHealthReport, markdown: string): string {
  const color = report.status === 'PASS' ? '#137333' : report.status === 'WARN' ? '#b06000' : '#b3261e';
  const findings = report.findings.length
    ? `<ul>${report.findings
        .map(
          (f) =>
            `<li><strong style="color:${f.severity === 'fail' ? '#b3261e' : '#b06000'}">${f.severity.toUpperCase()}</strong> <code>${f.code}</code> — ${escapeHtml(f.message)}</li>`,
        )
        .join('')}</ul>`
    : '<p>None — news scraping is running normally.</p>';
  return `<!doctype html><html><head><meta charset="utf-8"><title>News scraper health — ${report.status}</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#14181f;line-height:1.45}code{background:#f0f0f0;padding:1px 4px;border-radius:3px}</style>
</head><body><h1>News scraper health — <span style="color:${color}">${report.status}</span></h1>
<p>Generated: ${report.generatedAt}</p><h2>Findings</h2>${findings}
<h2>Summary</h2><pre>${escapeHtml(markdown)}</pre></body></html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function loadArtifact(name: string, root?: string): Promise<unknown> {
  if (root) {
    const path = join(root, name);
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as unknown;
    } catch {
      return null;
    }
  }
  try {
    const res = await fetch(`${REMOTE_BASE}/${name}`, {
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
      `https://api.github.com/repos/${repo}/actions/workflows/news-scrape.yml/runs?event=schedule&per_page=15`,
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
    const data = (await res.json()) as {
      workflow_runs?: Array<Record<string, unknown>>;
    };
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
        event: typeof completed.event === 'string' ? completed.event : null,
      },
    };
  } catch {
    return null;
  }
}

async function sendAlertEmail(report: NewsHealthReport, markdown: string, html: string): Promise<void> {
  if (process.env.NEWS_HEALTH_EMAIL === '0') {
    console.log('news-health: email disabled (NEWS_HEALTH_EMAIL=0)');
    return;
  }
  const format = (v: string | undefined) => (v ?? '').trim();
  const user = format(process.env.SMTP_USER);
  const pass = format(process.env.SMTP_PASS).replace(/\s+/g, '');
  const to = format(process.env.REPORT_TO);
  const host = format(process.env.SMTP_HOST) || 'smtp.gmail.com';
  const port = Number(format(process.env.SMTP_PORT) || '587');
  const from = format(process.env.SMTP_FROM) || user;
  if (!user || !pass || !to) {
    console.error('news-health: alert email NOT configured — set SMTP_USER, SMTP_PASS and REPORT_TO secrets');
    return;
  }
  const nodemailer = (await import('nodemailer')).default;
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  const failed = report.findings.filter((f) => f.severity === 'fail').length;
  const subject = `[TradeAlgo ALERT] News scraper ${report.status} — ${failed} failure${failed === 1 ? '' : 's'} (${report.generatedAt.slice(0, 10)})`;
  await transport.sendMail({
    from,
    to,
    subject,
    text: markdown,
    html,
    attachments: [
      { filename: 'news-health.md', content: markdown, contentType: 'text/markdown' },
      { filename: 'news-health.json', content: JSON.stringify(report, null, 2), contentType: 'application/json' },
    ],
  });
  console.log(`news-health: alert sent to ${to} via ${host}:${port}`);
}

/**
 * GitHub issue alert fallback (also reaches the owner's inbox via GitHub
 * notifications when SMTP secrets are not configured). Keeps one stable open
 * issue, updates it with a reminder if the failure persists, and closes it
 * automatically when scraping recovers.
 */
async function syncGithubIssue(report: NewsHealthReport, markdown: string): Promise<void> {
  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = (process.env.GITHUB_REPOSITORY || DEFAULT_REPO).trim();
  if (!token || !repo) return;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': UA,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
  const title = '[news-scraper] Health check FAILED';
  const listRes = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=100`, { headers });
  if (!listRes.ok) return;
  const issues = (await listRes.json()) as Array<{ number: number; title: string; updated_at?: string; pull_request?: unknown }>;
  const existing = issues.find((issue) => issue.title === title && !issue.pull_request);
  const runUrl =
    process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : '';
  const body = `${markdown}${runUrl ? `\nWorkflow run: ${runUrl}\n` : ''}`;
  if (!report.ok) {
    if (!existing) {
      const createRes = await fetch(`https://api.github.com/repos/${repo}/issues`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title, body }),
      });
      if (createRes.ok) console.log('news-health: opened GitHub issue alert');
      return;
    }
    const updatedAt = Date.parse(existing.updated_at ?? '');
    const staleFor = Number.isFinite(updatedAt) ? Date.now() - updatedAt : Infinity;
    if (staleFor > 6 * 3_600_000) {
      const commentRes = await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}/comments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ body }),
      });
      if (commentRes.ok) console.log(`news-health: reminded on GitHub issue #${existing.number}`);
    }
    return;
  }
  if (existing) {
    await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}/comments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ body: `News scraping recovered (${report.status}).\n\n${body}` }),
    });
    await fetch(`https://api.github.com/repos/${repo}/issues/${existing.number}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ state: 'closed' }),
    });
    console.log(`news-health: closed recovered GitHub issue #${existing.number}`);
  }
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
  if (args.noEmail) process.env.NEWS_HEALTH_EMAIL = '0';
  const [news, sectorNews, workflow] = await Promise.all([
    loadArtifact('news.json', args.root),
    loadArtifact('sector-news.json', args.root),
    args.noWorkflow ? Promise.resolve(null) : fetchLatestWorkflow(repo),
  ]);
  const requiredSymbols = (process.env.NEWS_REQUIRED_SYMBOLS ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const report = evaluateNewsHealth({
    now: Date.now(),
    news,
    sectorNews,
    workflow,
    ...(requiredSymbols.length ? { requiredSymbols } : {}),
  });
  const markdown = renderMarkdown(report, repo);
  const html = renderHtml(report, markdown);

  mkdirSync(join(process.cwd(), 'reports'), { recursive: true });
  writeFileSync(join(process.cwd(), 'reports', 'news-health.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(process.cwd(), 'reports', 'news-health.md'), markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
    } catch {
      // best-effort summary
    }
  }
  console.log(markdown);

  try {
    await syncGithubIssue(report, markdown);
  } catch (err) {
    console.error(`news-health: GitHub issue alert failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!report.ok) {
    try {
      await sendAlertEmail(report, markdown, html);
    } catch (err) {
      console.error(`news-health: failed to send alert email: ${err instanceof Error ? err.message : String(err)}`);
    }
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error('news-health failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
