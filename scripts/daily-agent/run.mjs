#!/usr/bin/env node
/**
 * TradeAlgo Daily Agent — the end-to-end daily tester.
 *
 * Runs, in order:
 *   1. Repo checks: UI-smell scan (advisory), ESLint, typecheck, unit tests,
 *      local artifact validation.
 *   2. Browser + data checks (Playwright, e2e/): every route, stock pages
 *      and tabs, user flows (search/watchlist/learn/login), every published
 *      JSON artifact (via scripts/ci/validate-artifacts.ts) with freshness,
 *      cross-artifact logic checks, and every /api/* relay.
 *   3. Report: reports/daily/<IST-date>/report.html + summary.md + report.json,
 *      with failure screenshots copied alongside.
 *   4. Email: HTML + Markdown summary via SMTP (Gmail App Password secrets)
 *      when SMTP_USER/SMTP_PASS/REPORT_TO are set; otherwise the report files
 *      are the record and the skip is noted in the report.
 *
 * Usage:
 *   npm run daily:test                      # everything, against production
 *   SITE_URL=http://127.0.0.1:5173 npm run daily:test   # local preview
 *   DAILY_ONLY=e2e npm run daily:test       # browser/data checks only
 *   DAILY_SKIP_E2E=1 npm run daily:test     # repo checks only
 *
 * Exit code: 1 when any step FAILs, 0 otherwise (warnings do not fail).
 * See docs/devops/DAILY-AGENT.md for secret setup and scheduling.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  copyFileSync,
  writeFileSync,
  readdirSync,
  unlinkSync,
} from 'node:fs';
import { basename, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PROD_URL = 'https://frontend-amantiwari201608gmailcoms-projects.vercel.app';
const SITE_URL = (process.env.SITE_URL ?? PROD_URL).replace(/\/$/, '');
const ONLY = process.env.DAILY_ONLY ?? '';
const SKIP_REPO = ONLY === 'e2e' || process.env.DAILY_SKIP_REPO === '1';
const SKIP_E2E = ONLY === 'repo' || process.env.DAILY_SKIP_E2E === '1';

function istDate(now = new Date()) {
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

const DATE = istDate();
const OUT_DIR = join(ROOT, 'reports', 'daily', DATE);
const LOGS_DIR = join(OUT_DIR, 'logs');
const SHOTS_DIR = join(OUT_DIR, 'screenshots');
mkdirSync(LOGS_DIR, { recursive: true });
mkdirSync(SHOTS_DIR, { recursive: true });

const startedAt = Date.now();
const steps = [];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function quote(arg) {
  return /[\s"&|<>^]/.test(arg) ? `"${String(arg).replaceAll('"', '\\"')}"` : String(arg);
}

function recordStep(step) {
  steps.push(step);
  const mark = step.status === 'pass' ? 'OK  ' : step.status === 'warn' ? 'WARN' : 'FAIL';
  console.log(`[${mark}] ${step.label} — ${step.detail}`);
  return step;
}

/**
 * Run a shell command, tee full output to a per-step log file, keep a tail
 * for the report. `parse` may downgrade a passing step to warn (e.g. lint
 * warnings) but never upgrade a failure.
 */
