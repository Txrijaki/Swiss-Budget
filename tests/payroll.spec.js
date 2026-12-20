const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');
const { start, nav, chf, savedState } = require('./helpers');

test('payroll separates employers, pensions, thresholds and the 13th payment', async () => {
  const { defaultPayrollYear, defaultSource, payrollForMonth } =
    await import('../js/modules/payroll.mjs');
  const profile = { canton: 'TI' };
  const settings = defaultPayrollYear(profile);
  settings.birthYear = 1990;
  settings.sources = [
    { ...defaultSource(), amount: 500000, extraMonth: 12 },
    { ...defaultSource(), amount: 100000, hours: 5 },
    { ...defaultSource(), amount: 30000, type: 'pension' },
  ];
  profile.payroll = { enabled: true, years: { 2026: settings } };
  const ordinary = payrollForMonth(profile, '2026-07');
  const extra = payrollForMonth(profile, '2026-12');
  expect(ordinary.gross).toBe(630000);
  expect(extra.gross).toBe(1130000);
  expect(extra.averageGross).toBe(671667);
  expect(ordinary.amounts.ahvIveo.amount).toBe(31800);
  expect(extra.amounts.ahvIveo.amount).toBe(58300);
  expect(ordinary.amounts.alv.amount).toBe(6600);
  expect(ordinary.amounts.bvg).toEqual({ amount: 16058, status: 'estimate' });
  expect(ordinary.amounts.nbu).toEqual({ amount: 5300, status: 'estimate' });
  expect(ordinary.reserve.amount).toBeNull();
  expect(payrollForMonth(profile, '2027-07').net).toBeNull();
  profile.payroll.years[2027] = {
    ...settings,
    sources: [
      { ...defaultSource(), amount: 191000 },
      { ...defaultSource(), type: 'self', amount: 60000 },
    ],
  };
  expect(payrollForMonth(profile, '2027-07')).toMatchObject({
    version: 'ch-2027.1',
    amounts: { bvg: { amount: 0 }, ahvIveo: { amount: 14631 } },
  });

  settings.sources = [{ ...defaultSource(), amount: 500000, extraMonth: 12 }];
  const single = payrollForMonth(profile, '2026-12');
  settings.sources[0] = {
    ...settings.sources[0],
    amount: single.averageNet,
    mode: 'net',
  };
  expect(payrollForMonth(profile, '2026-12').gross).toBe(single.gross);

  settings.sources = [{ ...defaultSource(), amount: 90000, type: 'self' }];
  expect(payrollForMonth(profile, '2026-07').amounts.ahvIveo).toEqual({
    amount: 4834,
    status: 'estimate',
  });
  settings.sources[0].amount = 50000;
  expect(payrollForMonth(profile, '2026-07').amounts.ahvIveo.amount).toBe(4417);
  settings.sources[0].selfMinimumCovered = true;
  expect(payrollForMonth(profile, '2026-07').amounts.ahvIveo.amount).toBe(2685);

  settings.sources = [
    { ...defaultSource(), amount: 150000, type: 'apprentice' },
  ];
  settings.birthYear = 2009;
  expect(payrollForMonth(profile, '2026-07').amounts.ahvIveo.amount).toBe(0);
  settings.birthYear = 1961;
  settings.referenceMonth = '2026-06';
  expect(payrollForMonth(profile, '2026-06').amounts.alv.amount).toBe(1650);
  expect(payrollForMonth(profile, '2026-07').amounts.alv.amount).toBe(0);
  expect(payrollForMonth(profile, '2026-07').amounts.ahvIveo.amount).toBe(530);
});

test('reserve uses only credited withholding, keeps explicit zero and allocates rappen', async () => {
  const { taxReserve, withholdingTax } =
    await import('../js/modules/payroll-tax.mjs');
  expect(
    taxReserve({ taxMode: 'mixed', ordinary: null, credit: 100 }, 1).amount,
  ).toBeNull();
  expect(
    taxReserve({ taxMode: 'mixed', ordinary: 100, credit: 101 }, 1).amount,
  ).toBe(0);
  expect(taxReserve({ taxMode: 'withholding', ordinary: null }, 1).amount).toBe(
    0,
  );
  const settings = { taxMode: 'mixed', ordinary: 12345, credit: 20 };
  expect(
    Array.from(
      { length: 12 },
      (_, i) => taxReserve(settings, i + 1).amount,
    ).reduce((a, b) => a + b),
  ).toBe(12325);
  expect(withholdingTax({ withholding: 0, extraTax: null }, false)).toEqual({
    status: 'manual',
    amount: 0,
  });
  expect(
    withholdingTax({ withholding: 0, extraTax: null }, true).amount,
  ).toBeNull();
});

test('unknown reserve is explicit, manual reserve is counted once, backup and offline preserve payroll', async ({
  page,
  context,
}) => {
  await start(page);
  await nav(page, 'Einstellungen');
  const form = page.locator('#payrollForm');
  await form.locator('[name=enable]').check();
  await form.locator('[name=birthYear]').fill('1990');
  await form.locator('[name=canton]').selectOption('ZH');
  await form.locator('[name=taxMode]').selectOption('mixed');
  await form.locator('[name=amount]').fill('2000');
  await form.locator('[name=withholding]').fill('100');
  await form.locator('[name=bvg]').fill('0');
  await form.locator('[name=nbu]').fill('0');
  await form.getByRole('button', { name: 'Lohnprofil speichern' }).click();
  await nav(page, 'Budget');
  await expect(page.locator('#budgetTotal')).toHaveText('—');
  await expect(page.locator('#budgetRecurring')).toContainText(
    'Budget unvollständig',
  );
  await nav(page, 'Dashboard');
  await expect(page.locator('#net')).toHaveText(chf(1772));
  await expect(page.locator('#dashBudget')).toHaveText('—');

  await nav(page, 'Einstellungen');
  await form.locator('[name=ordinary]').fill('2400');
  await form.locator('[name=credit]').fill('600');
  await form.getByRole('button', { name: 'Lohnprofil speichern' }).click();
  await nav(page, 'Dashboard');
  await expect(page.locator('#dashBudget')).toHaveText(chf(1420.92));
  await expect(page.locator('#spend')).toHaveText(chf(0));
  await page.locator('[data-pay="budget:payroll:tax-reserve"]').click();
  await expect(page.locator('#spend')).toHaveText(chf(150));
  await page.locator('#dashMode').selectOption('total');
  await expect(page.locator('#spend')).toHaveText(chf(1420.92));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#net')).toHaveText(chf(1772));
  await expect(page.locator('#dashBudget')).toHaveText(chf(1420.92));

  await page.clock.setFixedTime(new Date('2026-08-02T10:00:00Z'));
  await page.reload();
  await page.locator('#dashMonth').fill('2026-07');
  await expect(page.locator('#net')).toHaveText(chf(1772));
  await nav(page, 'Einstellungen');
  const download = page.waitForEvent('download');
  await page.locator('#export').click();
  const buffer = await readFile(await (await download).path());
  const backup = JSON.parse(buffer);
  expect(
    backup.months.find((row) => row.month === '2026-07').payrollDetails.version,
  ).toBe('ch-2026.1');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#importFile').setInputFiles({
    name: 'payroll.json',
    mimeType: 'application/json',
    buffer,
  });
  await expect(page.locator('#view-dashboard')).toBeVisible();
  await expect
    .poll(
      async () =>
        (await savedState(page)).state.profiles[0].payroll.years[2026].canton,
    )
    .toBe('ZH');
});
