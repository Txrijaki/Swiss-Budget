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

test('dialogs stay centred, content-sized and inside the visual viewport', async ({ page }) => {
  await start(page);
  await nav(page, 'Budget');
  await page.locator('[data-budget-view="plan"]').tap();
  await page.locator('#addCategory').tap();
  const dialog = page.locator('#budgetEntry');
  const measure = () => dialog.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const actions = element.querySelector('.actions').getBoundingClientRect();
    const top = parseFloat(document.documentElement.style.getPropertyValue('--visible-top')) || 0;
    const height = parseFloat(document.documentElement.style.getPropertyValue('--visible-height'));
    return {
      offCentreX: Math.abs(box.left - (innerWidth - box.right)),
      offCentreY: Math.abs((box.top - top) - (top + height - box.bottom)),
      gap: box.bottom - actions.bottom,
      inside: box.top >= top && box.bottom <= top + height,
      radii: getComputedStyle(element).borderRadius.split(' ').length,
    };
  });
  const check = async () => {
    await expect.poll(async () => (await measure()).offCentreY).toBeLessThanOrEqual(2);
    const state = await measure();
    expect(state.offCentreX).toBeLessThanOrEqual(2);
    expect(state.gap).toBeLessThanOrEqual(20);
    expect(state.inside).toBe(true);
    expect(state.radii).toBe(1);
  };
  await check();
  // Emulate the area left above an on-screen keyboard, shifted and very short.
  for (const [top, height] of [[40, 300], [0, 170]]) {
    await page.evaluate(([y, h]) => {
      document.documentElement.style.setProperty('--visible-top', y + 'px');
      document.documentElement.style.setProperty('--visible-height', h + 'px');
    }, [top, height]);
    await check();
    await page.locator('#budgetEntrySave').scrollIntoViewIfNeeded();
    await expect(page.locator('#budgetEntrySave')).toBeInViewport();
  }
});
