const { test, expect } = require('@playwright/test');
const { start, nav } = require('./helpers');

test('input dialogs keep fields and actions reachable in the mobile viewport', async ({ page }) => {
  await start(page);
  await nav(page, 'Budget');
  await page.locator('[data-budget-view="plan"]').tap();
  await page.locator('#addCategory').tap();
  const dialog = page.locator('#budgetEntry');
  await expect(dialog).toBeVisible();
  const field = page.locator('#budgetEntryName');
  await field.tap();
  await expect(field).toBeFocused();
  await expect(page.locator('#budgetEntrySave')).toBeInViewport();
  await expect(page.locator('#budgetEntryCancel')).toBeInViewport();
  expect(await dialog.evaluate((element) => getComputedStyle(element.querySelector('form')).overflowY)).toBe('auto');
});
