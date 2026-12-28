import { test, expect } from '@playwright/test';
import { openPage, expectHealthy, bodyText } from './helpers';

/**
 * Cross-page user flows: search -> stock, watchlist toggle round-trip,
 * Learn navigation, Paper tab switching, Sectors -> sector detail,
 * Screener tabs, login form behaviour, protected-route handling, 404.
 */

test('search box finds RELIANCE and opens its stock page', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/');
  const input = page.getByPlaceholder(/Search a company|Search stocks/i).first();
  await input.waitFor({ timeout: 20_000 });
  await input.fill('reliance');
  const option = page.getByRole('option').filter({ hasText: 'RELIANCE' }).first();
  await expect(option, 'RELIANCE search suggestion should appear').toBeVisible({ timeout: 15_000 });
  // StockSearch deliberately navigates in the same tab (popup tabs get hidden
  // behind the current one on mobile). The old test waited for a popup and
  // failed every daily run even though search worked.
  await option.click();
  await page.waitForURL(/\/stock\/RELIANCE/, { timeout: 15_000 });
  await page.waitForLoadState('domcontentloaded');
  expect(page.url()).toContain('/stock/RELIANCE');
  await page.waitForTimeout(1_000);
  await expectHealthy(page, issues, 'search flow', testInfo);
});

test('watchlist add/remove round-trip persists to /watchlist', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/stock/RELIANCE');
  const toggle = page.getByRole('button', { name: /watchlist/i }).first();
  await toggle.waitFor({ timeout: 20_000 });
  const before = await toggle.innerText();
  if (/In watchlist/i.test(before)) {
    await toggle.click();
    await page.waitForTimeout(600);
  }
  await page.getByRole('button', { name: /Add to watchlist/i }).first().click();
  await expect(
    page.getByRole('button', { name: /In watchlist/i }).first(),
    'toggle should switch to "In watchlist" after adding',
  ).toBeVisible({ timeout: 10_000 });

  await page.goto('/watchlist', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1_500);
  expect(await bodyText(page)).toContain('RELIANCE');

  // Clean up so the stored list returns to its prior state.
  await page.goto('/stock/RELIANCE', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1_500);
  await page.getByRole('button', { name: /In watchlist/i }).first().click().catch(() => undefined);
  await expectHealthy(page, issues, 'watchlist flow', testInfo);
});

test('learn: module page links into a chapter; glossary renders', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/learn/market');
  await expectHealthy(page, issues, '/learn/market', testInfo);
  const chapterLink = page.locator('a[href^="/learn/market/"]').first();
  await expect(chapterLink, 'module page should link to chapters').toBeVisible({ timeout: 15_000 });
  await chapterLink.click();
  await page.waitForURL(/\/learn\/market\//, { timeout: 15_000 });
  await expect.poll(async () => (await bodyText(page)).length, { timeout: 30_000 }).toBeGreaterThan(400);

  await page.goto('/learn/glossary', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => bodyText(page), { timeout: 30_000 }).toMatch(/glossary|term/i);
});

test('paper: every tab param renders its panel', async ({ page }, testInfo) => {
  for (const tab of ['paper', 'today', 'week', 'brain', 'bots']) {
    const issues = await openPage(page, `/paper?tab=${tab}`);
    await expectHealthy(page, issues, `/paper?tab=${tab}`, testInfo);
    const selected = page.locator('button[aria-selected="true"]').first();
    if (await selected.isVisible().catch(() => false)) {
      expect(await selected.getAttribute('aria-selected')).toBe('true');
    }
  }
});

test('sectors: board renders and a sector detail opens', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/sectors');
  await expectHealthy(page, issues, '/sectors', testInfo);
  const link = page.locator('a[href^="/sector/"]').first();
  if (await link.isVisible().catch(() => false)) {
    await link.click();
    await page.waitForURL(/\/sector\//, { timeout: 15_000 });
  } else {
    await page.goto('/sector/psu-banks', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1_500);
  }
  expect((await bodyText(page)).length).toBeGreaterThan(300);
});

test('screener: board renders rows and tab switch keeps it alive', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/screener');
  await expectHealthy(page, issues, '/screener', testInfo);
  expect(await bodyText(page)).toMatch(/screener/i);
  const tabButton = page.getByRole('button', { name: /technical|fundamental|blended/i }).first();
  if (await tabButton.isVisible().catch(() => false)) {
    await tabButton.click();
    await page.waitForTimeout(1_500);
    expect((await bodyText(page)).length).toBeGreaterThan(200);
  }
});

test('login: form renders; bad credentials do not navigate away or crash', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/login');
  await expectHealthy(page, issues, '/login', testInfo);
  await expect(page.getByPlaceholder('you@example.com')).toBeVisible();
  await expect(page.getByPlaceholder('Your password')).toBeVisible();
  await page.getByPlaceholder('you@example.com').fill('daily-agent@test.invalid');
  await page.getByPlaceholder('Your password').fill('wrong-password-123');
  await page.getByRole('button', { name: /log in/i }).click();
  await page.waitForTimeout(2_500);
  expect(page.url(), 'failed login must stay on /login').toContain('/login');
  const text = await bodyText(page);
  testInfo.annotations.push({
    type: 'info',
    description: `after bad login: ${/invalid|incorrect|failed|not found|error/i.test(text) ? 'error shown' : 'no error text visible'}`,
  });
});

test('signup page renders the registration form', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/signup');
  await expectHealthy(page, issues, '/signup', testInfo);
  expect((await bodyText(page)).length).toBeGreaterThan(150);
});

for (const path of ['/trading', '/algorithms']) {
  test(`protected route ${path}: renders content or redirects to login (never blank)`, async ({ page }, testInfo) => {
    const issues = await openPage(page, path);
    await page.waitForTimeout(1_500);
    const redirectedToLogin = page.url().includes('/login');
    const text = await bodyText(page);
    const rendered = text.length > 200;
    const pageErrors = issues.critical.filter((c) => c.includes('pageerror'));
    expect(pageErrors).toEqual([]);
    expect(
      redirectedToLogin || rendered,
      `${path} neither redirected to login nor rendered content (url=${page.url()}, body=${text.length} chars)`,
    ).toBe(true);
    testInfo.annotations.push({
      type: 'info',
      description: `${path} -> ${redirectedToLogin ? 'login redirect' : 'rendered (static mode)'}`,
    });
  });
}

test('unknown route shows the 404 page with a way home', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/zzz-definitely-no-such-page-123');
  await expectHealthy(page, issues, '404 route', testInfo);
  await expect.poll(() => bodyText(page), { timeout: 30_000 }).toMatch(/404|not found|no such|missing/i);
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
});
