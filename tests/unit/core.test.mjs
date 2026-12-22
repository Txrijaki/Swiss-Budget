import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../../js/core/index.mjs';

test('core runs completely without browser, DOM, or IndexedDB globals', () => {
  assert.equal(typeof globalThis.window, 'undefined');
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(typeof globalThis.indexedDB, 'undefined');
  assert.equal(typeof globalThis.localStorage, 'undefined');
  for (const name of [
    'payrollForMonth',
    'taxReserve',
    'calculatePayroll',
    'budgetRows',
    'summarizeMonth',
    'zurichDate',
    'snapshot',
    'carrySnapshot',
    'monthTotals',
    'dashboard',
    'comparison',
    'newState',
    'newProfile',
    'decodeBackup',
    'filterJournal',
    'createMemoryStore',
    'ConflictError',
  ]) {
    assert.equal(typeof core[name], 'function', `expected ${name} export`);
  }
});

test('payroll engine calculates 2026–2027 employee, self-employed, pension, and tax reserve', () => {
  const settings = core.defaultPayrollYear({});
  settings.birthYear = 1960; // retired in 2026 (age 66)
  settings.taxMode = 'mixed';
  settings.ordinary = 240000;
  settings.credit = 60000;
  settings.sources = [{ ...core.defaultSource(), type: 'self', amount: 224000 }];
  const profile = { payroll: { enabled: true, years: { 2026: settings } } };

  const annual2026 = Array.from({ length: 12 }, (_, i) =>
    core.payrollForMonth(profile, `2026-${String(i + 1).padStart(2, '0')}`)
      .amounts.ahvIveo.amount,
  ).reduce((a, b) => a + b);
  assert.equal(annual2026, 53000); // KSR Rz 3012 cap in 2026
  assert.equal(core.payrollForMonth(profile, '2026-07').version, 'ch-2026.3');
  assert.equal(core.payrollForMonth(profile, '2026-07').reserve.amount, 15000);

  // Transition year (5 months before, 7 months after Referenzalter) in 2027.
  const trans = core.defaultPayrollYear({});
  trans.birthYear = 1962;
  trans.referenceMonth = '2027-05';
  trans.sources = [{ ...core.defaultSource(), type: 'self', amount: 162000 }];
  const transProfile = { payroll: { enabled: true, years: { 2027: trans } } };
  const annual2027 = Array.from({ length: 12 }, (_, i) =>
    core.payrollForMonth(transProfile, `2027-${String(i + 1).padStart(2, '0')}`)
      .amounts.ahvIveo.amount,
  ).reduce((a, b) => a + b);
  assert.equal(annual2027, 22542 + 8057);
});

test('calendar periods follow Europe/Zurich across midnight, DST, and year rollovers', () => {
  assert.equal(core.zurichDate(new Date('2026-06-30T21:59:59Z')), '2026-06-30');
  assert.equal(core.zurichDate(new Date('2026-06-30T22:00:00Z')), '2026-07-01');
  assert.equal(core.zurichDate(new Date('2026-12-31T22:59:59Z')), '2026-12-31');
  assert.equal(core.zurichDate(new Date('2026-12-31T23:00:00Z')), '2027-01-01');
  assert.equal(core.zurichDate(new Date('2026-03-29T22:00:00Z')), '2026-03-30');
  assert.equal(core.zurichDate(new Date('2026-10-25T23:00:00Z')), '2026-10-26');
  assert.equal(core.nextMonth('2026-12'), '2027-01');
  assert.equal(core.previousMonth('2027-01'), '2026-12');
  assert.equal(core.validDate('2026-02-28'), true);
  assert.equal(core.validDate('2026-02-29'), false);
});

