const { test, expect } = require('@playwright/test');
const { start, nav, savedState } = require('./helpers');

test('forecast counts paid obligations at the paid amount and unpaid ones at plan', async ({ page }) => {
  await start(page);
  const result = await page.evaluate(async () => {
    const { openStore } = await import('/js/modules/storage.mjs');
    const { dashboard } = await import('/js/modules/dashboard.mjs');
    const { snapshot } = await import('/js/modules/months.mjs');
    const { decodeBackup, newProfile } = await import('/js/modules/state.mjs');
    const store = await openStore();
    const initial = await store.backup();
    const month = '2026-07';
    const profile = initial.state.profiles[0];
    await store.save({ ...initial.state, profiles: [profile, newProfile('second')] });
    const plan = { id: 'plan', profileId: profile.id, date: month + '-01', type: 'recurring', categoryId: 'sys-food', amount: 100 };

    async function totals(id = profile.id) {
      const data = await store.readPeriod(id, month);
      const owner = (await store.backup()).state.profiles.find((item) => item.id === id);
      const base = snapshot(owner, month, data.schedule, data.categories);
      const forecast = dashboard(base, data.rows, 'total');
      const sum = [...forecast.categories.values()].reduce((value, item) => value + item.amount, 0);
      return {
        spending: forecast.spending,
        planned: forecast.planned,
        income: forecast.forecastIncome,
        balance: forecast.balance - forecast.net,
        categoriesMatch: sum === forecast.spending,
      };
    }

    const empty = await totals();
    const otherBefore = await totals('second');
    await store.saveExpense(plan);
    const unpaid = await totals();
    await store.removeExpense(profile.id, 'plan');
    const unpaidDeleted = await totals();

    await store.saveExpense(plan);
    await store.confirmPayment(profile.id, month, 'plan', plan.date);
    await store.confirmPayment(profile.id, month, 'plan', plan.date);
    const paid = await totals();
    await store.saveExpense({ ...plan, amount: 140 }, true);
    const raised = await totals();
    await store.saveExpense({ ...plan, amount: 60 }, true);
    const lowered = await totals();

    const payment = async () => (await store.readPeriod(profile.id, month)).rows.find((row) => row.type === 'recurring-payment');
    await store.undoPayment(profile.id, (await payment()).id);
    const revoked = await totals();
    await store.confirmPayment(profile.id, month, 'plan', plan.date);
    await store.saveExpense({ ...plan, amount: 75 }, true);
    await store.removeExpense(profile.id, 'plan');
    const deleted = await totals();
    const backup = decodeBackup(await store.backup());
    await store.replace(backup.state, backup.expenseData, backup.months, backup.observedMonth);
    const restored = await totals();
    const otherAfter = await totals('second');
    const kept = (await payment()).amount;
    await store.undoPayment(profile.id, (await payment()).id);
    const deletedRevoked = await totals();

    await store.saveExpense({ ...plan, id: 'history' });
    await store.confirmPayment(profile.id, month, 'history', plan.date);
    await store.saveExpense({ ...plan, id: 'history', amount: 130 }, true);
    return { empty, unpaid, unpaidDeleted, paid, raised, lowered, revoked, deleted, restored, kept, deletedRevoked, otherBefore, otherAfter };
  });

  const { empty } = result;
  const plus = (amount) => ({ spending: empty.spending + amount, balance: empty.balance - amount, income: empty.income, categoriesMatch: true });
  expect(result.unpaid).toMatchObject(plus(10000));
  expect(result.unpaidDeleted).toEqual(empty);
  expect(result.paid).toMatchObject(plus(10000));
  expect(result.raised).toMatchObject({ ...plus(10000), planned: empty.planned + 14000 });
  expect(result.lowered).toMatchObject({ ...plus(10000), planned: empty.planned + 6000 });
  expect(result.revoked).toMatchObject(plus(6000));
  // Confirmed again while the plan was 60, so 60 is the recorded fact.
  expect(result.deleted).toMatchObject(plus(6000));
  expect(result.restored).toEqual(result.deleted);
  expect(result.kept).toBe(60);
  expect(result.deletedRevoked).toEqual(empty);
  expect(result.otherAfter).toEqual(result.otherBefore);
  expect((await savedState(page)).expenses.filter((row) => row.type === 'recurring-payment')).toHaveLength(1);

  // The closed month applies the same rule to its snapshot.
  await page.clock.setFixedTime(new Date('2026-08-01T12:00:00Z'));
  await page.reload();
  const history = await page.evaluate(async () => {
    const { openStore } = await import('/js/modules/storage.mjs');
    const { dashboard } = await import('/js/modules/dashboard.mjs');
    const store = await openStore();
    const july = await store.readMonth('default', '2026-07');
    const report = dashboard(july.base, [...july.operations, ...july.knownRecurring], 'total');
    return { difference: report.planned - report.spending };
  });
  expect(history.difference).toBe(3000);
});

test('Home forecast keeps the paid amount after the Budget line changes', async ({ page }) => {
  await start(page);
  const forecast = page.locator('#homeForecast');
  const planned = await forecast.textContent();
  await nav(page, 'Budget');
  await page.locator('[data-budget-pay="budget:food"]').evaluate((element) => element.click());
  await expect(page.locator('[data-budget-revoke]')).toHaveCount(1);
  await page.locator('[data-rowamount=food]').evaluate((element) => {
    element.value = '300.01';
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect.poll(async () => (await savedState(page)).state.profiles[0].amounts.food).toBe(300.01);
  await nav(page, 'Home');
  await expect(forecast).toHaveText(planned);
});
