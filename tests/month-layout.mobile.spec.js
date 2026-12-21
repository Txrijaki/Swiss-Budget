const { test, expect } = require('@playwright/test');
const { start } = require('./helpers');

test('month controls fit their containers in both languages', async ({ page }) => {
  await start(page);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    for (const lang of ['de', 'ru']) {
      if ((await page.locator('html').getAttribute('lang')) !== lang) await page.locator('#language').click();
      for (const [view, field] of [['dashboard', '#dashMonth'], ['budget', '#budgetMonth']]) {
        await page.locator(`#mobileNav [data-view="${view}"]`).click();
        const bounds = await page.locator(field).evaluate((input) => {
          const rect = input.getBoundingClientRect();
          const parent = input.closest('.field').getBoundingClientRect();
          return { fits: rect.left >= parent.left - 1 && rect.right <= parent.right + 1 && rect.right <= innerWidth, width: rect.width };
        });
        expect(bounds.fits).toBe(true);
        expect(bounds.width).toBeGreaterThan(100);
        await expect(page.locator(field)).toHaveValue('2026-07');
      }
    }
  }
});
