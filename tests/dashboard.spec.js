const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');
const {
  start,
  nav,
  chf,
  amount,
  createExpense,
  savedState,
} = require('./helpers');

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

test('rappen, stable category IDs, rankings, incomplete history and comparable differences', async () => {
  const { dashboard, previousMonth, comparison, difference } =
    await import('../js/modules/dashboard.mjs');
  const { budgetCategory } = await import('../js/modules/months.mjs');
  expect(previousMonth('2027-01')).toBe('2026-12');
  expect(budgetCategory({ id: 'custom-exp-cat-42' })).toBe('cat-42');
  const base = {
    payroll: { net: 15000 },
    budget: [
      { id: 'food', amount: 10001 },
      { id: 'custom', categoryId: 'old', amount: 500 },
    ],
    recurring: [{ id: 'r', categoryId: 'sys-food', amount: 10.02 }],
  };
  const rows = [
    {
      type: 'recurring-payment',
      categoryId: 'sys-food',
      scheduleId: 'r',
      amount: 9.99,
    },
    { type: 'regular', categoryId: 'old', amount: 20.02 },
    { type: 'one-time', categoryId: 'old', amount: 0.01 },
  ];
  const actual = dashboard(base, rows, 'actual');
  expect(actual).toMatchObject({
    remaining: 10501,
    planned: 11503,
    plannedSavings: 3497,
    spending: 3002,
    balance: 11998,
  });
  expect(actual.ranked.map((item) => item.amount)).toEqual([2003, 999]);
  expect(actual.transactions.map((item) => item.amount)).toEqual([
    2002, 999, 1,
  ]);
  expect(actual.categories.get('old')).toMatchObject({
    delta: 1503,
    percent: 300.6,
    remaining: -1503,
  });
  expect(dashboard(base, rows, 'budget').balance).toBe(3497);
  const total = dashboard(base, rows, 'total');
  expect(total.balance).toBe(1494);
  expect(total.ranked.map((item) => item.amount)).toEqual([11003, 2503]);
  const missing = dashboard(null, [], 'actual');
  expect(missing).toMatchObject({
    balance: null,
    spending: null,
    planned: null,
  });
  expect(dashboard(null, rows, 'actual').spending).toBe(3002);
  expect(dashboard(null, rows, 'total').spending).toBeNull();
  expect(comparison(actual, missing).total).toEqual({
    delta: null,
    percent: null,
  });
  expect(comparison(actual, dashboard(base, [], 'actual')).total).toEqual({
    delta: 3002,
    percent: null,
  });
  expect(
    comparison(actual, dashboard(base, rows.slice(1), 'actual')).items.find(
      (x) => x.id === 'sys-food',
    ),
  ).toMatchObject({ delta: 999, percent: null });
  expect(difference(100, 200)).toEqual({ delta: -100, percent: -50 });
});

test('Budget payment is unique and frozen, modes and links agree, undo restores actual', async ({
  page,
}) => {
  await start(page);
  const spend = page.locator('#spend'),
    mode = page.locator('#dashMode');
  await expect(mode).toHaveValue('actual');
  await expect(spend).toHaveText(chf(0));
  await expect(page.locator('#left')).toHaveText(chf(864.27));
  await expect(page.locator('.dash-ring')).toHaveCount(0);
  await expect(page.locator('#dashSource')).toContainText('Laufender');
  await page.locator('[data-pay="budget:food"]').evaluate((el) => {
    el.click();
    el.click();
  });
  await expect(spend).toHaveText(chf(250));
  expect((await savedState(page)).expenses).toHaveLength(1);
  await nav(page, 'Budget');
  await amount(page, '[data-rowamount=food]', 300.01);
  await expect(page.locator('[data-rowamount=food] + small')).toContainText(
    chf(250),
  );
  await nav(page, 'Ausgaben');
  await createExpense(page, { value: 12.23, count: 1 });
  await nav(page, 'Dashboard');
  await expect(spend).toHaveText(chf(262.23));
  await expect(page.locator('.dash-ring button')).toContainText('100.0%');
  await expect(page.locator('[data-block=variance]')).toContainText(chf(37.78));
  await mode.selectOption('budget');
  await expect(spend).toHaveText(chf(1320.93));
  await mode.selectOption('total');
  await expect(spend).toHaveText(chf(1333.16));
  await mode.selectOption('actual');
  await page.locator('.dash-ring circle').dispatchEvent('click');
  await expect(page.locator('#exFilter')).toHaveValue('sys-food');
  await expect(page.locator('#exFilteredCount')).toHaveText('2');
  await nav(page, 'Dashboard');
  await page.locator('[data-block=transactions] button').first().click();
  await expect(page.locator('#exFilteredCount')).toHaveText('1');
  await expect(page.locator('#exFilteredTotal')).toHaveText(chf(250, 2));
  await nav(page, 'Dashboard');
  page.once('dialog', (d) => d.accept());
  await page.locator('[data-revoke]').click();
  await expect(spend).toHaveText(chf(12.23));
  await expect(page.locator('#left')).toHaveText(chf(852.04));
});

