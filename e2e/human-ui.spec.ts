import { test, expect, type Page } from '@playwright/test';

/**
 * Human Research Desk design and interaction guarantees. Runs once in the
 * desktop project and sets explicit viewports inside each test.
 */

const CORE_ROUTES = ['/', '/insights', '/screener', '/stock/RELIANCE', '/sectors', '/paper', '/learn'];

const SLICE_ROUTES = [
  '/stock/RELIANCE?tab=insights',
  '/stock/RELIANCE?tab=explore',
  '/stock/HDFCBANK',
  '/learn/market',
  '/learn/market/why-prices-move',
  '/learn/glossary',
];

async function settle(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.locator('main').waitFor({ timeout: 25_000 });
  await page.waitForTimeout(4_000);
}

test.beforeEach(async ({ page: _page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'runs explicit desktop and mobile viewports once');
});

test('core routes have visible h1 and zero horizontal overflow on desktop and mobile', async ({ page }) => {
  const failures: string[] = [];
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    for (const path of CORE_ROUTES) {
      await settle(page, path);
      const m = await page.evaluate(() => {
        const h1 = document.querySelector('h1');
        const box = h1?.getBoundingClientRect();
        const cs = h1 ? getComputedStyle(h1) : null;
        const reallyVisible = Boolean(
          box &&
          box.width > 40 &&
          box.height > 16 &&
          cs?.display !== 'none' &&
          cs.visibility !== 'hidden' &&
          cs.clip !== 'rect(0px, 0px, 0px, 0px)' &&
          !h1!.classList.contains('sr-only'),
        );
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          reallyVisible,
        };
      });
      if (m.scrollW > m.innerW + 1) failures.push(`${path}@${width} scrollW=${m.scrollW} (inner ${m.innerW})`);
      if (!m.reallyVisible) failures.push(`${path}@${width} lacks a visibly rendered h1`);
    }
  }
  expect(failures).toEqual([]);
});

test('stock sub-tabs and Learn inner pages have zero horizontal overflow on desktop and mobile', async ({ page }) => {
  const failures: string[] = [];
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    for (const path of SLICE_ROUTES) {
      await settle(page, path);
      const m = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        heading: document.querySelector('h1')?.textContent?.trim() ?? '',
      }));
      if (m.scrollW > m.innerW + 1) failures.push(`${path}@${width} scrollW=${m.scrollW} (inner ${m.innerW})`);
      if (!m.heading) failures.push(`${path}@${width} lacks an h1`);
    }
  }
  expect(failures).toEqual([]);
});

test('global styles apply last: unzoomed page, sentence-case table heads, still tape and docked Ask', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await settle(page, '/screener');
    const m = await page.evaluate(() => {
      const th = Array.from(document.querySelectorAll('thead th')).find(
        (el) => (el as HTMLElement).getClientRects().length > 0,
      );
      const thStyle = th ? getComputedStyle(th) : null;
      const track = document.querySelector('.ticker-track');
      const topbar = document.querySelector('.topbar')!.getBoundingClientRect();
      const ask = document.querySelector('.ask-fab')!.getBoundingClientRect();
      const input = document.querySelector<HTMLInputElement>('.topbar .search-input');
      const kbd = document.querySelector<HTMLElement>('.topbar .search-kbd');
      let hintGap = 0;
      if (input && kbd && kbd.getClientRects().length > 0) {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const cs = getComputedStyle(input);
        ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const textLeft = input.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
        hintGap = kbd.getBoundingClientRect().left - (textLeft + ctx.measureText(input.placeholder).width);
      }
      return {
        zoom: getComputedStyle(document.documentElement).zoom,
        thFont: thStyle?.fontFamily ?? '',
        thTransform: thStyle?.textTransform ?? '',
        tickerAnimation: track ? getComputedStyle(track).animationName : 'none',
        duplicatedTickerLinks: document.querySelectorAll('.ticker a[aria-hidden="true"]').length,
        askInTopbar: ask.top >= topbar.top - 1 && ask.bottom <= topbar.bottom + 1,
        hintVisible: Boolean(kbd && kbd.getClientRects().length > 0),
        hintGap,
      };
    });
    expect(m.zoom).toBe('1');
    expect(m.thFont).toContain('Archivo');
    expect(m.thTransform).toBe('none');
    expect(m.tickerAnimation).toBe('none');
    expect(m.duplicatedTickerLinks).toBe(0);
    expect(m.askInTopbar).toBe(true);
    if (m.hintVisible) {
      expect(m.hintGap, `shortcut badge clearance at ${width}px`).toBeGreaterThanOrEqual(2);
    }
  }
});

