const { income, reveal } = require('./helpers');
const { test, expect } = require('@playwright/test');
const { start, nav } = require('./helpers');

test('Arctic shell fits eight viewports, navigates back and keeps appearance', async ({
  page,
}) => {
  await start(page);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('#view-dashboard')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
    if (width < 1024) {
      await expect(page.locator('#mobileNav > *')).toHaveCount(4);
      await expect(page.locator('#mobileNav')).toBeVisible();
    } else {
      await expect(page.locator('#nav')).toBeVisible();
    }
  }
  await page.locator('#sidebarToggle').click();
  await expect(page.locator('#sidebarToggle')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await income(page);
  await expect(page.locator('#payrollForm')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#view-dashboard')).toBeVisible();
  await nav(page, 'Einstellungen');
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.locator('#appearance').selectOption('system');
  await page.locator('#glassQuality').selectOption('lite');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-glass', 'lite');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('quick expense sheet retains a draft and a short hold cancels reset', async ({
  page,
}) => {
  await start(page);
  await page.locator('#quickExpense').click();
  const entry = page.locator('#expenseApp [aria-labelledby="expenseSheetTitle"]');
  await expect(entry).toBeVisible();
  await page.locator('#exAmount').fill('12.50');
  await page.keyboard.press('Escape');
  await expect(entry).toHaveCount(0);
  await expect(page.locator('#exAmount')).toHaveValue('12.50');
  await nav(page, 'Einstellungen');
  await page.locator('#reset').click();
  const hold = page.locator('.hold-button');
  await hold.scrollIntoViewIfNeeded();
  const point = await hold.boundingBox();
  await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await expect(hold).not.toHaveClass(/holding/);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#view-settings')).toBeVisible();
});

test('hold confirmation resets on release and executes once after a full hold', async ({ page }) => {
  await start(page);
  await nav(page, 'Einstellungen');
  await page.locator('#reset').click();
  let hold = page.locator('.hold-button');
  await hold.scrollIntoViewIfNeeded();
  let box = await hold.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect(hold).not.toHaveClass(/holding/);
  await expect(page.locator('#view-dashboard')).toBeVisible();
  await page.locator('#reset').click();
  hold = page.locator('.hold-button');
  await hold.scrollIntoViewIfNeeded();
  box = await hold.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1100);
  await page.mouse.up();
  await expect(page.locator('dialog[open] [data-confirm]')).toBeVisible();
  await page.locator('dialog[open] [data-confirm]').click();
  await expect(page.locator('#view-dashboard')).toBeVisible();
});

test('Budget confirmation and the segmented control use the same recorded payment', async ({ page }) => {
  await start(page);
  await nav(page, 'Budget');
  await page.locator('[data-budget-pay="budget:rent"]').click();
  await nav(page, 'Home');
  await expect(page.locator('#spend')).toContainText('420');
  await reveal(page, '#homeModes');
  await page.locator('#dashSegments [data-mode="budget"]').click();
  await expect(page.locator('#dashMode')).toHaveValue('budget');
  await expect(page.locator('#dashSegments [data-mode="budget"]')).toHaveAttribute('aria-pressed', 'true');
});

test('dashboard layout handles pointer reorder and sparse savings history', async ({ page }) => {
  await start(page);
  await nav(page, 'Historie');
  for (const month of ['2026-04', '2026-06']) {
    await page.locator('#historyMonth').fill(month);
    await page.locator('#actualSaved').fill('120');
    await page.locator('#saveHistory').click();
  }
  await nav(page, 'Home');
  const savings = page.locator('#dashboardSavings');
  await expect(savings.locator('.savings-point')).toHaveCount(2);
  await expect(savings.locator('line')).toHaveCount(0);
  await savings.locator('.savings-point').first().click();
  await expect(savings.locator('output')).toContainText('120');
  await reveal(page, '#homeModes');
  await reveal(page, '#dashSettings');
  const from = page.locator('[data-order-item="metrics"] .dash-order-handle');
  const to = page.locator('[data-order-item="overview"] .dash-order-handle');
  await from.dragTo(to);
  await expect(page.locator('#dashBlocks > :first-child')).toHaveAttribute('data-block', 'metrics');
});
