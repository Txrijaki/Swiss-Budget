const { homeMode, nav, reveal, payment } = require('./helpers');
const { test, expect } = require('@playwright/test');
const { start, chf, savedState } = require('./helpers');

test('offline touch controls, chart, profile layout and payment undo at 320px', async ({
  page,
  context,
}) => {
  await start(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.setViewportSize({ width: 320, height: 568 });
  await context.setOffline(true);
  await page.reload();
  await payment(page, '[data-budget-pay="budget:rent"]');
  await expect(page.locator('#spend')).toHaveText(chf(420));
  await homeMode(page, 'total');
  await expect(page.locator('.dash-ring circle').first()).toBeVisible();
  await nav(page, 'Einstellungen');
  await reveal(page, '#homeModes');
  await reveal(page, '#dashSettings');
  await page.locator('[data-toggle=compare]').tap();
  await page.locator('[data-key=metrics][data-move="-1"]').tap();
  await expect
    .poll(
      async () =>
        (await savedState(page)).state.profiles[0].dashboard?.order?.[0],
    )
    .toBe('metrics');
  await page.reload();
  await expect(page.locator('#spend')).toHaveText(chf(420));
  await expect(page.locator('[data-block=compare]')).toBeHidden();
  await expect(page.locator('#dashBlocks > :first-child')).toHaveAttribute(
    'data-block',
    'metrics',
  );
  await page.locator('#language').tap();
  await nav(page, 'Настройки');
  await reveal(page, '#homeModes');
  await expect(page.locator('#dashExplain')).toContainText('Расчётный');
  await nav(page, 'Главная');
  await expect(page.locator('#view-dashboard [data-budget-revoke]')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await payment(page, '[data-budget-revoke]', true);
  await expect(page.locator('.dash-ring')).toHaveCount(0);
  await page.locator('#openBudgetPayments').tap();
  await expect(page.locator('[data-budget-pay="budget:rent"]')).toBeVisible();
  expect(await page.pageErrors()).toEqual([]);
});

test('tapping the painted SVG segment opens the correct journal category', async ({
  page,
}) => {
  await start(page);
  await payment(page, '[data-budget-pay="budget:rent"]');
  await expect(page.locator('#spend')).toHaveText(chf(420));
  const ring = page.locator('.dash-ring > svg');
  await ring.scrollIntoViewIfNeeded();
  const box = await ring.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.12);
  await expect(page.locator('#exFilter')).toHaveValue('sys-housing');
  await expect(page.locator('#exFilteredTotal')).toHaveText(chf(420, 2));
});
