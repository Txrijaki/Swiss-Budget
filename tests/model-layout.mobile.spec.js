const { test, expect } = require('@playwright/test');
const { start } = require('./helpers');

test('lifestyle choices stay inside their card', async ({ page }) => {
  await start(page);
  await page.locator('#language').click();
  await page.locator('#homeDetails > summary').click();
  for (const width of [320, 390, 1580]) {
    await page.setViewportSize({ width, height: 900 });
    const bounds = await page.locator('#dashModels').evaluate((grid) => {
      const card = grid.closest('.card').getBoundingClientRect();
      return [...grid.children].map((item) => {
        const box = item.getBoundingClientRect();
        return box.left >= card.left && box.right <= card.right && box.width > 0;
      });
    });
    expect(bounds).toEqual([true, true, true]);
  }
});