test('dashboard modes, forecast paid-amount rule, and journal Gesamt filter agree without double counting', () => {
  const base = {
    payroll: { net: 150000 },
    budget: [
      { id: 'food', categoryId: 'sys-food', name: 'Lebensmittel', amount: 30001 },
      { id: 'rent', categoryId: 'sys-housing', name: 'Miete', amount: 42000 },
    ],
    recurring: [
      { id: 'plan-1', categoryId: 'sys-food', type: 'recurring', amount: 10 },
      { id: 'plan-2', categoryId: 'sys-food', type: 'recurring', amount: 15 },
    ],
  };
  const rows = [
    {
      id: 'pay-budget',
      type: 'recurring-payment',
      scheduleId: 'budget:food',
      categoryId: 'sys-food',
      amount: 250,
      date: '2026-07-01',
    },
    {
      id: 'pay-rec',
      type: 'recurring-payment',
      scheduleId: 'plan-1',
      categoryId: 'sys-food',
      amount: 10,
      date: '2026-07-02',
    },
    {
      id: 'extra-1',
      type: 'regular',
      categoryId: 'sys-food',
      amount: 20,
      date: '2026-07-03',
    },
    ...base.recurring.map((r) => ({ ...r, date: '2026-07-01' })),
  ];

  const actual = core.dashboard(base, rows, 'actual');
  const budget = core.dashboard(base, rows, 'budget');
  const total = core.dashboard(base, rows, 'total');

  // Actual: 250 + 10 + 20 = 280.00 CHF
  assert.equal(actual.spending, 28000);
  // Budget: 300.01 + 420.00 + 10.00 + 15.00 = 745.01 CHF
  assert.equal(budget.spending, 74501);
  // Forecast (Gesamt): actual (280.00) + unpaid rent (420.00) + unpaid plan-2 (15.00) = 715.00 CHF
  assert.equal(total.spending, 71500);
  // sys-food in Gesamt: 250 + 10 + 20 + 15 = 295.00 CHF
  assert.equal(total.categories.get('sys-food').amount, 29500);

  // Journal filter 'total' includes paid rows + extra + unpaid plan-2, excludes paid plan-1.
  const journal = core.filterJournal(
    rows,
    { category: 'sys-food', direction: 'expense', type: 'total' },
    { known: true },
  );
  assert.equal(journal.visible.length, 4);
  assert.equal(journal.actualExpenses, 28000);
  assert.equal(journal.plannedRecurring, 1500);
  assert.equal(
    journal.actualExpenses + journal.plannedRecurring,
    total.categories.get('sys-food').amount,
  );
});

test('memory store adapter enforces profile isolation, unique payments, rollover, and backup compatibility', async () => {
  let clock = new Date('2026-12-15T12:00:00Z');
  const store = core.createMemoryStore({ now: () => clock });
  const state = store.state;
  state.onboarded = true;
  state.profiles.push(core.newProfile('second', 'ru'));
  await store.save(state);

  // Confirm budget payment twice -> idempotent, single recurring-payment.
  await store.confirmPayment('default', '2026-12', 'budget:food', '2026-12-10');
  await store.confirmPayment('default', '2026-12', 'budget:food', '2026-12-10');
  const dec = await store.readPeriod('default', '2026-12');
  assert.equal(
    dec.rows.filter((row) => row.type === 'recurring-payment').length,
    1,
  );

  // Profile isolation: second profile sees zero expenses.
  const secondDec = await store.readPeriod('second', '2026-12');
  assert.equal(secondDec.rows.length, 0);

  // Archived category rejects new expenses with ConflictError.
  const withArchived = store.state;
  withArchived.profiles[0].archivedCategories = { 'cat-old': 'Old' };
  await store.save(withArchived);
  await assert.rejects(
    () =>
      store.saveExpense({
        id: 'exp-blocked',
        profileId: 'default',
        categoryId: 'cat-old',
        type: 'regular',
        amount: 10,
        date: '2026-12-10',
      }),
    core.ConflictError,
  );

  // Recurring plan paid then deleted keeps paid amount in forecast.
  await store.saveExpense({
    id: 'plan-del',
    profileId: 'default',
    categoryId: 'sys-food',
    type: 'recurring',
    amount: 50,
    date: '2026-12-01',
  });
  await store.confirmPayment('default', '2026-12', 'plan-del', '2026-12-10');
  await store.removeExpense('default', 'plan-del');
  const afterDel = await store.readPeriod('default', '2026-12');
  const snap = core.snapshot(
    store.state.profiles[0],
    '2026-12',
    afterDel.schedule,
    afterDel.categories,
  );
  const report = core.dashboard(snap, afterDel.rows, 'total');
  assert.equal(report.actualExpenses, 30000); // 250 + 50

  // Year rollover 2026-12 -> 2027-02 snapshots 2026-12 and carries 2027-01 with Serafe 2027 rate (CHF 26).
  clock = new Date('2027-02-01T12:00:00Z');
  await store.rollover();
  assert.equal(store.observedMonth, '2027-02');
  const jan2027 = await store.readMonth('default', '2027-01');
  assert.equal(jan2027.base.carriedFrom, '2026-12');
  assert.equal(
    jan2027.base.budget.find((row) => row.id === 'serafe').amount,
    2600,
  );

  // Backup -> decodeBackup -> new store round trip preserves everything.
  const rawBackup = await store.backup();
  const decoded = core.decodeBackup(rawBackup, clock);
  assert.equal(decoded.state.profiles.length, 2);
  const restored = core.createMemoryStore({
    now: () => clock,
    initialBackup: rawBackup,
  });
  const restoredJan = await restored.readMonth('default', '2027-01');
  assert.equal(restoredJan.base.carriedFrom, '2026-12');

  // Removing a profile deletes its expenses and monthly snapshots.
  const nextState = restored.state;
  nextState.profiles = nextState.profiles.filter((p) => p.id !== 'default');
  nextState.activeProfileId = 'second';
  await restored.removeProfile('default', nextState);
  assert.equal((await restored.readMonth('default', '2027-01')).base, undefined);
});
