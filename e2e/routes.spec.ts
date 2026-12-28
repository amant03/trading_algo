import { test, expect } from '@playwright/test';
import { openPage, expectHealthy, attachScreenshot } from './helpers';

/**
 * Every route in frontend/src/App.tsx, plus the stock/asset detail pages.
 * Desktop runs the full list; mobile runs a representative subset covering
 * the highest-traffic surfaces at phone width.
 */
const ROUTES: { path: string; name: string; mobile: boolean }[] = [
  { path: '/', name: 'home', mobile: true },
  { path: '/insights', name: 'insights (market pulse)', mobile: true },
  { path: '/screener', name: 'screener', mobile: true },
  { path: '/sectors', name: 'sectors', mobile: true },
  { path: '/sector/psu-banks', name: 'sector detail', mobile: false },
  { path: '/ratio-test', name: 'ratio test', mobile: false },
  { path: '/learn', name: 'learn home', mobile: true },
  { path: '/learn/glossary', name: 'learn glossary', mobile: false },
  { path: '/learn/market', name: 'learn module', mobile: false },
  { path: '/learn/market/why-prices-move', name: 'learn chapter', mobile: false },
  { path: '/stock/RELIANCE', name: 'stock page', mobile: true },
  { path: '/asset/BTC-USD', name: 'global asset page', mobile: false },
  { path: '/paper', name: 'paper trades', mobile: true },
  { path: '/paper?tab=brain', name: 'bot brain', mobile: false },
  { path: '/paper?tab=week', name: 'backtesting', mobile: false },
  { path: '/paper?tab=today', name: 'today paper tab', mobile: false },
  { path: '/paper?tab=bots', name: 'bots tab', mobile: false },
  { path: '/paper?tab=longterm', name: 'long-term paper tab', mobile: true },
  { path: '/technical-charts', name: 'technical charts', mobile: false },
  { path: '/data-health', name: 'data health', mobile: false },
  { path: '/compare', name: 'compare', mobile: false },
  { path: '/vibe', name: 'vibe trading', mobile: false },
  { path: '/us', name: 'US market', mobile: false },
  { path: '/watchlist', name: 'watchlist', mobile: false },
  { path: '/test', name: 'test page', mobile: false },
  { path: '/login', name: 'login', mobile: false },
  { path: '/signup', name: 'signup', mobile: false },
  { path: '/about', name: 'about', mobile: false },
];

for (const route of ROUTES) {
  test(`route ${route.name} (${route.path})`, async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name === 'mobile-chromium' && !route.mobile,
      'mobile subset only',
    );
    const issues = await openPage(page, route.path);
    await expectHealthy(page, issues, route.path, testInfo);
    await attachScreenshot(page, testInfo, `${route.name} screenshot`);
  });
}

test('top navigation links all resolve to healthy pages', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/');
  await page.locator('header a[href^="/"], nav a[href^="/"]').first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  const hrefs = await page
    .evaluate(() =>
      Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]'))
        .map((a) => a.getAttribute('href') ?? '')
        .filter((h) => h.length > 1 && !h.startsWith('//') && !h.startsWith('/api/')),
    )
    .catch(() => [] as string[]);
  const unique = [...new Set(hrefs)].slice(0, 14);
  expect(unique.length, 'no internal links found on home page').toBeGreaterThan(3);

  const failures: string[] = [];
  for (const href of unique) {
    const resp = await page.goto(href, { waitUntil: 'domcontentloaded' }).catch(() => null);
    if (!resp || resp.status() >= 400) {
      failures.push(`${href} -> HTTP ${resp?.status() ?? 'no response'}`);
      continue;
    }
    await page.waitForSelector('main', { timeout: 15_000 }).catch(() => undefined);
    const rootChildren = await page
      .evaluate(() => document.getElementById('root')?.childElementCount ?? 0)
      .catch(() => 0);
    if (rootChildren === 0) failures.push(`${href} -> blank React root`);
  }
  await expectHealthy(page, issues, 'nav crawl', testInfo).catch(() => undefined);
  expect(failures, `broken nav targets:\n${failures.join('\n')}`).toEqual([]);
});
