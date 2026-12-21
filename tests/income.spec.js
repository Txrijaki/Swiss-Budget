const { test, expect } = require('@playwright/test');
const { start } = require('./helpers');

test('income receipts preserve the forecast and survive plan removal and backup', async ({ page }) => {
  await start(page);
  const values = await page.evaluate(async () => {
    const { openStore } = await import('/js/modules/storage.mjs');
    const { dashboard } = await import('/js/modules/dashboard.mjs');
    const { snapshot } = await import('/js/modules/months.mjs');
    const { decodeBackup, newProfile } = await import('/js/modules/state.mjs');
    const store = await openStore();
    const initial = await store.backup();
    const month = '2026-07';
    const profile = initial.state.profiles[0];
    await store.save({ ...initial.state, profiles: [profile, newProfile('second')] });
    const row = { profileId: profile.id, date: month + '-01', type: 'regular', categoryId: 'sys-food' };
    await store.saveExpense({ ...row, id: 'expense', amount: 12.21 });
    const legacy = decodeBackup({ ...await store.backup(), version: 3 });
    const income = { ...row, direction: 'income', categoryId: 'income-default' };
    await store.saveExpense({ ...income, id: 'single', amount: 20.02 });
    await store.saveExpense({ ...income, id: 'plan', type: 'recurring', amount: 30.03 });
    await store.confirmPayment(profile.id, month, 'budget:rent', row.date);
    async function totals() {
      const data = await store.readPeriod(profile.id, month);
      const base = snapshot(profile, month, data.schedule, data.categories);
      const actual = dashboard(base, data.rows, 'actual');
      const forecast = dashboard(base, data.rows, 'total');
      return [actual.receivedIncome, forecast.forecastIncome, actual.actualExpenses, actual.balance - actual.net,
        forecast.balance - forecast.net + forecast.planned, data.recurring.length];
    }
    const before = await totals();
    await store.confirmPayment(profile.id, month, 'plan', row.date);
    await store.confirmPayment(profile.id, month, 'plan', row.date);
    const confirmed = await totals();
    const receipt = (await store.readPeriod(profile.id, month)).rows.find((entry) => entry.scheduleId === 'plan');
    await store.undoPayment(profile.id, receipt.id);
    const undone = await totals();
    await store.confirmPayment(profile.id, month, 'plan', row.date);
    await store.saveExpense({ ...income, id: 'plan', type: 'recurring', amount: 100 }, true);
    const edited = await totals();
    const backup = decodeBackup(await store.backup());
    await store.replace(backup.state, backup.expenseData, backup.months, backup.observedMonth);
    const restored = await totals();
    await store.removeExpense(profile.id, 'plan');
    const deleted = await totals();
    await store.saveExpense({ ...income, id: 'carry', type: 'recurring', amount: 9.08 });
    const other = await store.readPeriod('second', month);
    return { before, confirmed, undone, edited, restored, deleted, other: other.rows.length,
      legacy: legacy.expenseData.expenses.map(({ amount, direction }) => [amount, direction ?? 'expense']) };
  });
  expect(values.before).toEqual([2002, 5005, 43221, -41219, 3784, 0]);
  expect(values.confirmed).toEqual([5005, 5005, 43221, -38216, 3784, 0]);
  expect(values.undone).toEqual(values.before);
  expect(values.edited).toEqual(values.confirmed);
  expect(values.restored).toEqual(values.confirmed);
  expect(values.deleted).toEqual(values.confirmed);
  expect(values.other).toBe(0);
  expect(values.legacy).toEqual([[12.21, 'expense']]);
  await page.clock.setFixedTime(new Date('2026-08-01T12:00:00Z'));
  await page.reload();
  const historical = await page.evaluate(async () => {
    const { openStore } = await import('/js/modules/storage.mjs');
    const { dashboard } = await import('/js/modules/dashboard.mjs');
    const store = await openStore();
    const july = await store.readMonth('default', '2026-07');
    const unknown = await store.readMonth('default', '2025-01');
    const copy = (await import('/js/modules/state.mjs')).decodeBackup(await store.backup());
    return [july.receivedIncome, july.forecastIncome, dashboard(july.base, july.operations, 'actual').receivedIncome, unknown.receivedIncome, copy.months[0].recurring[0].direction];
  });
  expect(historical).toEqual([5005, 5913, 5005, null, 'income']);
});
