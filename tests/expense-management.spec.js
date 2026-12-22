const { finishSetup, homeMode } = require('./helpers');
const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');
const { start, nav, chf, amount, savedState } = require('./helpers');

async function add(
  page,
  name,
  value,
  date,
  category = 'sys-food',
  type = 'regular',
  note = '',
) {
  await page.locator('#exName').fill(name);
  await page.locator('#exAmount').fill(String(value));
  await page.locator('#exDate').fill(date);
  await page.locator('#exCategory').selectOption(category);
  await page.locator('#exType').selectOption(type);
  await page.locator('#exNote').fill(note);
  await page.locator('#expenseForm [type="submit"]').click();
  await expect(page.locator('#exAmount')).toHaveValue('');
  await expect(page.locator('#expenseApp')).toHaveAttribute(
    'aria-busy',
    'false',
  );
}

async function backup(page) {
  await nav(page, 'Einstellungen');
  const download = page.waitForEvent('download');
  await page.locator('#export').click();
  return JSON.parse(await readFile(await (await download).path(), 'utf8'));
}

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

test('title and note search combine with category, type, CHF bounds, period and all sorting directions', async ({
  page,
}) => {
  await start(page);
  await nav(page, 'Ausgaben');
  await add(page, 'Monat Markt', 75.5, '2026-06-11');
  await add(
    page,
    'Obst',
    35.25,
    '2026-07-15',
    'sys-food',
    'regular',
    'MARKT Notiz',
  );
  await add(page, 'Markt klein', 10, '2026-07-12');
  await add(page, 'Markt Restaurant', 40, '2026-07-13', 'sys-restaurants');
  await add(page, 'Markt Sonderkauf', 50, '2026-07-14', 'sys-food', 'one-time');
  await page.locator('#exMonth').fill('2026-06');
  await expect(page.locator('#exCount')).toHaveText('1');
  await page.locator('#exEndMonth').fill('2026-07');
  await expect(page.locator('#exFilteredCount')).toHaveText('5');
  await page.locator('#exSearch').fill('markt');
  await page.locator('#exFilter').selectOption('sys-food');
  await page.locator('#exFilterType').selectOption('regular');
  await amount(page, '#exMin', 30);
  await amount(page, '#exMax', 80);
  await expect(page.locator('#exFilteredCount')).toHaveText('2');
  await expect(page.locator('#exFilteredTotal')).toHaveText(chf(110.75, 2));
  const first = page.locator('.expense-table tbody tr').first();
  for (const [sort, expected] of [
    ['newest', 'Obst'],
    ['oldest', 'Monat Markt'],
    ['high', 'Monat Markt'],
    ['low', 'Obst'],
  ]) {
    await page.locator('#exSort').selectOption(sort);
    await expect(first).toContainText(expected);
  }
  await page.locator('#exClear').click();
  await expect(page.locator('#exSearch')).toHaveValue('');
  await expect(page.locator('#exEndMonth')).toHaveValue('');
  await expect(page.locator('#exFilteredCount')).toHaveText('4');
  await expect(page.locator('#exFilteredTotal')).toHaveText(chf(135.25, 2));
});

test('archived categories retain IDs and history, allow legacy edits and can be restored', async ({
  page,
}) => {
  await start(page);
  await nav(page, 'Einstellungen');
  await page.locator('#settingsCategories:not([open]) > summary').click();
  await page.locator('#settingsCategoryName').fill('Archivtest');
  await page.locator('#settingsCategoryForm button').click();
  await expect(page.locator('#settingsCategoryList')).toContainText('Archivtest');
  const id = await page.locator('[data-category-name="Archivtest"]').getAttribute('data-category-archive');
  await nav(page, 'Ausgaben');
  await add(page, 'Beleg', 21.25, '2026-07-01', id);
  await nav(page, 'Einstellungen');
  if (!(await page.locator('#settingsCategories').evaluate((el) => el.open))) await page.locator('#settingsCategories > summary').click();
  await page.locator('[data-category-archive="' + id + '"]').click();
  await require('./helpers').confirmAction(page);
  await nav(page, 'Ausgaben');
  await expect(
    page.locator('#exCategory option[value="' + id + '"]'),
  ).toHaveCount(0);
  await expect(
    page.locator('#exFilter option[value="' + id + '"]'),
  ).toHaveCount(1);
  await page.locator('[data-ex-edit]').click();
  await expect(page.locator('#exCategory')).toHaveValue(id);
  await page.locator('#exCancel').click();
  await page.reload();
  await nav(page, 'Ausgaben');
  await expect(
    page.locator('#exCategory option[value="' + id + '"]'),
  ).toHaveCount(0);
  await expect(page.locator('.expense-table')).toContainText('Archivtest');
  await nav(page, 'Einstellungen');
  if (!(await page.locator('#settingsCategories').evaluate((el) => el.open))) await page.locator('#settingsCategories > summary').click();
  await page.locator('[data-category-archive="' + id + '"]').click();
  await nav(page, 'Ausgaben');
  await expect(
    page.locator('#exCategory option[value="' + id + '"]'),
  ).toHaveCount(1);
  expect((await savedState(page)).expenses[0].categoryId).toBe(id);
});

