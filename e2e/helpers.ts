import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, type TestInfo } from '@playwright/test';

/**
 * Shared health checks for the daily agent.
 *
 * Every page open collects three signal classes:
 *  - critical: uncaught page errors, console errors, HTTP 5xx, blank root,
 *    empty/short body, missing title. Any critical entry fails the test.
 *  - warnings: HTTP 4xx (other than the document itself), failed requests,
 *    broken images, horizontal overflow. Surfaced as test annotations and
 *    summarised in the daily report without failing the run on their own.
 *
 * Known benign noise on the static deploy is filtered: the WebSocket probe
 * to /ws (no backend on Vercel static hosting), favicon, and aborted
 * font/image subresource loads.
 */
export interface PageIssues {
  critical: string[];
  warnings: string[];
}

const BENIGN = [
  /websocket/i,
  /favicon/i,
  /ERR_ABORTED.*\.(woff2?|png|jpe?g|svg|css|ico)/i,
];

/**
 * Live-backend bootstrap probes that 404 BY DESIGN on the static deploy:
 * ws.ts connectLive() tries /api/instruments, /api/market/overview and
 * /api/signals, then falls back to relay → snapshot; Stock.tsx probes
 * /api/instruments/:symbol/signals the same way. A 404 here is the designed
 * degradation path (not a bug); a 5xx still counts as critical.
 */
const STATIC_PROBE_404 = [
  /\/api\/instruments$/,
  /\/api\/instruments\/[^/?]+\/signals(\?|$)/,
  /\/api\/market\/overview$/,
  /\/api\/signals(\?|$)/,
];

const isBenign = (text: string): boolean => BENIGN.some((re) => re.test(text));

export function collectIssues(page: Page): PageIssues {
  const issues: PageIssues = { critical: [], warnings: [] };

  page.on('pageerror', (err) => {
    issues.critical.push(`pageerror: ${err.message}`);
  });

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    // Resource-load failures are already classified (with URL + status) by
    // the response handler below; Chromium's generic text carries neither.
    if (/Failed to load resource/i.test(text)) return;
    const locUrl = msg.location()?.url ?? '';
    if (isBenign(text) || isBenign(locUrl) || locUrl.includes('/ws')) return;
    issues.critical.push(`console.error: ${text.slice(0, 240)}`);
  });

  page.on('requestfailed', (req) => {
    const url = req.url();
    const failure = req.failure()?.errorText ?? 'request failed';
    if (isBenign(`${url} ${failure}`)) return;
    // SPA navigation/debounce aborts in-flight fetches by design.
    if (failure.includes('ERR_ABORTED')) return;
    issues.warnings.push(`requestfailed: ${req.method()} ${url} (${failure})`);
  });

  page.on('response', (res) => {
    const url = res.url();
    if (isBenign(url) || url.includes('/ws')) return;
    const status = res.status();
    if (status >= 500) {
      issues.critical.push(`HTTP ${status}: ${url}`);
    } else if (status >= 400) {
      if (status === 404 && STATIC_PROBE_404.some((re) => re.test(url))) return;
      issues.warnings.push(`HTTP ${status}: ${url}`);
    }
  });

  return issues;
}

export async function waitForApp(page: Page): Promise<void> {
  await page.waitForSelector('main', { timeout: 25_000 }).catch(() => undefined);
  // Let hydration + first relay/snapshot fetches settle.
  await page.waitForTimeout(1_500);
}

export async function openPage(page: Page, path: string): Promise<PageIssues> {
  const issues = collectIssues(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await waitForApp(page);
  return issues;
}

export async function bodyText(page: Page): Promise<string> {
  return (await page.locator('body').innerText().catch(() => '')).trim();
}

export async function checkHealth(page: Page, issues: PageIssues, label: string): Promise<void> {
  const title = await page.title().catch(() => '');
  if (!title || title.trim().length < 3) {
    issues.critical.push(`${label}: missing/empty <title>`);
  }

  const rootChildren = await page
    .evaluate(() => document.getElementById('root')?.childElementCount ?? 0)
    .catch(() => 0);
  if (rootChildren === 0) {
    issues.critical.push(`${label}: React root is empty (blank page)`);
  }

  const text = await bodyText(page);
  if (text.length < 120) {
    issues.critical.push(`${label}: page body looks empty (${text.length} chars)`);
  }

  const brokenImages = await page
    .evaluate(() =>
      Array.from(document.images)
        .filter((img) => img.complete && img.naturalWidth === 0 && !img.src.startsWith('data:'))
        .map((img) => img.src || '(no src)'),
    )
    .catch(() => [] as string[]);
  for (const src of brokenImages.slice(0, 5)) {
    issues.warnings.push(`${label}: broken image ${src.slice(0, 160)}`);
  }

  const overflow = await page
    .evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    .catch(() => 0);
  if (overflow > 80) {
    issues.warnings.push(`${label}: horizontal overflow ${overflow}px`);
  }
}

export function reportIssues(testInfo: TestInfo, issues: PageIssues): void {
  for (const warning of issues.warnings) {
    testInfo.annotations.push({ type: 'warning', description: warning.slice(0, 300) });
  }
}

export async function expectHealthy(
  page: Page,
  issues: PageIssues,
  label: string,
  testInfo: TestInfo,
): Promise<void> {
  await checkHealth(page, issues, label);
  reportIssues(testInfo, issues);
  expect(
    issues.critical,
    `${label} critical issues:\n${issues.critical.join('\n')}`,
  ).toEqual([]);
}

export async function attachScreenshot(
  page: Page,
  testInfo: TestInfo,
  name: string,
): Promise<void> {
  const buffer = await page.screenshot({ fullPage: true, type: 'jpeg', quality: 55 }).catch(() => null);
  if (!buffer) return;
  await testInfo.attach(name, { body: buffer, contentType: 'image/jpeg' }).catch(() => undefined);
  // Body attachments are not reliably written to disk for custom reporters,
  // so also save directly where the daily-agent runner collects the gallery.
  try {
    const dir = join(process.cwd(), 'test-results', 'daily-shots');
    mkdirSync(dir, { recursive: true });
    const slug = `${testInfo.project.name}-${name}`.replace(/[^a-z0-9]+/gi, '-').slice(0, 100);
    writeFileSync(join(dir, `${slug}.jpg`), buffer);
  } catch {
    // gallery copy is best-effort
  }
}
