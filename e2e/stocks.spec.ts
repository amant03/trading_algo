import { test, expect } from '@playwright/test';
import { openPage, expectHealthy, bodyText, attachScreenshot } from './helpers';

/**
 * Stock detail pages: sample liquid names across sectors, every Stock tab,
 * the index pseudo-symbol, lowercase normalisation, and an unknown symbol.
 */

const SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY'];

for (const symbol of SYMBOLS) {
  test(`stock overview loads for ${symbol}`, async ({ page }, testInfo) => {
    const issues = await openPage(page, `/stock/${symbol}`);
    await expectHealthy(page, issues, `/stock/${symbol}`, testInfo);
    const text = await bodyText(page);
    expect(text, `${symbol} name/symbol should be visible`).toContain(symbol);
    await attachScreenshot(page, testInfo, `${symbol} overview`);
  });
}

const TABS: { tab: string; name: string; mustMatch?: RegExp }[] = [
  { tab: 'insights', name: 'insights tab' },
  { tab: 'explore', name: 'explore research tab' },
  { tab: 'fundamentals', name: 'fundamentals tab', mustMatch: /P\/E|ROE|ROCE|Revenue|margin/i },
  { tab: 'technical', name: 'technical tab', mustMatch: /RSI|MACD|SMA|EMA/i },
  { tab: 'news', name: 'sector news tab', mustMatch: /news/i },
  { tab: 'dependencies', name: 'supply chain tab' },
  { tab: 'concalls', name: 'earnings calls tab' },
  { tab: 'ai', name: 'AI analyst tab' },
];

for (const { tab, name, mustMatch } of TABS) {
  test(`stock RELIANCE ${name} (?tab=${tab})`, async ({ page }, testInfo) => {
    const issues = await openPage(page, `/stock/RELIANCE?tab=${tab}`);
    await expectHealthy(page, issues, `/stock/RELIANCE?tab=${tab}`, testInfo);
    const text = await bodyText(page);
    expect(text.length, `${tab} tab body too short`).toBeGreaterThan(300);
    if (mustMatch) {
      // Tab panels hydrate async (relay fetches); poll instead of sampling once.
      await expect
        .poll(() => bodyText(page), { timeout: 30_000 })
        .toMatch(mustMatch);
    }
  });
}

test('earnings calls never link out to stockanalysis.com', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/stock/HDFCBANK?tab=concalls');
  await expectHealthy(page, issues, '/stock/HDFCBANK?tab=concalls', testInfo);
  await expect.poll(() => bodyText(page), { timeout: 30_000 }).toMatch(/Concall|Earnings/i);
  const thirdParty = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))
      .map((a) => a.href)
      .filter((href) => /(^|\/\/)(?:www\.)?stockanalysis\.com(\/|$)/i.test(href)),
  );
  expect(thirdParty, 'stockanalysis.com redirects must not be rendered').toEqual([]);
});

test('supply chain page shows the readable summary', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/stock/HDFCBANK?tab=dependencies');
  await expectHealthy(page, issues, '/stock/HDFCBANK?tab=dependencies', testInfo);
  await expect.poll(() => bodyText(page), { timeout: 30_000 }).toMatch(/Supply chain|Buyers, suppliers|Related parties|Suppliers & inputs/i);
  const text = await bodyText(page);
  expect(text).toMatch(/Related parties|Buyers, suppliers and dependants/i);
});

test('index pseudo-symbol /stock/NIFTY renders a chart page', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/stock/NIFTY');
  await expectHealthy(page, issues, '/stock/NIFTY', testInfo);
  await expect.poll(() => bodyText(page), { timeout: 30_000 }).toMatch(/NIFTY/i);
});

test('lowercase symbol /stock/reliance normalises to the stock page', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/stock/reliance');
  await expectHealthy(page, issues, '/stock/reliance', testInfo);
  await expect.poll(() => bodyText(page), { timeout: 30_000 }).toContain('RELIANCE');
});

test('unknown symbol /stock/ZZZZNOTREAL fails gracefully (no crash)', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/stock/ZZZZNOTREAL');
  const text = await bodyText(page);
  // Either a graceful empty/not-found state or a redirect to search/home is
  // acceptable; a blank crash or uncaught page error is not. (A relay 5xx on
  // unknown input is annotated below — API robustness is covered in
  // api-data.spec.ts relay tests.)
  expect(issues.critical.filter((c) => c.includes('pageerror'))).toEqual([]);
  for (const c of issues.critical.filter((x) => x.includes('HTTP 5'))) {
    testInfo.annotations.push({ type: 'warning', description: `unknown symbol relay error: ${c}` });
  }
  expect(text.length).toBeGreaterThan(80);
  expect(text).not.toMatch(/something went wrong/i);
  testInfo.annotations.push({ type: 'info', description: `unknown-symbol landing: ${page.url()} | ${text.slice(0, 140)}` });
});

test('global asset /asset/BTC-USD shows Bitcoin', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/asset/BTC-USD');
  await expectHealthy(page, issues, '/asset/BTC-USD', testInfo);
  await expect.poll(() => bodyText(page), { timeout: 30_000 }).toMatch(/Bitcoin|BTC/i);
});

test('global asset /asset/GC=F (gold) renders', async ({ page }, testInfo) => {
  const issues = await openPage(page, '/asset/GC%3DF');
  await expectHealthy(page, issues, '/asset/GC=F', testInfo);
  const text = await bodyText(page);
  expect(text.length).toBeGreaterThan(200);
});