test('More and Account menus support Arrow keys, wrap, Home/End and Escape focus return', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page, '/screener');

  const more = page.getByRole('button', { name: /^More/ });
  await more.focus();
  await page.keyboard.press('ArrowDown');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.nav-more-menu')))).toBe(true);

  const firstLabel = await page.evaluate(() => document.activeElement?.textContent?.trim());
  await page.keyboard.press('End');
  const lastLabel = await page.evaluate(() => document.activeElement?.textContent?.trim());
  expect(lastLabel).not.toBe(firstLabel);
  await page.keyboard.press('Home');
  expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe(firstLabel);

  await page.keyboard.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more).toBeFocused();

  // Tab exits the menu and moves focus to the next tabbable, never body.
  await page.keyboard.press('ArrowDown');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  const afterMoreTab = await page.evaluate(() => ({
    tag: document.activeElement?.tagName ?? '',
    inMenu: Boolean(document.activeElement?.closest('.nav-more-menu')),
  }));
  expect(afterMoreTab.inMenu).toBe(false);
  expect(afterMoreTab.tag).not.toBe('BODY');

  // Light dismiss on outside click and top-layer positioning on mobile width.
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/screener');
  await more.scrollIntoViewIfNeeded();
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  const box = await page.locator('.nav-more-menu').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(391);
  await page.keyboard.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded', 'false');

  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page, '/screener');
  const account = page.getByRole('button', { name: /Account menu/ });
  await account.focus();
  await page.keyboard.press('ArrowDown');
  await expect(account).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('menuitem');
  await page.keyboard.press('Escape');
  await expect(account).toHaveAttribute('aria-expanded', 'false');
  await expect(account).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await expect(account).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(account).toHaveAttribute('aria-expanded', 'false');
  const afterAccountTab = await page.evaluate(() => ({
    tag: document.activeElement?.tagName ?? '',
    inMenu: Boolean(document.activeElement?.closest('.profile-menu')),
  }));
  expect(afterAccountTab.inMenu).toBe(false);
  expect(afterAccountTab.tag).not.toBe('BODY');
});

test('stock search is an ARIA combobox with Ctrl K and non-destructive Escape', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page, '/screener');
  const input = page.locator('.topbar [role="combobox"]');
  await page.keyboard.press('Control+k');
  await expect(input).toBeFocused();

  await input.fill('reliance');
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  const activeId = await input.getAttribute('aria-activedescendant');
  expect(activeId).toBeTruthy();
  await expect(page.locator(`[role="option"]`).first()).toBeVisible();

  await page.keyboard.press('ArrowDown');
  const nextId = await input.getAttribute('aria-activedescendant');
  expect(nextId).not.toBe(activeId);

  await page.keyboard.press('Escape');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await expect(input).toHaveValue('reliance');
  await expect(input).toBeFocused();
});

test('dialogs trap Tab, close on Escape and restore focus to the opener', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page, '/screener');
  const more = page.getByRole('button', { name: /^More/ });
  await more.click();
  await page.locator('.nav-more-menu').getByRole('button', { name: 'Buy-zone ideas' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(300);

  for (let i = 0; i < 14; i++) {
    await page.keyboard.press(i % 4 === 3 ? 'Shift+Tab' : 'Tab');
    const inside = await page.evaluate(() => {
      const d = document.querySelector('dialog[open], [role="dialog"]');
      return Boolean(d && d.contains(document.activeElement));
    });
    expect(inside, `focus stays inside dialog on Tab step ${i + 1}`).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(more).toBeFocused();
});

test('mobile sticky chrome stays compact on Stock and Paper main tabs behave as tabs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/stock/RELIANCE');
  await page.evaluate(() => window.scrollTo(0, 1_200));
  await page.waitForTimeout(800);
  const sticky = await page.evaluate(() => {
    const topbar = document.querySelector('.topbar')!.getBoundingClientRect();
    const bar = document.querySelector('.stock-sticky-bar');
    const b = bar ? bar.getBoundingClientRect() : null;
    const cs = bar ? getComputedStyle(bar) : null;
    const shown = b != null && cs?.visibility !== 'hidden' && Number(cs?.opacity ?? '1') > 0.1 && b.height > 0;
    return {
      topbarH: topbar.height,
      barH: shown ? b!.height : 0,
      gap: shown ? Math.abs(b!.top - topbar.bottom) : 0,
    };
  });
  expect(sticky.topbarH).toBeLessThanOrEqual(115);
  expect(sticky.barH, 'mobile sticky stock bar stays single-row and visible after scroll').toBeGreaterThan(0);
  expect(sticky.topbarH + sticky.barH, 'combined sticky chrome height on mobile Stock').toBeLessThanOrEqual(150);
  if (sticky.barH > 0) expect(sticky.gap, 'no exposed gap between topbar and sticky stock bar').toBeLessThanOrEqual(4);

  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page, '/paper');
  const tablist = page.locator('[role="tablist"]').first();
  const tabs = tablist.locator('[role="tab"]');
  expect(await tabs.count()).toBeGreaterThan(3);
  const selected = tablist.locator('[role="tab"][aria-selected="true"]');
  await expect(selected).toHaveCount(1);
  const before = await selected.textContent();
  await selected.focus();
  await page.keyboard.press('ArrowRight');
  const after = await tablist.locator('[role="tab"][aria-selected="true"]').textContent();
  expect(after).not.toBe(before);
});
