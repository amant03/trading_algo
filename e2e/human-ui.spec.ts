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

test('global styles apply last: unzoomed page, sentence-case table heads, running tape and docked Ask', async ({ page }) => {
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
      const askAtBottomRight =
        ask.top >= topbar.bottom && ask.right >= window.innerWidth - 40 && ask.bottom >= window.innerHeight - 40;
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
      const dupLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.ticker-group[aria-hidden="true"] a'));
      return {
        zoom: getComputedStyle(document.documentElement).zoom,
        thFont: thStyle?.fontFamily ?? '',
        thTransform: thStyle?.textTransform ?? '',
        tickerGroups: document.querySelectorAll('.ticker-group').length,
        tickerAnimation: track ? getComputedStyle(track).animationName : 'none',
        tickerState: track ? getComputedStyle(track).animationPlayState : 'missing',
        duplicatedTickerLinks: dupLinks.length,
        duplicatedNonTabbable: dupLinks.filter((a) => a.tabIndex === -1).length,
        askAtBottomRight,
        hintVisible: Boolean(kbd && kbd.getClientRects().length > 0),
        hintGap,
      };
    });
    expect(m.zoom).toBe('1');
    expect(m.thFont).toContain('Archivo');
    expect(m.thTransform).toBe('none');
    expect(m.tickerGroups, `ticker marquee halves at ${width}px`).toBe(2);
    expect(m.tickerAnimation, `running quote tape at ${width}px`).toBe('ta-ticker-marquee');
    expect(m.tickerState).toBe('running');
    expect(m.duplicatedTickerLinks, 'duplicate marquee half for seamless loop').toBeGreaterThan(0);
    expect(m.duplicatedNonTabbable, 'duplicate half stays out of the tab order').toBe(m.duplicatedTickerLinks);
    expect(m.askAtBottomRight).toBe(true);
    if (m.hintVisible) {
      expect(m.hintGap, `shortcut badge clearance at ${width}px`).toBeGreaterThanOrEqual(2);
    }
  }
});

test('landing is a simple stock search with the six major indices', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page, '/');
  await expect(page.locator('.home-page .home-search input')).toBeVisible();
  await expect(page.locator('.home-movers, .home-destinations, .home-trending')).toHaveCount(0);
  const cards = page.locator('.home-index');
  await expect(cards).toHaveCount(6);
  const labels = await cards.locator('.home-index-name').allTextContents();
  expect(labels.map((label) => label.trim())).toEqual(['Nifty 50', 'Sensex', 'Dow Jones', 'Nasdaq', 'S&P 500', 'DAX']);
  await expect(page.locator('.home-index[href*="%5EDJI"], .home-index[href*="^DJI"]')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/');
  const mobile = await page.evaluate(() => ({
    cards: document.querySelectorAll('.home-index').length,
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }));
  expect(mobile.cards).toBe(6);
  expect(mobile.sw).toBeLessThanOrEqual(mobile.iw + 1);
});

test('sidebar auto-closes on stock pages, has a top gauge, and can be hidden or reopened', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page, '/screener');
  const sidebar = page.locator('.app-sidebar');
  await expect(sidebar).toBeVisible();
  // When the sidebar is open, it owns the collapse control; no duplicate topbar toggle.
  await expect(page.locator('.topbar-nav-toggle')).toBeHidden();
  // Opening a stock collapses the sidebar automatically.
  await settle(page, '/stock/RELIANCE');
  await expect(page.locator('.app')).toHaveClass(/sidebar-collapsed/);
  await expect(sidebar).toBeHidden();
  await expect(page.locator('.topbar-nav-toggle')).toBeVisible();
  // Model checks with the speedometer sit in the right rail beside the chart.
  const gauge = page.locator('.stock-model-top .score-gauge');
  await expect(gauge).toBeVisible();
  await expect(page.locator('.stock-model-top')).toContainText('Model checks');
  await expect(page.locator('.stock-model-top .model-top-compare').first()).toHaveAttribute(
    'href',
    '/screener?view=insights',
  );
  const orderOk = await page.evaluate(() => {
    const model = document.querySelector('.stock-model-top')?.getBoundingClientRect();
    const chart = document.querySelector('.stock-price-panel')?.getBoundingClientRect();
    return Boolean(model && chart && model.left >= chart.right - 1 && model.top <= chart.bottom);
  });
  expect(orderOk, 'Model checks card sits in the right rail beside the price chart').toBe(true);
  // The topbar toggle reopens it.
  await page.locator('.topbar-nav-toggle').click();
  await expect(sidebar).toBeVisible();
  // Leaving the stock restores the sidebar preference, and the sidebar button hides/shows it.
  await settle(page, '/sectors');
  await expect(sidebar).toBeVisible();
  await page.locator('.sidebar-collapse').click();
  await expect(sidebar).toBeHidden();
  await expect(page.locator('.app')).toHaveClass(/sidebar-collapsed/);
  await page.locator('.topbar-nav-toggle').click();
  await expect(sidebar).toBeVisible();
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