test('manual recurring confirmation is unique, leaves Gesamt unchanged and survives schedule deletion', async ({
  page,
}) => {
  await start(page);
  await nav(page, 'Ausgaben');
  await add(
    page,
    'Internet',
    49.9,
    '2026-07-01',
    'sys-communication',
    'recurring',
  );
  await expect(page.locator('#exScheduled')).toHaveText(chf(49.9, 2));
  await expect(page.locator('#exPaid')).toHaveText(chf(0, 2));
  await add(page, 'Zusätzlich', 12.35, '2026-07-01', 'sys-other');
  await expect(page.locator('#exExtra')).toHaveText(chf(12.35, 2));
  await expect(page.locator('#exTotal')).toHaveText(chf(12.35, 2));
  await nav(page, 'Home');
  await homeMode(page, 'total');
  await expect(page.locator('#spend')).not.toHaveText('—');
  const dashboard = await page.locator('#spend').innerText();
  await nav(page, 'Ausgaben');
  await page.locator('[data-confirm-payment]').evaluate((button) => {
    button.click();
    button.click();
  });
  await expect(page.locator('#exPaid')).toHaveText(chf(49.9, 2));
  await expect(page.locator('#exRemaining')).toHaveText(chf(0, 2));
  await expect(page.locator('#exExtra')).toHaveText(chf(12.35, 2));
  await expect(page.locator('#exTotal')).toHaveText(chf(62.25, 2));
  const paid = (await savedState(page)).expenses.filter(
    (row) => row.type === 'recurring-payment',
  );
  expect(paid).toHaveLength(1);
  expect(paid[0]).toMatchObject({
    categoryId: 'sys-communication',
    amount: 49.9,
    paymentMonth: '2026-07',
    date: '2026-07-01',
  });
  await nav(page, 'Home');
  await homeMode(page, 'actual');
  await expect(page.locator('#spend')).toHaveText(chf(62.25));
  await homeMode(page, 'total');
  await expect(page.locator('#spend')).toHaveText(dashboard);
  await nav(page, 'Ausgaben');
  const plan = page
    .getByRole('row')
    .filter({ hasText: 'Internet' })
    .filter({ has: page.locator('[data-ex-edit]') });
  await plan.locator('[data-ex-edit]').click();
  await page.locator('#exAmount').fill('60');
  await page.locator('#expenseForm [type="submit"]').click();
  await expect(page.locator('#exScheduled')).toHaveText(chf(60, 2));
  await expect(page.locator('#exPaid')).toHaveText(chf(49.9, 2));
  await plan.locator('[data-ex-del]').click();
  await require('./helpers').confirmAction(page);
  await expect(page.locator('#exScheduled')).toHaveText(chf(0, 2));
  await expect(page.locator('#exPaid')).toHaveText(chf(49.9, 2));
  await page.locator('[data-undo-payment]').first().click();
  await require('./helpers').confirmAction(page);
  await expect(page.locator('#exPaid')).toHaveText(chf(0, 2));
  expect((await savedState(page)).expenses).toMatchObject([
    { name: 'Zusätzlich', type: 'regular' },
  ]);
});

