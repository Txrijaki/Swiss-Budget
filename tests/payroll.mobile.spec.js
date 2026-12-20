const { test, expect } = require('@playwright/test');
const { start, chf, savedState } = require('./helpers');

test('mobile payroll uses year-specific manual values offline', async ({
  page,
  context,
}) => {
  await start(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.locator('#mobileMore summary').tap();
  await page
    .locator('#mobileNav')
    .getByRole('button', { name: 'Einstellungen' })
    .tap();
  const form = page.locator('#payrollForm');
  await page.locator('#incomeSettings > summary').tap();
  await form.locator('[name=enable]').check();
  await form.locator('[name=year]').selectOption('2027');
  await form.locator('[name=canton]').selectOption('GE');
  await form.locator('[name=amount]').fill('3500');
  await expect(page.locator('#payrollPreview')).toContainText('ch-2027.2');
  await form.locator('.payroll-extra summary').tap();
  for (const [key, value] of [
    ['ahvIveo', '185.50'],
    ['alv', '38.50'],
    ['bvg', '100'],
    ['nbu', '35'],
  ]) {
    await form.locator(`[name=${key}]`).fill(value);
  }
  await expect(page.locator('#payrollPreview')).toContainText(chf(3141, 2));
  await expect(page.locator('#payrollPreview')).toContainText(
    'Budget unvollständig',
  );
  await form.getByRole('button', { name: 'Lohnprofil speichern' }).tap();
  await expect
    .poll(
      async () =>
        (await savedState(page)).state.profiles[0].payroll?.years[2027]?.canton,
    )
    .toBe('GE');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
});
