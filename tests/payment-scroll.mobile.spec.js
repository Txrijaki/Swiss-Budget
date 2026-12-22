const { test, expect } = require('@playwright/test');
const { start, nav } = require('./helpers');

test('mobile payment confirmation keeps the changed obligation in view', async ({ page }) => {
  await start(page);
  await nav(page, 'Budget');
  const selector = '[data-budget-pay="budget:rent"]';
  const row = page.locator(selector).locator('..');
  await row.scrollIntoViewIfNeeded();
  const before = await row.evaluate((element) => element.getBoundingClientRect().top);
  await page.locator(selector).tap();
  const paid = page.locator('[data-budget-revoke]').locator('..');
  await expect(paid).toBeInViewport();
  const after = await paid.evaluate((element) => element.getBoundingClientRect().top);
  expect(Math.abs(after - before)).toBeLessThan(2);
  await expect(page.locator('#view-budget')).toContainText('420');
});
