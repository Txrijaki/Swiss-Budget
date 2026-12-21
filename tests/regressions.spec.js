const { finishSetup, homeMode } = require('./helpers');
const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');
const {
  FIXED_TIME,
  start,
  nav,
  chf,
  amount,
  createExpense,
  savedState,
} = require('./helpers');

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('monthly spending adds actual extras and combines recurring expenses without replacing the manual plan', async ({
  page,
}) => {
  await start(page);
  await nav(page, 'Budget');
  await amount(page, '[data-rowamount="food"]', 200);
  await expect(page.locator('#budgetTotal')).toHaveText(chf(1220.92));
  const base = 1220.92;

  await nav(page, 'Ausgaben');
  await createExpense(page, {
    value: 20,
    date: '2026-06-30',
    type: 'recurring',
    count: 1,
  });
  await createExpense(page, { value: 30, type: 'recurring', count: 1 });
  await createExpense(page, {
    value: 150,
    date: '2026-08-01',
    type: 'recurring',
    count: 1,
  });
  await createExpense(page, {
    value: 800,
    date: '2026-06-30',
    type: 'one-time',
    count: 2,
  });
  await createExpense(page, { value: 15.07, count: 2 });
  await createExpense(page, { value: 12.23, type: 'one-time', count: 3 });
  await expect(page.locator('#exTotal')).toHaveText(chf(27.3, 2));

  await nav(page, 'Home');
  await expect(page.locator('#spend')).toHaveText(chf(27.3));
  await homeMode(page, 'total');
  await expect(page.locator('#spend')).toHaveText(chf(base + 50 + 27.3));
  await expect(page.locator('#left')).toHaveText(chf(864.27 - (base + 77.3)));
  await expect(page.locator('#recommendation .notice b')).toHaveText(
    chf(base + 77.3 - 864.27),
  );
  await expect(page.locator('#distribution .line').nth(1)).toContainText(
    chf(base + 77.3),
  );

  await nav(page, 'Budget');
  await expect(page.locator('#budgetTotal')).toHaveText(chf(base + 50));
  await expect(page.locator('[data-rowamount="food"]')).toHaveValue('200');
  await expect(page.locator('#budgetRecurring')).toContainText(chf(50, 2));

  await nav(page, 'Ausgaben');
  await page
    .locator('tr', { hasText: /Regelmässig/ })
    .getByRole('button', { name: 'Bearbeiten' })
    .click();
  await page.locator('#exType').selectOption('one-time');
  await page.locator('#expenseForm button[type=submit]').click();
  await expect(page.locator('tr', { hasText: /Regelmässig/ })).toHaveCount(0);
  await nav(page, 'Budget');
  await expect(page.locator('#budgetTotal')).toHaveText(chf(base + 20));

  await nav(page, 'Ausgaben');
  await page.locator('#exMonth').fill('2026-06');
  await expect(page.locator('#exCount')).toHaveText('1');
  await expect(page.locator('[data-ex-del]')).toHaveCount(2);
  await expect(page.locator('#exDate')).toHaveValue('2026-07-01');
  page.once('dialog', (dialog) => dialog.accept());
  await page
    .locator('tr', { hasText: /Regelmässig/ })
    .getByRole('button', { name: 'Löschen' })
    .click();
  await expect(page.locator('#exCount')).toHaveText('1');
  await nav(page, 'Budget');
  await expect(page.locator('#budgetTotal')).toHaveText(chf(base));

  await page.clock.setFixedTime(new Date('2026-07-31T22:15:00Z'));
  await nav(page, 'Home');
  await expect(page.locator('#spend')).toHaveText(chf(base + 150));
});

