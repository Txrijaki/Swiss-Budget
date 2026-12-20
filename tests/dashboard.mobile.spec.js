const { test, expect } = require('@playwright/test');
const { start, chf } = require('./helpers');

test('offline touch controls, chart, profile layout and payment undo at 320px', async ({
  page,
  context,
}) => {
  await start(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.setViewportSize({ width: 320, height: 568 });
  await context.setOffline(true);
  await page.reload();
  await page.locator('[data-pay="budget:rent"]').tap();
  await expect(page.locator('#spend')).toHaveText(chf(420));
  await page.locator('#dashMode').selectOption('total');
  await expect(page.locator('.dash-ring circle').first()).toBeVisible();
  await page.locator('#dashSettings summary').tap();
  await page.locator('[data-toggle=compare]').tap();
  await page.locator('[data-key=metrics][data-move="-1"]').tap();
  await page.reload();
  await expect(page.locator('#spend')).toHaveText(chf(420));
  await expect(page.locator('[data-block=compare]')).toBeHidden();
  await expect(page.locator('#dashBlocks > :first-child')).toHaveAttribute(
    'data-block',
    'metrics',
  );
  await page.locator('#language').tap();
  await expect(page.locator('#dashExplain')).toContainText('Расчётный');
  await expect(page.locator('[data-revoke]')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  page.once('dialog', (d) => d.accept());
  await page.locator('[data-revoke]').tap();
  await expect(page.locator('.dash-ring')).toHaveCount(0);
  await expect(page.locator('[data-pay="budget:rent"]')).toBeVisible();
  expect(await page.pageErrors()).toEqual([]);
});