test('January snapshot keeps carried data, historical confirmations and year comparison', async ({
  page,
}) => {
  await start(page);
  await page.clock.setFixedTime(new Date('2027-02-01T12:00:00Z'));
  await page.reload();
  await amount(page, '#gross', 5000);
  await page.locator('#dashMonth').fill('2027-01');
  await expect(page.locator('#dashSource')).toContainText('2026-12');
  await expect(page.locator('#dashBudget')).toHaveText(chf(1269));
  await expect(page.locator('#net')).toHaveText(chf(864.27));
  await expect(page.locator('#gross')).toBeHidden();
  await page.locator('#dashMode').selectOption('budget');
  await expect(page.locator('[data-block=compare] .line').nth(2)).toContainText(
    '-1.92',
  );
  await page.locator('#dashMode').selectOption('actual');
  await page.locator('#dashDate').fill('2027-01-10');
  await page.locator('[data-pay="budget:serafe"]').click();
  await expect(page.locator('#spend')).toHaveText(chf(26));
  await expect(page.locator('[data-block=compare] .line').nth(2)).toContainText(
    '26 · —',
  );
  await nav(page, 'Historie');
  await page.locator('#historyMonth').fill('2027-01');
  await expect(page.locator('[data-month-total=actualExpenses]')).toHaveText(
    chf(26, 2),
  );
  await nav(page, 'Dashboard');
  await page.locator('#dashMonth').fill('2026-06');
  await expect(page.locator('#dashBudget')).toHaveText('—');
  await expect(page.locator('#spend')).toHaveText('—');
  await expect(page.locator('[data-block=goal]')).not.toContainText(
    'Notgroschen',
  );
  await page.locator('#dashMonth').fill('2027-02');
  await expect(page.locator('#spend')).toHaveText(chf(0));
});

test('archived category, layout and confirmed payment survive profile changes and JSON round trip', async ({
  page,
}) => {
  await start(page);
  await nav(page, 'Budget');
  page.once('dialog', (d) => d.accept('Archiv Test'));
  await page.locator('#addCategory').click();
  await amount(page, '[data-rowamount^=custom-]', 45.01);
  await nav(page, 'Dashboard');
  await page.locator('[data-pay^="budget:custom-"]').click();
  await expect(page.locator('#spend')).toHaveText(chf(45.01));
  await nav(page, 'Budget');
  await page.locator('[data-remove^=custom-]').click();
  await nav(page, 'Dashboard');
  await expect(page.locator('[data-block=top]')).toContainText('Archiv Test');
  await page.locator('#dashSettings summary').click();
  await page.locator('[data-toggle=goal]').uncheck();
  await page.locator('[data-key=metrics][data-move="-1"]').click();
  await nav(page, 'Einstellungen');
  await page.locator('#newProfile').click();
  await nav(page, 'Dashboard');
  await expect(page.locator('[data-block=goal]')).toBeVisible();
  await expect(page.locator('#spend')).toHaveText(chf(0));
  await nav(page, 'Einstellungen');
  await page.locator('#profileSelect').selectOption('default');
  const download = page.waitForEvent('download');
  await page.locator('#export').click();
  const buffer = await readFile(await (await download).path());
  page.once('dialog', (d) => d.accept());
  await page
    .locator('#importFile')
    .setInputFiles({ name: 'dash.json', mimeType: 'application/json', buffer });
  await expect(page.locator('#spend')).toHaveText(chf(45.01));
  await expect(page.locator('#dashBlocks > :first-child')).toHaveAttribute(
    'data-block',
    'metrics',
  );
  await expect(page.locator('[data-block=goal]')).toBeHidden();
  await page.locator('#dashSettings summary').click();
  await page.locator('#dashReset').click();
  await expect(page.locator('[data-block=goal]')).toBeVisible();
  await page.locator('[data-block=top] button').click();
  await expect(page.locator('#exFilteredTotal')).toHaveText(chf(45.01, 2));
});

test('recurring and manual rows in one category are individually payable and reversible across views', async ({
  page,
}) => {
  await start(page);
  await nav(page, 'Ausgaben');
  await createExpense(page, { type: 'recurring', value: 18.04, count: 1 });
  await nav(page, 'Dashboard');
  await page.locator('[data-pay^="exp-"]').click();
  await expect(page.locator('#spend')).toHaveText(chf(18.04));
  await page.locator('[data-pay="budget:food"]').click();
  await expect(page.locator('#spend')).toHaveText(chf(268.04));
  await expect(page.locator('.dash-ring circle')).toHaveCount(1);
  await expect(page.locator('[data-block=payments]')).toContainText(
    chf(1020.92),
  );
  await nav(page, 'Ausgaben');
  await expect(page.locator('#exTotal')).toHaveText(chf(268.04, 2));
  page.once('dialog', (d) => d.accept());
  await page
    .locator('.payment-line')
    .filter({ hasText: '250.00' })
    .locator('[data-undo-payment]')
    .click();
  await expect(page.locator('#exTotal')).toHaveText(chf(18.04, 2));
  await nav(page, 'Dashboard');
  await expect(page.locator('[data-pay="budget:food"]')).toBeVisible();
  await expect(page.locator('#spend')).toHaveText(chf(18.04));
});