test('settings survive reload and profiles isolate salary, plan, goal, expenses, categories and history', async ({
  page,
}) => {
  await start(page);
  await amount(page, '#gross', 5000);
  await nav(page, 'Einstellungen');
  await amount(page, '#taxRate', 7);
  await amount(page, '#socialRate', 8);
  await page.locator('#saveSettings').click();
  await expect(page.locator('#toast')).toHaveText('Gespeichert.');
  await page.reload();
  await expect(page.locator('#net')).toHaveText(chf(4250));

  await nav(page, 'Budget');
  await page.locator('[data-budget-view="plan"]').click();
  await amount(page, '[data-rowamount="food"]', 321);
  await page.locator('[data-rowname="food"]').fill('A-Lebensmittel');
  await page.locator('[data-rowname="food"]').blur();
  await nav(page, 'Sparziele');
  await page.locator('#goalName').fill('Ziel A');
  await page.locator('#saveGoal').click();
  await nav(page, 'Historie');
  await page.locator('#actualSaved').fill('25.12');
  await page.locator('#historyNote').fill('A-Historie');
  await page.locator('#saveHistory').click();
  await expect(page.locator('#historyChart .history-bar')).toHaveCount(1);

  await nav(page, 'Einstellungen');
  await page.locator('#settingsCategories:not([open]) > summary').click();
  await page.locator('#settingsCategoryName').fill('A-Kategorie');
  await page.locator('#settingsCategoryForm button').click();
  await expect(page.locator('#settingsCategoryList')).toContainText('A-Kategorie');
  await nav(page, 'Ausgaben');
  await page.locator('#exAmount').fill('34.67');
  await page.locator('#exCategory').selectOption({ label: 'A-Kategorie' });
  await page.locator('#expenseForm button[type=submit]').click();
  await expect(page.locator('#exCount')).toHaveText('1');

  await nav(page, 'Einstellungen');
  await page.locator('#newProfile').click();
  await finishSetup(page);
  const profileB = await page.locator('#profileSelect').inputValue();
  expect(profileB).not.toBe('default');
  await expect(page.locator('#profileSelect option:checked')).toHaveText(
    'Neues Profil',
  );
  await nav(page, 'Home');
  await expect(page.locator('#gross')).toHaveValue('970');
  await nav(page, 'Budget');
  await expect(page.locator('[data-rowname="food"]')).toHaveValue(
    'Lebensmittel',
  );
  await expect(page.locator('[data-rowamount="food"]')).toHaveValue('250');
  await nav(page, 'Historie');
  await expect(page.locator('#historyChart .history-bar')).toHaveCount(0);
  await expect(page.locator('#actualSaved')).toHaveValue('');
  await nav(page, 'Sparziele');
  await expect(page.locator('#goalName')).toHaveValue('Notgroschen');
  await nav(page, 'Ausgaben');
  await expect(page.locator('#exCount')).toHaveText('0');
  await expect(
    page.locator('#exCategory option', { hasText: 'A-Kategorie' }),
  ).toHaveCount(0);

  await createExpense(page, { value: 10, count: 1 });
  await nav(page, 'Historie');
  await page.locator('#actualSaved').fill('41.31');
  await page.locator('#saveHistory').click();
  await expect(page.locator('#historyTotal')).toHaveText(chf(41.31, 2));
  await page.locator('#actualSaved').fill('42.21');
  await page.locator('#saveHistory').click();
  await expect(page.locator('#historyChart .history-bar')).toHaveCount(1);
  await expect(page.locator('#historyTotal')).toHaveText(chf(42.21, 2));

  await nav(page, 'Einstellungen');
  await page.locator('#profileSelect').selectOption('default');
  await expect(page.locator('#taxRate')).toHaveValue('7');
  await expect(page.locator('#pTax')).toHaveValue('7');
  await expect(page.locator('#socialRate')).toHaveValue('8');
  await nav(page, 'Ausgaben');
  await expect(page.locator('#exTotal')).toHaveText(chf(34.67, 2));
  await nav(page, 'Historie');
  await expect(page.locator('#historyTotal')).toHaveText(chf(25.12, 2));
  await nav(page, 'Sparziele');
  await expect(page.locator('#goalName')).toHaveValue('Ziel A');

  await nav(page, 'Einstellungen');
  await page.locator('#profileSelect').selectOption(profileB);
  await page.locator('#deleteProfile').click();
  await page.locator('dialog [data-confirm]').click();
  await expect(page.locator('#profileSelect option')).toHaveCount(1);
  const data = await savedState(page);
  expect(data.expenses.map((row) => row.profileId)).toEqual(['default']);
  expect(data.categories.map((row) => row.profileId)).toEqual(['default']);
  expect(data.state.history.map((row) => row.profileId)).toEqual(['default']);
});

