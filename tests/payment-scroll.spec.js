const { test, expect } = require('@playwright/test');
const { start, nav, chf } = require('./helpers');

async function parkOnPayment(page, selector) {
  await nav(page, 'Budget');
  const card = page.locator('#budgetPayments');
  const row = page.locator(selector);
  await card.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await row.scrollIntoViewIfNeeded();
  return row.evaluate((element) => element.closest('.budget-payment').getBoundingClientRect().top);
}

test('confirming and undoing payment keeps the changed obligation anchored and totals updated', async ({ page }) => {
  await start(page);
  const selector = '[data-budget-pay="budget:rent"]';
  await parkOnPayment(page, selector);
  await page.locator(selector).click();
  await expect(page.locator('[data-budget-revoke]')).toHaveCount(1);
  await expect(page.locator('[data-budget-revoke]').locator('..')).toBeInViewport();
  await expect(page.locator('[data-budget-revoke]')).toBeVisible();
  await nav(page, 'Home');
  await expect(page.locator('#spend')).toHaveText(chf(420));
  await nav(page, 'Budget');
  await parkOnPayment(page, '[data-budget-revoke]');

  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('[data-budget-revoke]').click();
  await expect(page.locator(selector)).toHaveCount(1);
  await expect(page.locator(selector).locator('..')).toBeInViewport();
  await nav(page, 'Home');
  await expect(page.locator('#spend')).toHaveText(chf(0));
});
