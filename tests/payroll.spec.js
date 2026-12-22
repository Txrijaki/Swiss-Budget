const { income, homeMode, payment } = require('./helpers');
const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');
const { start, nav, chf, savedState } = require('./helpers');

test('payroll estimates youth BVG and preserves fixed deductions in the 13th month', async () => {
  const { defaultPayrollYear, defaultSource, payrollForMonth } =
    await import('../js/modules/payroll.mjs');
  const settings = defaultPayrollYear({});
  settings.birthYear = 2002;
  settings.taxMode = 'withholding';
  const source = { ...defaultSource(), amount: 300000, extraMonth: 12,
    withholding: 10000, extraTax: 25000, nbu: 3000, other: 2000 };
  settings.sources = [source];
  const profile = { payroll: { enabled: true, years: { 2026: settings } } };
  const month = (number) => payrollForMonth(profile, `2026-${number}`);
  expect(month('11').amounts.bvg).toEqual({ amount: 0, status: 'estimate' });
  expect(month('11').net).toBe(265800);
  source.bvg = 4000;
  source.ahvIveo = 16000;
  source.alv = 3300;
  expect(month('12').net).toBe(546700);
  source.extraTax = null;
  expect(month('12').net).toBeNull();
  source.extraTax = 0;
  expect(month('12').amounts.tax.amount).toBe(0);
  source.extraMonth = 0;
  expect(month('12').amounts.tax.amount).toBe(10000);
});

test('payroll applies the reference month and separate allowances, including retired self-employment', async () => {
  const { defaultPayrollYear, defaultSource, payrollForMonth } =
    await import('../js/modules/payroll.mjs');
  const annualAhvFor = (profile, year) =>
    Array.from({ length: 12 }, (_, i) =>
      payrollForMonth(profile, `${year}-${String(i + 1).padStart(2, '0')}`)
        .amounts.ahvIveo.amount,
    );
  // Base CHF 10'080 -> rounded down to CHF 10'000 (AHVG Art. 8 Abs. 1).
  // 2026: min(537.10, 530.00) = 530.00 (KSR Rz 3012, AHVV Art. 21 Abs. 2).
  // 2027: min(537.10, 541.00) = 537.10 (< lowest scale floor CHF 10'300).
  for (const [year, expected10080, expected10200] of [
    [2026, 53000, 54784],
    [2027, 53710, 54100],
  ]) {
    const settings = defaultPayrollYear({});
    settings.birthYear = year - 66;
    settings.sources = [{ ...defaultSource(), type: 'self', amount: 224000 }];
    const profile = { payroll: { enabled: true, years: { [year]: settings } } };
    const annual = annualAhvFor(profile, year);
    expect(annual).not.toContain(null);
    expect(annual.reduce((a, b) => a + b)).toBe(expected10080);

    // Base CHF 10'200: above 2026 scale floor (10'100 -> 547.84), below 2027 floor (10'300 -> capped at 541.00).
    settings.sources[0].amount = 225000;
    expect(annualAhvFor(profile, year).reduce((a, b) => a + b)).toBe(
      expected10200,
    );

    // Income within Freibetrag (CHF 16'800/year) -> CHF 0.
    settings.sources[0].amount = 140000;
    expect(annualAhvFor(profile, year).reduce((a, b) => a + b)).toBe(0);

    // Waiving Freibetrag on CHF 10'080/year (840/mo) caps at Mindestbeitrag in 2026 and stays 537.10 in 2027.
    settings.sources[0] = {
      ...defaultSource(),
      type: 'self',
      amount: 84000,
      retirementAllowance: false,
    };
    expect(annualAhvFor(profile, year).reduce((a, b) => a + b)).toBe(
      expected10080,
    );
  }
  const settings = defaultPayrollYear({});
  settings.birthYear = 1962;
  settings.referenceMonth = '2026-07'; // January 1962 + 64 years and six months.
  settings.sources = [
    { ...defaultSource(), amount: 200000, extraMonth: 12 },
    { ...defaultSource(), amount: 100000, retirementAllowance: false },
  ];
  const profile = { payroll: { enabled: true, years: { 2026: settings } } };
  const month = (number) => payrollForMonth(profile, `2026-${number}`);
  expect(month('07').amounts.alv.amount).toBe(3300);
  expect(month('08').amounts.alv.amount).toBe(0);
  const annualAhv = Array.from({ length: 12 }, (_, i) =>
    month(String(i + 1).padStart(2, '0')).amounts.ahvIveo.amount);
  // Monthly rounding yields one rappen more than applying 5.3% annually.
  expect(annualAhv.reduce((a, b) => a + b)).toBe(164301);
});