function runCommand({ id, label, category, command, args = [], timeoutMs = 600_000, env = {}, parse }) {
  const t0 = Date.now();
  const shellLine = [command, ...args].map(quote).join(' ');
  console.log(`\n$ ${shellLine}`);
  const result = spawnSync(shellLine, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    shell: true,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const logFile = join(LOGS_DIR, `${id}.log`);
  writeFileSync(logFile, output);
  const durationMs = Date.now() - t0;
  const exitCode = result.status ?? -1;
  let status = exitCode === 0 ? 'pass' : 'fail';
  let detail = exitCode === 0 ? 'passed' : `exit ${exitCode}${result.error ? ` (${result.error.message})` : ''}`;
  if (parse) {
    const parsed = parse(output, exitCode, result);
    if (parsed?.detail) detail = parsed.detail;
    if (parsed?.status && exitCode === 0) status = parsed.status;
    if (parsed?.extra) {
      return recordStep({ id, label, category, status, detail, durationMs, exitCode: status === 'fail' ? exitCode : status === 'warn' ? 0 : exitCode, outputTail: output.slice(-4_000), logFile: relative(ROOT, logFile), ...parsed.extra });
    }
  }
  return recordStep({
    id,
    label,
    category,
    status,
    detail,
    durationMs,
    exitCode,
    outputTail: output.slice(-4_000),
    logFile: relative(ROOT, logFile),
  });
}

function npmCmd(scriptArgs) {
  return { command: 'npm', args: scriptArgs };
}

function runRepoChecks() {
  runCommand({
    id: 'ui-smells',
    label: 'UI smell scan (npm run ui:smells)',
    category: 'UI standards',
    command: process.execPath,
    args: [join(ROOT, 'scripts', 'ci', 'ui-smells.mjs')],
    timeoutMs: 180_000,
    parse: (output) => {
      const m = output.match(/(\d+) hits across (\d+) files/);
      if (!m) return { detail: 'scan ran (could not parse summary)' };
      const hits = Number(m[1]);
      return {
        status: hits > 0 ? 'warn' : 'pass',
        detail: `${hits} advisory hits in ${m[2]} files (emoji/arrows/gradients/marketing copy)`,
        extra: { hits },
      };
    },
  });

  runCommand({
    id: 'lint',
    label: 'Lint (npm run lint)',
    category: 'Code quality',
    timeoutMs: 600_000,
    ...npmCmd(['run', 'lint']),
    parse: (output) => {
      const m = output.match(/(\d+) problems? \((\d+) errors?, (\d+) warnings?\)/);
      if (!m) return undefined;
      const errors = Number(m[2]);
      const warnings = Number(m[3]);
      return {
        status: warnings > 0 && errors === 0 ? 'warn' : 'pass',
        detail: `${errors} errors, ${warnings} warnings`,
        extra: { errors, warnings },
      };
    },
  });

  runCommand({
    id: 'typecheck',
    label: 'Typecheck (npm run typecheck:all)',
    category: 'Code quality',
    timeoutMs: 900_000,
    ...npmCmd(['run', 'typecheck:all']),
  });

  runCommand({
    id: 'unit-tests',
    label: 'Unit tests (npm test)',
    category: 'Logic',
    timeoutMs: 900_000,
    ...npmCmd(['test']),
    parse: (output) => {
      const m = output.match(/# pass (\d+)\s*\n# fail (\d+)/);
      if (!m) return undefined;
      return { detail: `${m[1]} passed, ${m[2]} failed`, extra: { passed: Number(m[1]), failed: Number(m[2]) } };
    },
  });

  const localReport = join(OUT_DIR, 'artifact-validation-local.json');
  // Validate the published automation-data artifacts when the workflow
  // checked them out; main's tracked frontend/public copies are intentionally
  // stale and do not carry the full shareholding book, so cross-artifact
  // ownership checks only make sense against published data.
  const publishedRoot = join(ROOT, 'published', 'frontend', 'public');
  const hasPublished = existsSync(join(publishedRoot, 'analysis.json'));
  runCommand({
    id: 'artifacts-local',
    label: hasPublished
      ? 'Published artifact validation (scripts/ci/validate-artifacts.ts)'
      : 'Local artifact validation (scripts/ci/validate-artifacts.ts)',
    category: 'Data',
    command: process.execPath,
    args: [
      join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
      join(ROOT, 'scripts', 'ci', 'validate-artifacts.ts'),
      '--report',
      localReport,
      ...(hasPublished ? ['--root', publishedRoot] : ['--skip-ownership']),
    ],
    timeoutMs: 300_000,
    parse: () => {
      if (!existsSync(localReport)) return undefined;
      try {
        const report = JSON.parse(readFileSync(localReport, 'utf8'));
        return {
          status: report.errors > 0 ? 'fail' : report.warnings > 0 ? 'warn' : 'pass',
          detail: `${report.errors} errors, ${report.warnings} warnings across ${report.files?.length ?? '?'} artifacts`,
          extra: { errors: report.errors, warnings: report.warnings },
        };
      } catch {
        return undefined;
      }
    },
  });
}

function categoryForPlaywrightTest(test) {
  const file = test.file ?? '';
  if (file.includes('api-data')) return 'Data & logic';
  return 'Browser & UI';
}

function runPlaywright() {
  const resultsJson = join(OUT_DIR, 'playwright-results.json');
  // A same-day rerun must never read yesterday's/earlier results file.
  try {
    unlinkSync(resultsJson);
  } catch {
    // did not exist — fine
  }
  const step = runCommand({
    id: 'e2e',
    label: `Browser + data + logic checks (Playwright, ${SITE_URL})`,
    category: 'Browser & UI',
    command: 'npx',
    args: ['playwright', 'test', '-c', 'e2e/playwright.config.ts', '--reporter=./e2e/results-reporter.ts'],
    timeoutMs: 35 * 60_000,
    env: { SITE_URL, DAILY_RESULTS_JSON: resultsJson },
  });

  let pw = null;
  if (existsSync(resultsJson)) {
    try {
      pw = JSON.parse(readFileSync(resultsJson, 'utf8'));
    } catch {
      pw = null;
    }
  }
  // Copy every test's screenshots (passing route/stock pages included) into
  // the report gallery; failures reuse the same files.
  if (pw) {
    for (const t of pw.tests) copyScreenshots(t);
  }
  const dailyShots = join(ROOT, 'test-results', 'daily-shots');
  if (existsSync(dailyShots)) {
    for (const file of readdirSync(dailyShots)) {
      try {
        copyFileSync(join(dailyShots, file), join(SHOTS_DIR, file));
      } catch {
        // best-effort gallery copy
      }
    }
  }
  step.playwright = pw
    ? {
        stats: pw.stats,
        durationMs: pw.durationMs,
        failures: pw.tests
          .filter((t) => t.status === 'failed' || t.status === 'timedOut')
          .map((t) => ({
            title: t.title,
            file: basename(t.file ?? ''),
            category: categoryForPlaywrightTest(t),
            project: t.project,
            errors: (t.errors ?? []).slice(0, 2),
            screenshots: copyScreenshots(t),
          })),
        warnings: pw.tests.flatMap((t) =>
          (t.annotations ?? [])
            .filter((a) => a.type === 'warning')
            .map((a) => ({ title: t.title, file: basename(t.file ?? ''), category: categoryForPlaywrightTest(t), message: a.description })),
        ),
      }
    : null;

  if (pw && pw.stats.total > 0) {
    step.detail = `${pw.stats.passed} passed, ${pw.stats.failed} failed, ${pw.stats.skipped} skipped (${Math.round(pw.durationMs / 1000)}s)`;
    step.status = pw.stats.failed > 0 ? 'fail' : 'pass';
  } else if (pw) {
    // Zero tests ran: a load/startup error, never a pass.
    step.detail = 'Playwright ran 0 tests (load/startup error?) — see logs/e2e.log';
    step.status = 'fail';
    step.playwright = { stats: pw.stats, durationMs: pw.durationMs, failures: [], warnings: [] };
  } else if (step.status === 'pass') {
    step.detail = 'Playwright exited 0 but produced no results JSON';
    step.status = 'warn';
  }
  return step;
}

function copyScreenshots(test) {
  const copied = [];
  for (const att of test.attachments ?? []) {
    if (!att.path || !existsSync(att.path)) continue;
    const isPng = att.path.toLowerCase().endsWith('.png');
    const isJpeg = att.contentType === 'image/jpeg' || att.path.toLowerCase().endsWith('.jpg');
    if (!isPng && !isJpeg) continue;
    const safe = `${test.title.replace(/[^a-z0-9]+/gi, '-').slice(0, 80)}-${basename(att.path)}`;
    const dest = join(SHOTS_DIR, safe);
    try {
      copyFileSync(att.path, dest);
      copied.push(`screenshots/${safe}`);
    } catch {
      // screenshot copy is best-effort; the Playwright trace remains in test-results/
    }
  }
  return copied;
}

function computeVerdict() {
  const hasFail = steps.some((s) => s.status === 'fail');
  const hasWarn = steps.some((s) => s.status === 'warn');
  return hasFail ? 'FAIL' : hasWarn ? 'PASS WITH WARNINGS' : 'PASS';
}

function collectFailures() {
  const failures = [];
  for (const step of steps) {
    if (step.status !== 'fail') continue;
    if (step.playwright?.failures?.length) {
      for (const f of step.playwright.failures) {
        failures.push({ category: f.category, title: f.title, detail: (f.errors?.[0] ?? '').split('\n').slice(0, 40).join('\n'), screenshots: f.screenshots });
      }
    } else {
      failures.push({ category: step.category, title: step.label, detail: step.detail, screenshots: [] });
    }
  }
  return failures;
}

function collectWarnings() {
  // Dedupe identical messages across pages/projects (e.g. the same optional
  // endpoint warning on 20 pages): one row, with an occurrence count.
  const byDetail = new Map();
  const push = (category, title, detail) => {
    const key = `${category}::${detail}`;
    const existing = byDetail.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      byDetail.set(key, { category, title, detail, count: 1 });
    }
  };
  for (const step of steps) {
    if (step.status === 'warn') {
      push(step.category, step.label, step.detail);
    }
    if (step.playwright?.warnings?.length) {
      for (const w of step.playwright.warnings) {
        push(w.category, w.title, w.message);
      }
    }
  }
  return [...byDetail.values()].map((w) => ({
    ...w,
    detail: w.count > 1 ? `${w.detail} (seen ${w.count}×)` : w.detail,
  }));
}

function allScreenshots() {
  if (!existsSync(SHOTS_DIR)) return [];
  return readdirSync(SHOTS_DIR)
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .sort();
}

function buildReport() {
  const failures = collectFailures();
  const warnings = collectWarnings();
  const pwStep = steps.find((s) => s.id === 'e2e');
  return {
    generatedAt: new Date().toISOString(),
    dateIST: DATE,
    siteUrl: SITE_URL,
    verdict: computeVerdict(),
    durationMs: Date.now() - startedAt,
    counts: {
      steps: steps.length,
      failedSteps: steps.filter((s) => s.status === 'fail').length,
      warnedSteps: steps.filter((s) => s.status === 'warn').length,
      playwright: pwStep?.playwright?.stats ?? null,
      failures: failures.length,
      warnings: warnings.length,
    },
    steps: steps.map(({ outputTail: _omit, ...rest }) => rest),
    failures,
    warnings: warnings.slice(0, 300),
    screenshots: allScreenshots(),
  };
}

function renderSummaryMd(report) {
  const lines = [];
  lines.push(`# TradeAlgo Daily Agent — ${report.dateIST} (IST)`);
  lines.push('');
  lines.push(`**Verdict: ${report.verdict}** · Site: ${report.siteUrl} · Generated: ${report.generatedAt}`);
  lines.push(`Checks: ${report.counts.steps} steps · Playwright ${report.counts.playwright ? `${report.counts.playwright.passed} passed / ${report.counts.playwright.failed} failed / ${report.counts.playwright.skipped} skipped` : 'not run'} · Failures: ${report.counts.failures} · Warnings: ${report.counts.warnings}`);
  lines.push('');
  lines.push('## Steps');
  lines.push('| Status | Check | Category | Detail |');
  lines.push('| --- | --- | --- | --- |');
  for (const s of report.steps) {
    lines.push(`| ${s.status.toUpperCase()} | ${s.label} | ${s.category} | ${String(s.detail).replaceAll('|', '/')} |`);
  }
  lines.push('');
  lines.push(`## Failures (${report.failures.length})`);
  if (!report.failures.length) lines.push('None.');
  for (const f of report.failures) {
    lines.push(`- **${f.title}** (${f.category})`);
    const detailLines = String(f.detail ?? '').split('\n').filter(Boolean);
    for (const line of detailLines.slice(0, 14)) {
      lines.push(`  - ${line.slice(0, 240)}`);
    }
    if (detailLines.length > 14) lines.push(`  - … and ${detailLines.length - 14} more lines in report.html`);
    for (const shot of f.screenshots ?? []) lines.push(`  - screenshot: ${shot}`);
  }
  lines.push('');
  lines.push(`## Warnings (${report.warnings.length})`);
  if (!report.warnings.length) lines.push('None.');
  for (const w of report.warnings.slice(0, 80)) {
    lines.push(`- ${w.title} (${w.category}): ${String(w.detail).slice(0, 260)}`);
  }
  if (report.warnings.length > 80) lines.push(`- … ${report.warnings.length - 80} more in report.html`);
  lines.push('');
  lines.push('Full report (HTML, screenshots, logs): `reports/daily/' + report.dateIST + '/` in the workflow artifact.');
  return lines.join('\n') + '\n';
}

function renderHtml(report, summaryMd) {
  const verdictColor = report.verdict === 'PASS' ? '#137333' : report.verdict.startsWith('PASS') ? '#b06000' : '#b3261e';
  const stepRows = report.steps
    .map(
      (s) => `<tr><td class="st-${s.status}">${escapeHtml(s.status.toUpperCase())}</td><td>${escapeHtml(s.label)}</td><td>${escapeHtml(s.category)}</td><td>${escapeHtml(s.detail)}</td><td>${Math.round((s.durationMs ?? 0) / 1000)}s</td></tr>`,
    )
    .join('\n');
  const failureBlocks = report.failures
    .map(
      (f) => `<details open><summary><strong>${escapeHtml(f.title)}</strong> <span class="cat">${escapeHtml(f.category)}</span></summary><pre>${escapeHtml(f.detail).slice(0, 3000)}</pre>${(f.screenshots ?? []).map((src) => `<img class="shot" src="${escapeHtml(src)}" alt="failure screenshot" loading="lazy">`).join('')}</details>`,
    )
    .join('\n');
  const warningRows = report.warnings
    .map((w) => `<li><strong>${escapeHtml(w.title)}</strong> <span class="cat">${escapeHtml(w.category)}</span> — ${escapeHtml(w.detail)}</li>`)
    .join('\n');
  const gallery = report.screenshots
    .map((src) => `<figure><img class="shot" src="screenshots/${escapeHtml(src)}" alt="${escapeHtml(src)}" loading="lazy"><figcaption>${escapeHtml(src)}</figcaption></figure>`)
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>TradeAlgo Daily Agent — ${escapeHtml(report.dateIST)}</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;margin:24px;color:#14181f;background:#fff;line-height:1.45}
h1{font-size:22px} h2{font-size:16px;margin-top:28px}
.verdict{display:inline-block;color:#fff;background:${verdictColor};padding:6px 14px;border-radius:999px;font-weight:700}
.meta{color:#555;font-size:13px;margin:8px 0 0}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top}
.st-pass{color:#137333;font-weight:700}.st-warn{color:#b06000;font-weight:700}.st-fail{color:#b3261e;font-weight:700}
.cat{color:#666;font-size:12px} pre{background:#f7f7f7;padding:10px;overflow:auto;font-size:12px;white-space:pre-wrap}
details{border:1px solid #ddd;border-radius:6px;padding:10px;margin:10px 0} summary{cursor:pointer}
img.shot{max-width:100%;border:1px solid #ddd;margin-top:10px} figure{margin:0 0 18px} figcaption{font-size:11px;color:#666;word-break:break-all}
code{background:#f0f0f0;padding:1px 4px;border-radius:3px}
</style>
</head>
<body>
<h1>TradeAlgo Daily Agent — ${escapeHtml(report.dateIST)}</h1>
<div class="verdict">${escapeHtml(report.verdict)}</div>
<p class="meta">Site: <code>${escapeHtml(report.siteUrl)}</code> · Generated: ${escapeHtml(report.generatedAt)} · Duration: ${Math.round(report.durationMs / 1000)}s<br>
Failures: ${report.counts.failures} · Warnings: ${report.counts.warnings} · Playwright: ${report.counts.playwright ? `${report.counts.playwright.passed} passed / ${report.counts.playwright.failed} failed / ${report.counts.playwright.skipped} skipped` : 'not run'}</p>
<h2>Checks run</h2>
<table><thead><tr><th>Status</th><th>Check</th><th>Category</th><th>Detail</th><th>Time</th></tr></thead><tbody>
${stepRows}
</tbody></table>
<h2>Failures (${report.failures.length})</h2>
${report.failures.length ? failureBlocks : '<p>None.</p>'}
<h2>Warnings (${report.warnings.length})</h2>
<ul>${warningRows || '<li>None.</li>'}</ul>
<h2>Page screenshots (${report.screenshots.length})</h2>
${gallery || '<p>None captured.</p>'}
<h2>Summary (Markdown)</h2>
<pre>${escapeHtml(summaryMd)}</pre>
</body>
</html>
`;
}

function writeReports(report) {
  const summaryMd = renderSummaryMd(report);
  const html = renderHtml(report, summaryMd);
  writeFileSync(join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(OUT_DIR, 'summary.md'), summaryMd);
  writeFileSync(join(OUT_DIR, 'report.html'), html);
  return { summaryMd, html };
}

async function sendEmail(report, summaryMd, html) {
  const format = (v) => (v ?? '').trim();
  const user = format(process.env.SMTP_USER);
  const pass = format(process.env.SMTP_PASS).replace(/\s+/g, '');
  const to = format(process.env.REPORT_TO);
  const host = format(process.env.SMTP_HOST) || 'smtp.gmail.com';
  const port = Number(format(process.env.SMTP_PORT) || '587');
  const from = format(process.env.SMTP_FROM) || user;

  if (!user || !pass || !to) {
    return recordStep({
      id: 'email',
      label: 'Email delivery',
      category: 'Reporting',
      status: 'warn',
      detail: 'Not configured — set SMTP_USER, SMTP_PASS (Gmail App Password) and REPORT_TO secrets. Preview: reports/daily/' + DATE + '/report.html',
      durationMs: 0,
      exitCode: 0,
    });
  }

  const t0 = Date.now();
  try {
    const nodemailer = (await import('nodemailer')).default;
    const transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
    const subject = `[TradeAlgo Daily Agent] ${report.verdict} — ${DATE} (${report.counts.failures} failures, ${report.counts.warnings} warnings)`;
    await transport.sendMail({
      from,
      to,
      subject,
      text: `${summaryMd}\n---\nAttach: report.html (full report with screenshots). Logs in the GitHub workflow artifact.\n`,
      html,
      attachments: [
        { filename: 'report.html', content: html, contentType: 'text/html' },
        { filename: 'summary.md', content: summaryMd, contentType: 'text/markdown' },
      ],
    });
    return recordStep({
      id: 'email',
      label: 'Email delivery',
      category: 'Reporting',
      status: 'pass',
      detail: `Sent to ${to} via ${host}:${port}`,
      durationMs: Date.now() - t0,
      exitCode: 0,
    });
  } catch (err) {
    return recordStep({
      id: 'email',
      label: 'Email delivery',
      category: 'Reporting',
      status: 'fail',
      detail: `SMTP failed (${host}:${port} as ${user}): ${err instanceof Error ? err.message : String(err)}`,
      durationMs: Date.now() - t0,
      exitCode: 1,
    });
  }
}

async function main() {
  console.log(`TradeAlgo Daily Agent — ${DATE} IST — target ${SITE_URL}`);
  console.log(`Report dir: ${relative(ROOT, OUT_DIR)}`);

  if (!SKIP_REPO) runRepoChecks();
  else console.log('\n[SKIP] repo checks (DAILY_SKIP_REPO / DAILY_ONLY=e2e)');

  if (!SKIP_E2E) runPlaywright();
  else console.log('\n[SKIP] Playwright checks (DAILY_SKIP_E2E)');

  // First render (without the email step row) so the email carries the report;
  // then record delivery and write the final files including that row.
  const preReport = buildReport();
  const { summaryMd, html } = writeReports(preReport);
  await sendEmail(preReport, summaryMd, html);

  const report = buildReport();
  const final = writeReports(report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      const { appendFileSync } = await import('node:fs');
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, final.summaryMd);
    } catch {
      // summary append is best-effort
    }
  }

  console.log(`\nVerdict: ${report.verdict} — ${report.counts.failures} failures, ${report.counts.warnings} warnings`);
  console.log(`Report: ${join(relative(ROOT, OUT_DIR), 'report.html')}`);
  process.exit(report.verdict === 'FAIL' ? 1 : 0);
}

main().catch((err) => {
  console.error('Daily agent crashed:', err);
  try {
    const crashReport = {
      generatedAt: new Date().toISOString(),
      dateIST: DATE,
      siteUrl: SITE_URL,
      verdict: 'FAIL',
      error: err instanceof Error ? err.message : String(err),
      steps,
    };
    writeFileSync(join(OUT_DIR, 'crash.json'), JSON.stringify(crashReport, null, 2));
  } catch {
    // nothing else to do
  }
  process.exit(2);
});