test('Zurich year boundary and skipped months preserve profile snapshots, real facts and editable history', async ({
  page,
}) => {
  await start(page);
  await page.clock.setFixedTime(new Date('2026-12-31T22:50:00Z'));
  await page.reload();
  await amount(page, '#gross', 5000);
  await nav(page, 'Budget');
  await page.locator('[data-budget-view="plan"]').click();
  await amount(page, '[data-rowamount="food"]', 222);
  await nav(page, 'Ausgaben');
  await add(page, 'Dezember', 15, '2026-12-31');
  await add(page, 'Februar', 25, '2027-02-05');
  await nav(page, 'Historie');
  await page.locator('#historyMonth').fill('2026-12');
  await page.locator('#actualSaved').fill('42.13');
  await page.locator('#saveHistory').click();
  await nav(page, 'Einstellungen');
  await page.locator('#newProfile').click();
  await finishSetup(page);
  const second = await page.locator('#profileSelect').inputValue();
  await page.locator('#topProfile').selectOption('default');

  await page.clock.setFixedTime(new Date('2026-12-31T23:01:00Z'));
  await page.reload();
  await expect(page.locator('#view-dashboard')).toBeVisible();
  await page.clock.setFixedTime(new Date('2027-03-01T00:00:00Z'));
  await page.reload();
  await amount(page, '#gross', 6500);

  await nav(page, 'Historie');
  await page.locator('#historyMonth').fill('2026-12');
  await expect(page.locator('[data-month-total="gross"]')).toHaveText(
    chf(5000, 2),
  );
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    chf(15, 2),
  );
  await expect(page.locator('[data-month-total="actualSavings"]')).toHaveText(
    chf(42.13, 2),
  );
  await page.locator('#historySnapshot summary').click();
  await page.locator('#historySnapshotForm [name="gross"]').fill('5100');
  await page.locator('#historySnapshotForm [name="net"]').fill('4000');
  await page.locator('#historySnapshotForm [name="tax"]').fill('650');
  await page
    .locator('[data-budget-id="food"] [name="line-amount"]')
    .fill('300');
  await page.locator('#historySnapshotForm [type="submit"]').click();
  await expect(page.locator('[data-month-total="plannedSavings"]')).toHaveText(
    chf(2679.08, 2),
  );

  await page.locator('#historyMonth').fill('2027-02');
  await expect(page.locator('#historyCarried')).toContainText('2027-01');
  await expect(page.locator('[data-month-total="gross"]')).toHaveText(
    chf(5000, 2),
  );
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    chf(25, 2),
  );
  await expect(page.locator('[data-month-total="actualSavings"]')).toHaveText(
    '—',
  );

  await nav(page, 'Ausgaben');
  await page.locator('#exMonth').fill('2026-12');
  await page.locator('[data-ex-edit]').click();
  await page.locator('#exAmount').fill('27.50');
  await page.locator('#expenseForm [type="submit"]').click();
  await expect(page.locator('#exFilteredTotal')).toHaveText(chf(27.5, 2));
  await nav(page, 'Historie');
  await page.locator('#historyMonth').fill('2026-12');
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    chf(27.5, 2),
  );
  await expect(page.locator('[data-month-total="plannedSavings"]')).toHaveText(
    chf(2679.08, 2),
  );

  const data = await backup(page);
  expect(data.version).toBe(4);
  expect(data.observedMonth).toBe('2027-03');
  const months = data.months.filter((row) => row.month >= '2026-12');
  expect(months.map((row) => [row.profileId, row.month])).toEqual([
    ['default', '2026-12'],
    ['default', '2027-01'],
    ['default', '2027-02'],
    [second, '2026-12'],
    [second, '2027-01'],
    [second, '2027-02'],
  ]);
  expect(months[0].payroll).toMatchObject({
    gross: 510000,
    net: 400000,
    tax: 65000,
    alv: 5500,
  });
  expect(months[0].budget.find((row) => row.id === 'food').amount).toBe(30000);
  expect(months[1].budget.find((row) => row.id === 'serafe').amount).toBe(2600);
  expect(months[3].payroll.gross).toBe(97000);

  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#importFile').setInputFiles({
    name: 'months.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await expect(page.locator('#view-dashboard')).toBeVisible();
  expect(await backup(page)).toEqual(data);
});

test('v2 backup restores unnamed operations without manufacturing old snapshots', async ({
  page,
}) => {
  await start(page);
  await nav(page, 'Ausgaben');
  await add(page, '', 8.25, '2026-06-20', 'sys-food', 'regular', 'alter Beleg');
  const original = await backup(page);
  const { state, expenseData } = original;
  for (const profile of state.profiles) {
    delete profile.archivedCategories;
    delete profile.retainedCategories;
  }
  delete expenseData.expenses[0].name;
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#importFile').setInputFiles({
    name: 'version-2.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 2, state, expenseData })),
  });
  await expect(page.locator('#view-dashboard')).toBeVisible();
  const exported = await backup(page);
  expect(exported.version).toBe(4);
  expect(exported.months).toEqual([]);
  expect(exported.expenseData).toEqual(expenseData);
  await nav(page, 'Historie');
  await page.locator('#historyMonth').fill('2026-06');
  await expect(page.locator('[data-month-total="gross"]')).toHaveText('—');
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    chf(8.25, 2),
  );
});