test('self-employed transition year splits before and after Referenzalter and preserves reverse Brutto/Netto', async () => {
  const { defaultPayrollYear, defaultSource, payrollForMonth } =
    await import('../js/modules/payroll.mjs');
  const annualAhv = (profile, year) =>
    Array.from({ length: 12 }, (_, i) =>
      payrollForMonth(profile, `${year}-${String(i + 1).padStart(2, '0')}`)
        .amounts.ahvIveo.amount,
    ).reduce((a, b) => a + b);

  // KSR Rz 3013.7: 5 months before + 7 months after Referenzalter, total below scale floor.
  // 1'620/mo -> before 8'100, after 11'340 - 9'800 = 1'540 (rounded down to 1'500), total 9'600.
  for (const [year, expected] of [
    [2026, 22083 + 8057],
    [2027, 22542 + 8057],
  ]) {
    const settings = defaultPayrollYear({});
    settings.birthYear = year - 65;
    settings.referenceMonth = `${year}-05`;
    settings.sources = [{ ...defaultSource(), type: 'self', amount: 162000 }];
    const profile = { payroll: { enabled: true, years: { [year]: settings } } };
    expect(annualAhv(profile, year)).toBe(expected);

    // Reverse Brutto <-> Netto round trip in transition year.
    const forward = payrollForMonth(profile, `${year}-07`);
    const reverseSettings = {
      ...settings,
      sources: [{ ...settings.sources[0], mode: 'net', amount: forward.averageNet }],
    };
    const reverse = payrollForMonth(
      { payroll: { enabled: true, years: { [year]: reverseSettings } } },
      `${year}-07`,
    );
    expect(Math.abs(reverse.averageNet - forward.averageNet)).toBeLessThanOrEqual(1);
    expect(Math.abs(reverse.gross - forward.gross)).toBeLessThanOrEqual(2);
  }

  // Unused Freibetrag after Referenzalter does not transfer to the period before Referenzalter.
  const unused = defaultPayrollYear({});
  unused.birthYear = 1961;
  unused.referenceMonth = '2026-05';
  unused.sources = [{ ...defaultSource(), type: 'self', amount: 120000 }];
  expect(
    annualAhv({ payroll: { enabled: true, years: { 2026: unused } } }, 2026),
  ).toBe(22083);

  // Transition year with Freibetrag waiver below scale floor never exceeds annual Mindestbeitrag.
  const waived = defaultPayrollYear({});
  waived.birthYear = 1961;
  waived.referenceMonth = '2026-01'; // 1 month before, 11 months after
  waived.sources = [
    { ...defaultSource(), type: 'self', amount: 84000, retirementAllowance: false },
  ];
  expect(
    annualAhv({ payroll: { enabled: true, years: { 2026: waived } } }, 2026),
  ).toBe(53000);

  // KSR Rz 3013.6: transition year above lowest scale uses combined total for bracket, rounded per period.
  const above = defaultPayrollYear({});
  above.birthYear = 1961;
  above.referenceMonth = '2026-11'; // 11 months before (16'500), 1 month after (1'500 - 1'400 = 100)
  above.sources = [{ ...defaultSource(), type: 'self', amount: 150000 }];
  expect(
    annualAhv({ payroll: { enabled: true, years: { 2026: above } } }, 2026),
  ).toBe(88622 + 537);

  // Cohort boundaries without referenceMonth: ambiguous years return unavailable, outside years resolve.
  const ambiguous1962 = defaultPayrollYear({});
  ambiguous1962.birthYear = 1962; // age 64 in 2026 (women 1962 reach 64y6m in 2026/2027)
  ambiguous1962.sources = [{ ...defaultSource(), amount: 300000 }];
  expect(
    payrollForMonth(
      { payroll: { enabled: true, years: { 2026: ambiguous1962 } } },
      '2026-07',
    ).amounts.ahvIveo.amount,
  ).toBeNull();
  const clear1964 = defaultPayrollYear({});
  clear1964.birthYear = 1964; // age 63 in 2027 -> unambiguously before reference age 65
  clear1964.sources = [{ ...defaultSource(), amount: 300000 }];
  expect(
    payrollForMonth(
      { payroll: { enabled: true, years: { 2027: clear1964 } } },
      '2027-07',
    ).amounts.ahvIveo.amount,
  ).toBe(15900);
});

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
    version: 'ch-2027.3',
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
  await income(page);
  const form = page.locator('#payrollForm');
  await form.locator('.payroll-extra summary').click();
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
  await nav(page, 'Home');
  await expect(page.locator('#net')).toHaveText(chf(1772));
  await expect(page.locator('#dashBudget')).toHaveText('—');

  await income(page);
  await form.locator('[name=ordinary]').fill('2400');
  await form.locator('[name=credit]').fill('600');
  await form.getByRole('button', { name: 'Lohnprofil speichern' }).click();
  await nav(page, 'Home');
  await expect(page.locator('#dashBudget')).toHaveText(chf(1420.92));
  await expect(page.locator('#spend')).toHaveText(chf(0));
  await payment(page, '[data-budget-pay="budget:payroll:tax-reserve"]');
  await expect(page.locator('#spend')).toHaveText(chf(150));
  await homeMode(page, 'total');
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
  ).toBe('ch-2026.3');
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
