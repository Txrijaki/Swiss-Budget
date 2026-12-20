const { finishSetup, homeMode } = require('./helpers');
const { test, expect } = require('@playwright/test');
const { income } = require('./helpers');

const navigate = (page, name) =>
  page.locator('#nav').getByRole('button', { name, exact: true }).click();

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-30T22:15:00Z'));
  await page.goto('/');
  await finishSetup(page);
  await expect(page.locator('#view-dashboard')).toBeVisible();
  await expect(page.locator('#recommendation b').first()).toContainText('CHF');
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('salary, dashboard and language survive reload', async ({ page }) => {
  await income(page);
  await page.locator('#gross').fill('5000');
  await page.locator('#recalc').click();
  await navigate(page, 'Home');
  await expect(page.locator('#net')).toHaveText(/CHF\s*4.455/);
  await page.locator('#language').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#gross')).toHaveValue('5000');
  await expect(page.locator('#left')).toHaveClass('good');
});

test('budget plus a local-month expense survives reload', async ({ page }) => {
  await navigate(page, 'Budget');
  const previous = await page.locator('#budgetTotal').innerText();
  const food = page.locator('[data-rowamount="food"]');
  await food.fill('200');
  await food.blur();
  await expect(food).toHaveValue('200');
  const planned = await page.locator('#budgetTotal').innerText();
  expect(planned).not.toBe(previous);
  const total = Math.round(Number(planned.replace(/[^\d.]/g, '')) * 100 + 5000) / 100;
  expect(total).toBeGreaterThan(50);

  await navigate(page, 'Ausgaben');
  await expect(page.locator('#exDate')).toHaveValue('2026-07-01');
  await page.locator('#exAmount').fill('50');
  await page.locator('#exType').selectOption('one-time');
  await page.locator('#expenseForm button[type=submit]').click();
  await expect(page.locator('[data-ex-del]')).toHaveCount(1);
  await navigate(page, 'Home');
  const spending = async () => Math.round(Number((await page.locator('#spend').innerText()).replace(/[^\d.]/g, '')) * 100) / 100;
  await expect.poll(spending).toBe(50);
  await homeMode(page, 'total');
  await expect.poll(spending).toBe(total);
  await page.reload();
  await expect.poll(spending).toBe(50);
  await homeMode(page, 'total');
  await expect.poll(spending).toBe(total);
  await navigate(page, 'Budget');
  await expect(food).toHaveValue('200');
});

test('offline reload opens dashboard and expense form', async ({ page, context }) => {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#view-dashboard')).toBeVisible();
  await navigate(page, 'Ausgaben');
  await expect(page.locator('#exAmount')).toBeEditable();
});
