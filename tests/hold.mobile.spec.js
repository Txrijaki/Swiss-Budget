const { test, expect } = require('@playwright/test');
const { start, nav, createExpense, confirmAction, savedState } = require('./helpers');

test('hold cancels on pointer exit and cancellation, resolves only once, and supports explicit keyboard consent', async ({ page }) => {
  await start(page);
  await page.evaluate(async () => {
    const { holdConfirmation } = await import('/js/modules/arctic-view.mjs');
    window.completions = [];
    window.requestHold = () => holdConfirmation('Test', 'de').then(value => window.completions.push(value));
    window.requestHold();
    window.requestHold();
  });
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page.locator('[data-confirm]')).toBeDisabled();
  const hold = page.locator('.hold-button');
  const box = await hold.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 10, box.y);
  await page.waitForTimeout(1050);
  await page.mouse.up();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await hold.dispatchEvent('pointerdown', { isPrimary: true, button: 0, pointerId: 1 });
  await hold.dispatchEvent('pointercancel');
  await expect(hold).not.toHaveClass(/holding/);
  await page.locator('[data-explicit]').focus();
  await page.keyboard.press('Space');
  await page.locator('[data-confirm]').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.completions)).toEqual([false, true]);
});

test('touch hold finishes once and keeps the mobile expense draft', async ({ page }) => {
  test.skip(!test.info().project.use.isMobile, 'Touch device only');
  await start(page);
  await nav(page, 'Ausgaben');
  await page.locator('#quickExpense').tap();
  await page.locator('#exAmount').fill('12.50');
  await page.keyboard.press('Escape');
  await expect(page.locator('#exAmount')).toHaveValue('12.50');
  await nav(page, 'Einstellungen');
  await page.locator('#reset').tap();
  const hold = page.locator('.hold-button');
  const box = await hold.boundingBox();
  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
  await page.waitForTimeout(1100);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('#view-onboarding')).toBeVisible();
  expect((await savedState(page)).expenses).toEqual([]);
});

test('failed expense deletion releases the lock and permits one successful retry offline', async ({ page, context }) => {
  await start(page);
  await nav(page, 'Ausgaben');
  await createExpense(page, { value: 12, type: 'one-time', count: 1 });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.evaluate(() => {
    window.originalDelete = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function () { throw new Error('Injected deletion failure'); };
  });
  await page.locator('[data-ex-del]').click();
  await confirmAction(page);
  await expect(page.locator('#storageMessage')).toBeVisible();
  await expect(page.locator('[data-ex-del]')).toHaveCount(1);
  await page.evaluate(() => { IDBObjectStore.prototype.delete = window.originalDelete; });
  await page.locator('[data-ex-del]').click();
  await confirmAction(page);
  await expect(page.locator('[data-ex-del]')).toHaveCount(0);
  expect((await savedState(page)).expenses).toEqual([]);
  await page.reload();
  await expect(page.locator('#view-dashboard')).toBeVisible();
});