async function seedV1(page) {
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto('/icon-192.png');
  await page.evaluate(async () => {
    localStorage.setItem(
      'sbo_v2',
      JSON.stringify({
        lang: 'de',
        model: 'balanced',
        onboarded: true,
        gross: 4700,
        profileName: 'Alt A',
        activeProfileId: 'default',
        profiles: [
          { id: 'default', name: 'Alt A', taxRate: 3 },
          { id: 'p-old', name: 'Alt B', taxRate: 5 },
        ],
        taxRate: 6,
        amounts: { food: 44 },
        goal: { name: 'Alt-Ziel', target: 6000, saved: 35.4 },
        custom: [],
        history: [{ month: '2025-12', actual: 44.21, note: 'alt' }],
      }),
    );
    await new Promise((resolve, reject) => {
      const open = indexedDB.open('swiss-budget-expenses', 1);
      open.onupgradeneeded = () => {
        const db = open.result;
        const expenses = db.createObjectStore('expenses', { keyPath: 'id' });
        expenses.createIndex('profileId', 'profileId');
        expenses.createIndex('profileDate', ['profileId', 'date']);
        const categories = db.createObjectStore('categories', {
          keyPath: 'id',
        });
        categories.createIndex('profileId', 'profileId');
        const date = '2026-07-01';
        const common = {
          date,
          type: 'recurring',
          categoryId: 'sys-food',
          amount: 44,
          createdAt: date,
          updatedAt: date,
        };
        expenses.add({ ...common, id: 'v1-1', profileId: 'default' });
        expenses.add({ ...common, id: 'v1-2', profileId: 'p-old', amount: 17 });
      };
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        open.result.close();
        resolve();
      };
    });
  });
  await page.goto('/');
  await expect(page.locator('#recommendation b').first()).toContainText('CHF');
}

async function upload(page, data, accept = true) {
  if (accept) page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#importFile').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
}

test('v1 migration keeps profile data, versioned export round-trips, replacement and reset clear records', async ({
  page,
}) => {
  await seedV1(page);
  const old = await savedState(page);
  expect(old.state.profiles[0]).toMatchObject({
    id: 'default',
    name: 'Alt A',
    gross: 4700,
    taxRate: 6,
    amounts: { food: 0 },
  });
  expect(old.state.profiles[1]).toMatchObject({
    id: 'p-old',
    name: 'Alt B',
    gross: 970,
    taxRate: 5,
  });
  expect(old.state.history).toEqual([
    { profileId: 'default', month: '2025-12', actual: 44.21, note: 'alt' },
  ]);
  expect(old.expenses).toHaveLength(2);
  await nav(page, 'Budget');
  await expect(page.locator('#budgetRecurring')).toContainText(chf(44, 2));
  await nav(page, 'Einstellungen');
  const downloaded = page.waitForEvent('download');
  await page.locator('#export').click();
  const backup = JSON.parse(
    await readFile(await (await downloaded).path(), 'utf8'),
  );
  expect(backup).toEqual({
    version: 3,
    months: [],
    observedMonth: '2026-07',
    state: old.state,
    expenseData: { expenses: old.expenses, categories: old.categories },
  });

  const malformed = structuredClone(backup);
  malformed.expenseData.expenses[0].date = '2026-02-31';
  await upload(page, malformed, false);
  await expect(page.locator('#toast')).toHaveText(/Ungültig/);
  expect(await savedState(page)).toEqual(old);

  const replacement = structuredClone(backup);
  replacement.state.profiles.splice(1);
  replacement.expenseData.expenses.splice(1);
  await upload(page, replacement);
  await expect(page.locator('#view-dashboard')).toBeVisible();
  await expect
    .poll(async () => (await savedState(page)).expenses.map((row) => row.id))
    .toEqual(['v1-1']);

  await nav(page, 'Einstellungen');
  const legacy = {
    model: 'saver',
    gross: 8000,
    lang: 'ru',
    custom: [],
    goal: { name: 'Старая цель', target: 9000, saved: 100 },
    onboarded: true,
    activeProfileId: 'default',
    profiles: [{ id: 'default', name: 'Старый профиль' }],
  };
  await upload(page, legacy);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#gross')).toHaveValue('8000');
  expect((await savedState(page)).expenses).toEqual([]);

  await nav(page, 'Расходы');
  await createExpense(page, { value: 10, count: 1 });
  await nav(page, 'Настройки');
  await page.locator('#reset').click();
  await page.locator('dialog [data-confirm]').click();
  await expect(page.locator('#view-onboarding')).toBeVisible();
  expect(await savedState(page)).toMatchObject({
    state: {
      lang: 'de',
      onboarded: false,
      history: [],
      profiles: [{ id: 'default', gross: 970 }],
    },
    expenses: [],
    categories: [],
  });
});

test('an aborted import rolls back both sets of journal records and profile state', async ({
  page,
}) => {
  await seedV1(page);
  const before = await savedState(page);
  await nav(page, 'Einstellungen');
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, ...rest) {
      if (value.id === 'abort-me')
        throw new DOMException('Test storage failure', 'QuotaExceededError');
      return add.call(this, value, ...rest);
    };
  });
  const state = structuredClone(before.state);
  state.profiles[0].gross = 6000;
  await upload(page, {
    version: 2,
    state,
    expenseData: {
      categories: [],
      expenses: [{ ...before.expenses[0], id: 'abort-me' }],
    },
  });
  await expect(page.locator('#storageMessage')).toContainText(
    'nicht gespeichert',
  );
  expect(await savedState(page)).toEqual(before);
});