test('opening a native v2 database upgrades in place and preserves profile data and expenses', async ({
  page,
}) => {
  const { newState } = await import('../js/modules/state.mjs');
  await page.clock.setFixedTime(new Date('2026-06-30T22:15:00Z'));
  await page.goto('/icon-192.png');
  const state = newState();
  state.onboarded = true;
  state.profiles[0].gross = 5320;
  delete state.profiles[0].archivedCategories;
  delete state.profiles[0].retainedCategories;
  await page.evaluate(
    (state) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('swiss-budget-expenses', 2);
        open.onupgradeneeded = () => {
          const db = open.result;
          const app = db.createObjectStore('state');
          app.add({ state, revision: 7 }, 'app');
          app.add(7, 'revision');
          const expenses = db.createObjectStore('expenses', { keyPath: 'id' });
          expenses.createIndex('profileId', 'profileId');
          expenses.createIndex('profileDate', ['profileId', 'date']);
          expenses.createIndex('profileTypeDate', [
            'profileId',
            'type',
            'date',
          ]);
          expenses.add({
            id: 'v2-expense',
            profileId: 'default',
            date: '2026-07-01',
            type: 'regular',
            amount: 12.25,
            categoryId: 'sys-food',
            note: 'vor dem Upgrade',
          });
          db.createObjectStore('categories', { keyPath: 'id' }).createIndex(
            'profileId',
            'profileId',
          );
        };
        open.onsuccess = () => {
          open.result.close();
          resolve();
        };
        open.onerror = () => reject(open.error);
      }),
    state,
  );
  await page.goto('/');
  await expect(page.locator('#gross')).toHaveValue('5320');
  await nav(page, 'Ausgaben');
  await expect(page.locator('#exFilteredTotal')).toHaveText(chf(12.25, 2));
  await expect(page.locator('.expense-table')).toContainText('vor dem Upgrade');
  const exported = await backup(page);
  expect(exported.observedMonth).toBe('2026-07');
  expect(exported.months).toEqual([]);
  expect(exported.expenseData.expenses[0].id).toBe('v2-expense');
});

test('skipped months inherit a frozen plan from each previous month and distinguish zero from unknown', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-15T12:00:00Z'));
  await page.goto('/');
  await finishSetup(page);
  await amount(page, '#gross', 5000);
  await expect(page.locator('#net')).toHaveText(chf(4455));

  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
  await page.reload();
  await expect(page.locator('#net')).toHaveText(chf(4455));
  await amount(page, '#gross', 6000);
  await expect(page.locator('#net')).toHaveText(chf(5346));
  await nav(page, 'Budget');
  await page.locator('[data-budget-view="plan"]').click();
  await amount(page, '[data-rowamount="food"]', 210);
  await nav(page, 'Ausgaben');
  await add(
    page,
    'Künftiger Plan',
    80,
    '2027-02-01',
    'sys-communication',
    'recurring',
  );

  await page.clock.setFixedTime(new Date('2027-03-15T12:00:00Z'));
  await page.reload();
  await expect(page.locator('#gross')).toHaveValue('6000');
  await amount(page, '#gross', 7000);
  await expect(page.locator('#net')).toHaveText(chf(6237));
  await nav(page, 'Historie');
  await page.locator('#historyMonth').fill('2026-10');
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    '—',
  );
  await page.locator('#historyMonth').fill('2026-11');
  await expect(page.locator('[data-month-total="gross"]')).toHaveText(
    chf(5000, 2),
  );
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    chf(0, 2),
  );
  await page.locator('#historyMonth').fill('2027-02');
  await expect(page.locator('#historyCarried')).toContainText('2027-01');
  await expect(page.locator('[data-month-total="gross"]')).toHaveText(
    chf(6000, 2),
  );
  await expect(page.locator('[data-month-total="net"]')).toHaveText(
    chf(5346, 2),
  );
  await expect(page.locator('[data-month-total="actualExpenses"]')).toHaveText(
    chf(0, 2),
  );

  const { months } = await backup(page);
  const [nov, dec, jan, feb] = months;
  expect(months.map((row) => row.carriedFrom)).toEqual([
    null,
    null,
    '2026-12',
    '2027-01',
  ]);
  expect(nov.payroll.gross).toBe(500000);
  expect(dec.payroll.gross).toBe(600000);
  expect(dec.budget.find((row) => row.id === 'serafe').amount).toBe(2792);
  for (const carried of [jan, feb]) {
    expect(carried.payroll).toEqual(dec.payroll);
    expect(carried.budget).toEqual(
      dec.budget.map((row) =>
        row.id === 'serafe' ? { ...row, amount: 2600 } : row,
      ),
    );
    expect(carried.recurring).toEqual(dec.recurring);
  }
});
