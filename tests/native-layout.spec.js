const { test, expect } = require('@playwright/test');
const { start, nav } = require('./helpers');

test('Home and dock fit the ten requested viewports and landscape', async ({ page }) => {
  await start(page);
  for (const [width, height] of [
    [320, 568], [360, 800], [375, 667], [390, 844], [393, 852], [430, 932],
    [768, 1024], [1024, 768], [1366, 768], [1920, 1080], [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const view = page.locator('#view-dashboard');
    const overflow = await view.evaluate((node) => Math.max(
      document.documentElement.scrollWidth - innerWidth,
      node.scrollWidth - node.clientWidth,
    ));
    expect(overflow, width + ' × ' + height).toBeLessThanOrEqual(1);
    for (const id of ['#homeActual', '#homeForecast']) await expect(page.locator(id)).toBeVisible();
    if (width < 1024) {
      const dock = await page.locator('#mobileDock').boundingBox();
      const viewport = await page.locator('#pageViewport').boundingBox();
      expect(viewport.y + viewport.height).toBeLessThanOrEqual(dock.y + 1);
      expect(dock.y + dock.height).toBeLessThanOrEqual(height + 1);
    }
  }
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [label, id] of [
    ['Budget', 'budget'], ['Ausgaben', 'expenses'], ['Historie', 'history'],
    ['Sparziele', 'goals'], ['Einstellungen', 'settings'],
  ]) {
    await nav(page, label);
    const view = page.locator('#view-' + id);
    await expect(view).toBeVisible();
    expect(await view.evaluate((node) => node.scrollWidth - node.clientWidth), id).toBeLessThanOrEqual(1);
  }
});