test('failed reads show an unavailable total and recovering the storage restores Dashboard', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const getAll = IDBIndex.prototype.getAll;
    IDBIndex.prototype.getAll = function (...args) {
      if (window.failRead && this.name === 'profileDate')
        throw new DOMException('Test failure', 'UnknownError');
      return getAll.apply(this, args);
    };
    window.failRead = true;
  });
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto('/');
  await finishSetup(page);
  await expect(page.locator('#actualExpenseSummary')).toContainText(
    'nicht verfügbar',
  );
  await expect(page.locator('#spend')).toHaveText('—');
  await expect(page.locator('#left')).toHaveText('—');
  await expect(page.locator('#recommendation')).toBeEmpty();
  await page.evaluate(() => {
    window.failRead = false;
  });
  await nav(page, 'Budget');
  await expect(page.locator('#budgetTotal')).not.toHaveText('—');
  await nav(page, 'Home');
  await expect(page.locator('#spend')).not.toHaveText('—');
});

test('a stale browser tab cannot overwrite the latest profile state', async ({
  page,
  context,
}) => {
  await start(page);
  const second = await context.newPage();
  await second.clock.setFixedTime(FIXED_TIME);
  await second.goto('/');
  await expect(second.locator('#view-dashboard')).toBeVisible();
  await nav(page, 'Einstellungen');
  await amount(page, '#taxRate', 9);
  await expect(second.locator('#storageMessage')).toContainText('anderen Tab');
  await amount(second, '#gross', 9200);
  const result = await savedState(page);
  expect(result.state.profiles[0]).toMatchObject({ taxRate: 9, gross: 970 });
});

test('a late Dashboard read cannot replace the newly selected profile or cross a local month boundary', async ({
  page,
}) => {
  await start(page);
  await nav(page, 'Ausgaben');
  await createExpense(page, { value: 990, count: 1 });
  await createExpense(page, { value: 30, date: '2026-08-01', count: 1 });
  await nav(page, 'Einstellungen');
  await page.locator('#newProfile').click();
  await finishSetup(page);
  await expect
    .poll(async () => (await savedState(page)).state.profiles.length)
    .toBe(2);
  const second = await page.locator('#profileSelect').inputValue();
  await page.locator('#topProfile').selectOption('default');
  await expect
    .poll(async () => (await savedState(page)).state.activeProfileId)
    .toBe('default');

  await page.addInitScript(() => {
    const property = Object.getOwnPropertyDescriptor(
      IDBTransaction.prototype,
      'oncomplete',
    );
    let held = false;
    Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
      ...property,
      set(handler) {
        if (
          held ||
          this.mode !== 'readonly' ||
          !this.objectStoreNames.contains('expenses')
        ) {
          property.set.call(this, handler);
          return;
        }
        held = true;
        property.set.call(this, (event) => {
          window.releasePeriod = () => handler.call(this, event);
        });
      },
    });
  });

  await page.reload();
  await page.waitForFunction(() => typeof window.releasePeriod === 'function');
  await nav(page, 'Einstellungen');
  await page.locator('#profileSelect').selectOption(second);
  await nav(page, 'Home');
  await expect(page.locator('#spend')).toHaveText(chf(0));
  await expect(page.locator('#dashBudget')).toHaveText(chf(1270.92));
  await page.evaluate(() => window.releasePeriod());
  await expect(page.locator('#spend')).toHaveText(chf(0));
  await expect(page.locator('#dashBudget')).toHaveText(chf(1270.92));

  await page.clock.setFixedTime(FIXED_TIME);
  await nav(page, 'Einstellungen');
  await page.locator('#profileSelect').selectOption('default');
  await expect
    .poll(async () => (await savedState(page)).state.activeProfileId)
    .toBe('default');
  await page.reload();
  await page.waitForFunction(() => typeof window.releasePeriod === 'function');
  await page.clock.setFixedTime(new Date('2026-07-31T22:15:00Z'));
  await page.evaluate(() => window.releasePeriod());
  await expect(page.locator('#spend')).toHaveText(chf(30));
  await homeMode(page, 'total');
  await expect(page.locator('#spend')).toHaveText(chf(1300.92));
});
