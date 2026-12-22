const { test, expect } = require('@playwright/test');
const { finishSetup, nav, chf, createExpense, payment } = require('./helpers');

test('zurichDate handles midnight, month/year rollovers and DST transitions without UTC drift', async () => {
  const { zurichDate, nextMonth } = await import('../js/modules/months.mjs');
  const { previousMonth } = await import('../js/modules/dashboard.mjs');
  const { validDate, validMonth } = await import('../js/modules/finance.mjs');

  // Month boundary in summer (CEST, UTC+2): midnight is 22:00Z.
  expect(zurichDate(new Date('2026-06-30T21:59:59Z'))).toBe('2026-06-30');
  expect(zurichDate(new Date('2026-06-30T22:00:00Z'))).toBe('2026-07-01');

  // Year boundary in winter (CET, UTC+1): midnight is 23:00Z.
  expect(zurichDate(new Date('2026-12-31T22:59:59Z'))).toBe('2026-12-31');
  expect(zurichDate(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01-01');

  // DST spring forward (2026-03-29: CET -> CEST).
  expect(zurichDate(new Date('2026-03-28T22:59:59Z'))).toBe('2026-03-28');
  expect(zurichDate(new Date('2026-03-28T23:00:00Z'))).toBe('2026-03-29');
  expect(zurichDate(new Date('2026-03-29T21:59:59Z'))).toBe('2026-03-29');
  expect(zurichDate(new Date('2026-03-29T22:00:00Z'))).toBe('2026-03-30');

  // DST fall back (2026-10-25: CEST -> CET).
  expect(zurichDate(new Date('2026-10-24T21:59:59Z'))).toBe('2026-10-24');
  expect(zurichDate(new Date('2026-10-24T22:00:00Z'))).toBe('2026-10-25');
  expect(zurichDate(new Date('2026-10-25T22:59:59Z'))).toBe('2026-10-25');
  expect(zurichDate(new Date('2026-10-25T23:00:00Z'))).toBe('2026-10-26');

  // Calendar month arithmetic across year boundaries.
  expect(nextMonth('2026-12')).toBe('2027-01');
  expect(previousMonth('2027-01')).toBe('2026-12');
  expect(validDate('2026-02-28')).toBe(true);
  expect(validDate('2026-02-29')).toBe(false);
  expect(validMonth('2026-12')).toBe(true);
});

test('negative UTC offset device (America/New_York) agrees on Europe/Zurich month, dates and labels', async ({
  browser,
}) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  const page = await context.newPage();
  try {
    // 2026-06-30 18:15 EDT (New York) = 2026-07-01 00:15 CEST (Zurich).
    await page.clock.setFixedTime(new Date('2026-06-30T22:15:00Z'));
    await page.goto('/');
    await finishSetup(page);

    await expect(page.locator('#dashMonth')).toHaveValue('2026-07');
    await nav(page, 'Budget');
    await expect(page.locator('#budgetMonth')).toHaveValue('2026-07');
    await expect(page.locator('#budgetDate')).toHaveValue('2026-07-01');

    await nav(page, 'Ausgaben');
    await expect(page.locator('#exMonth')).toHaveValue('2026-07');
    await page.locator('#quickExpense').click();
    await expect(page.locator('#exDate')).toHaveValue('2026-07-01');
    await createExpense(page, {
      value: 25,
      date: '2026-07-01',
      type: 'recurring',
      count: 1,
    });
    await nav(page, 'Home');
    await payment(page, '[data-budget-pay^="exp-"]');
    await expect(page.locator('#spend')).toHaveText(chf(25));

    await nav(page, 'Historie');
    await expect(page.locator('#historyMonth')).toHaveValue('2026-07');
    await page.locator('#actualSaved').fill('100');
    await page.locator('#saveHistory').click();
    await expect(page.locator('#historyChart')).toContainText('Jul');
    await expect(page.locator('#historyChart')).not.toContainText('Jun');
    expect(await page.pageErrors()).toEqual([]);
  } finally {
    await context.close();
  }
});

test('positive UTC offset device (Asia/Tokyo) follows Europe/Zurich across year boundary', async ({
  browser,
}) => {
  const context = await browser.newContext({ timezoneId: 'Asia/Tokyo' });
  const page = await context.newPage();
  try {
    // 2027-01-01 01:30 JST (Tokyo) = 2026-12-31 17:30 CET (Zurich).
    await page.clock.setFixedTime(new Date('2026-12-31T16:30:00Z'));
    await page.goto('/');
    await finishSetup(page);

    await expect(page.locator('#dashMonth')).toHaveValue('2026-12');
    await expect(page.locator('#dashBudget')).toHaveText(chf(1270.92));

    await nav(page, 'Ausgaben');
    await expect(page.locator('#exMonth')).toHaveValue('2026-12');
    await page.locator('#quickExpense').click();
    await expect(page.locator('#exDate')).toHaveValue('2026-12-31');

    // Cross midnight in Europe/Zurich (2026-12-31T23:05:00Z = 2027-01-01 00:05 CET).
    await page.clock.setFixedTime(new Date('2026-12-31T23:05:00Z'));
    await page.reload();
    await expect(page.locator('#view-dashboard')).toBeVisible();
    await expect(page.locator('#dashMonth')).toHaveValue('2027-01');
    // Standard Serafe drops from CHF 27.92 (2026) to CHF 26.00 (2027).
    await expect(page.locator('#dashBudget')).toHaveText(chf(1269));

    await nav(page, 'Ausgaben');
    await expect(page.locator('#exMonth')).toHaveValue('2027-01');
    await page.locator('#quickExpense').click();
    await expect(page.locator('#exDate')).toHaveValue('2027-01-01');
    expect(await page.pageErrors()).toEqual([]);
  } finally {
    await context.close();
  }
});
