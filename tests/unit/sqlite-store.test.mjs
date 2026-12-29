import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as core from '../../js/core/index.mjs';
import { createSqliteStore } from '../../mobile/src/storage/sqlite-store.mjs';

// Thin async shim adapting Node's built-in DatabaseSync to the expo-sqlite async API.
function adaptNodeSqlite(filePath) {
  const nativeDb = new DatabaseSync(filePath);
  return {
    close() {
      nativeDb.close();
    },
    async execAsync(sql) {
      nativeDb.exec(sql);
    },
    async getFirstAsync(sql, params = []) {
      const row = nativeDb.prepare(sql).get(...params);
      return row ?? null;
    },
    async getAllAsync(sql, params = []) {
      return nativeDb.prepare(sql).all(...params);
    },
    async runAsync(sql, params = []) {
      return nativeDb.prepare(sql).run(...params);
    },
    async withTransactionAsync(work) {
      nativeDb.exec('BEGIN IMMEDIATE');
      try {
        await work();
        nativeDb.exec('COMMIT');
      } catch (error) {
        nativeDb.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

test('SQLite store persists profile, income, expenses, and payments across restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'swiss-budget-sqlite-'));
  const dbPath = join(dir, 'swiss-budget.db');
  let clock = new Date('2026-12-15T12:00:00Z');
  const db1 = adaptNodeSqlite(dbPath);
  try {
    const store1 = await createSqliteStore(db1, { now: () => clock });
    const state = store1.state;
    state.onboarded = true;
    state.profiles[0].name = 'Mobile Profil';
    state.profiles[0].gross = 6000;
    state.profiles.push(core.newProfile('second', 'ru'));
    await store1.save(state);

    // Add a regular expense and confirm a budget payment twice (unique index guard).
    await store1.saveExpense({
      id: 'exp-mobile-1',
      profileId: 'default',
      name: '',
      categoryId: 'sys-food',
      amount: 42.5,
      note: 'Coop',
      type: 'regular',
      date: '2026-12-15',
      createdAt: clock.toISOString(),
      updatedAt: clock.toISOString(),
    });
    await store1.confirmPayment('default', '2026-12', 'budget:food', '2026-12-15');
    await store1.confirmPayment('default', '2026-12', 'budget:food', '2026-12-15');

    const beforeRestart = await store1.readPeriod('default', '2026-12');
    const base1 = core.snapshot(
      store1.state.profiles[0],
      '2026-12',
      beforeRestart.schedule,
      beforeRestart.categories,
    );
    const report1 = core.dashboard(base1, beforeRestart.rows, 'actual');
    assert.equal(report1.spending, 29250); // 250.00 + 42.50 CHF
    assert.ok(report1.net > 0);
    assert.equal(report1.balance, report1.net - 29250);
    db1.close();

    // Reopen the exact same SQLite file on disk to simulate cold restart offline.
    const db2 = adaptNodeSqlite(dbPath);
    try {
      const store2 = await createSqliteStore(db2, { now: () => clock });
      assert.equal(store2.state.onboarded, true);
      assert.equal(store2.state.profiles[0].name, 'Mobile Profil');
      assert.equal(store2.state.profiles[0].gross, 6000);

      const afterRestart = await store2.readPeriod('default', '2026-12');
      assert.equal(afterRestart.rows.length, 2);
      const secondRows = await store2.readPeriod('second', '2026-12');
      assert.equal(secondRows.rows.length, 0);

      // Advance across year boundary -> Serafe 2027 snapshot carried automatically.
      clock = new Date('2027-02-01T12:00:00Z');
      await store2.rollover();
      assert.equal(store2.observedMonth, '2027-02');
      const jan2027 = await store2.readMonth('default', '2027-01');
      assert.equal(jan2027.base.carriedFrom, '2026-12');
      assert.equal(
        jan2027.base.budget.find((row) => row.id === 'serafe').amount,
        2600,
      );

      // Backup export -> JSON round trip -> importJsonBackup restores identical state.
      const backup = await store2.backup();
      const db3 = adaptNodeSqlite(':memory:');
      try {
        const store3 = await createSqliteStore(db3, { now: () => clock });
        await store3.importJsonBackup(backup);
        assert.equal(store3.state.profiles.length, 2);
        assert.equal(
          (await store3.readPeriod('default', '2026-12')).rows.length,
          2,
        );
        assert.equal(
          (await store3.readMonth('default', '2027-01')).base.carriedFrom,
          '2026-12',
        );
      } finally {
        db3.close();
      }
    } finally {
      db2.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

import {
  budgetGroups, changeBudget, label, overview, pastBudget,
} from '../../mobile/src/budget.mjs';

test('Native Budget: plan edits, localized names, groups and protected targets', () => {
  const profile = core.newProfile('default', 'de');
  const state = { activeProfileId: profile.id, profiles: [profile] };
  const edit = (id, action, fields = {}) => changeBudget(
    state, profile.id, '2026-12', '2026-12-15', { id, action, ...fields },
  );
  const food = core.BASE.find(row => row.id === 'food');
  const original = label(food, profile, 'ru');
  assert.notEqual(original, food.name);
  edit('food', 'save', { original, name: original, amount: '21,09' });
  assert.equal(label(food, profile, 'de'), food.name);
  assert.equal(profile.amounts.food, 21.09);
  edit('food', 'save', { original, name: 'Market', amount: '12' });
  assert.equal(label(food, profile, 'ru'), 'Market');
  assert.equal(label(food, profile, 'ru', true), original);
  edit('food', 'delete');
  assert.equal(profile.amounts.food, 0);
  edit('custom-a', 'add', { name: 'A' });
  const rows = [...core.BASE, ...profile.custom, { id: core.RESERVE_ID }];
  const groups = budgetGroups(rows);
  assert.deepEqual(groups.map(([key]) => key), ['fixed','variable','reserve','custom']);
  assert.equal(groups[2][1].at(-1).id, core.RESERVE_ID);
  assert.deepEqual(budgetGroups([{id:'regular'}, {paid:{}}], true).map(([k])=>k), ['fixed','custom']);
  const before = structuredClone(state);
  for (const action of ['add','save','delete'])
    assert.throws(() => edit(core.RESERVE_ID, action, { name:'Test', amount:'1' }));
  for (const amount of ['-1', '', 'NaN', '1.002'])
    assert.throws(() => edit('food','save',{amount}));
  assert.throws(() => changeBudget(state,'default','2026-11','2026-12-15',{id:'food',action:'delete'}));
  assert.deepEqual(state, before);
  assert.deepEqual(overview({planned:100,actualExpenses:125}), {left:-25,percent:125});
  assert.deepEqual(overview({planned:null,actualExpenses:125}), {left:null,percent:null});
});

test('Native Budget SQLite: restart, unique payments, frozen plans, undo and profile isolation', async () => {
  const db = adaptNodeSqlite(':memory:');
  let clock = new Date('2026-11-12T12:00:00Z');
  const open = () => createSqliteStore(db, { now: () => clock });
  try {
    let store = await open();
    const state = store.state;
    state.onboarded = true;
    state.profiles.push(core.newProfile('second','ru'));
    const id = 'custom-test';
    const edit = (s, action, fields) => changeBudget(s, 'default', store.observedMonth,
      clock.toISOString(), { id, action, ...fields });
    edit(state,'add',{name:'Course'});
    edit(state,'save',{name:'Class',amount:'45.67'});
    assert.throws(() => changeBudget(state,'second','2026-11','2026-11-12',{id:'food',action:'delete'}));
    await store.save(state);
    store = await open();
    assert.equal(store.state.profiles[0].amounts[id],45.67);
    assert.equal(store.state.profiles[1].custom.length,0);
    const read = () => pastBudget(store,'default','2026-11');
    const pay = () => store.confirmPayment('default','2026-11','budget:'+id,'2026-11-09');
    await Promise.all([pay(), pay()]);
    const current = await store.readPeriod('default','2026-11');
    assert.equal(current.rows.length,1);
    await store.undoPayment('default',current.rows[0].id);
    clock = new Date('2026-12-03T12:00:00Z');
    await store.rollover();
    const before = await read();
    const next = store.state;
    edit(next,'delete');
    await store.save(next);
    store = await open();
    assert.equal(store.state.profiles[0].archivedCategories['budget-'+id],'Class');
    assert.equal(store.state.profiles[0].custom.length,0);
    await assert.rejects(store.confirmPayment('default','2026-11','budget:'+id,'2026-12-01'));
    await Promise.all([pay(),pay()]);
    const paid = await read();
    assert.deepEqual(paid.base,before.base);
    assert.equal(paid.actualExpenses,4567);
    assert.equal(paid.remaining,before.remaining-4567);
    assert.equal(paid.planned,before.planned);
    const payment = paid.lines.find(row=>row.budgetId===id).paid;
    assert.equal(payment.amount,4567);
    await assert.rejects(store.undoPayment('second',payment.id));
    assert.equal((await read()).actualExpenses,4567);
    await store.undoPayment('default',payment.id);
    assert.deepEqual(await read(),before);
  } finally {
    db.close();
  }
});

test('Native journal: recurring income, range filters, category archive and profile isolation', async () => {
  const { expenseOverview, makeExpense, prepareCategory } = await import('../../mobile/src/expenses.mjs');
  const db = adaptNodeSqlite(':memory:');
  const clock = new Date('2026-12-15T12:00:00Z');
  const store = await createSqliteStore(db, { now: () => clock });
  try {
    const state = store.state;
    state.profiles.push(core.newProfile('second'));
    const category = { id: 'income-cat-extra', profileId: 'default', name: 'Bonus', createdAt: clock.toISOString() };
    assert.equal(prepareCategory(state.profiles[0], [], 'de', category), true);
    assert.equal(prepareCategory(state.profiles[0], [category], 'de', category), false);
    await store.saveCategory(category, state);
    const draft = { direction: 'income', name: 'Bonus', note: 'Abrechnung', amount: '180,25',
      date: '2026-11-11', categoryId: category.id, type: 'recurring' };
    const plan = makeExpense(draft, 'default', 'income-plan', clock.toISOString());
    await store.saveExpense(plan);
    const pay = () => store.confirmPayment('default', '2026-12', plan.id, '2026-12-11');
    await Promise.all([pay(), pay()]);
    const range = await store.readPeriod('default', '2026-11', '2026-12');
    const result = core.filterJournal(range.journal, {
      type: 'actual', direction: 'income', category: category.id, search: 'bonus',
    }, { known: range.journalKnown });
    assert.equal(result.visible.length, 1);
    assert.equal(result.receivedIncome, 18025);
    assert.equal(result.actualExpenses, 0);
    const current = await store.readPeriod('default', '2026-12');
    assert.equal(expenseOverview(current).receivedIncome, 18025);
    assert.equal(expenseOverview(current).paymentRows.length, 1);
    assert.equal(expenseOverview(current).open, 0);
    assert.equal((await store.readPeriod('second', '2026-11', '2026-12')).journal.length, 0);
    await assert.rejects(store.undoPayment('second', result.visible[0].id));
    await store.undoPayment('default', result.visible[0].id);
    const archived = store.state;
    archived.profiles[0].archivedCategories[category.id] = category.name;
    await store.save(archived);
    await assert.rejects(store.saveExpense({ ...plan, id: 'another-income' }));
    await store.saveExpense({ ...plan, amount: 200 }, true);
    assert.equal((await store.readPeriod('default', '2026-12')).schedule[0].amount, 200);
  } finally {
    db.close();
  }
});

test('Native Home: current and previous reports remain consistent with frozen SQLite plans', async () => {
  const { homePeriod, homeReports, homeLayout } = await import('../../mobile/src/home.mjs');
  const db = adaptNodeSqlite(':memory:');
  let now = new Date('2026-11-15T12:00:00Z');
  try {
    const store = await createSqliteStore(db, { now: () => now });
    const state = store.state;
    state.onboarded = true;
    state.profiles[0].amounts.food = 70;
    await store.save(state);
    await store.confirmPayment('default', '2026-11', 'budget:food', '2026-11-15');
    now = new Date('2026-12-02T12:00:00Z');
    await store.rollover();
    const next = store.state;
    next.profiles[0].amounts.food = 110;
    await store.save(next);
    const period = await store.readPeriod('default', '2026-12');
    const active = await homePeriod(store,next.profiles[0],'2026-12','2026-12',period);
    const report = homeReports(active,'actual');
    assert.equal(report.prior.actualExpenses,7000);
    assert.equal(report.prior.categories.get('sys-food').plan,7000);
    assert.equal(report.report.categories.get('sys-food').plan,11000);
    assert.equal(report.forecast.remaining,report.forecast.planned);
    assert.equal(report.differences.total.delta,-7000);
    const old = await homePeriod(store,next.profiles[0],'2026-11','2026-12',period);
    assert.equal(homeReports(old,'actual').report.actualExpenses,7000);
    assert.deepEqual(homeLayout({order:['goal','structure','structure'],hidden:['metrics']}).order.slice(0,2),
      ['structure','overview']);
  } finally {
    db.close();
  }
});

test('Native history: editing a past snapshot preserves paid facts and other profiles', async () => {
  const { editedSnapshot, goalProgress, setHistory } = await import('../../mobile/src/history.mjs');
  const db = adaptNodeSqlite(':memory:');
  let now = new Date('2026-11-12T12:00:00Z');
  try {
    const store = await createSqliteStore(db,{now:()=>now});
    const state = store.state;
    state.onboarded = true;
    state.profiles.push(core.newProfile('second'));
    state.profiles[0].amounts.food = 70;
    setHistory(state,'default','2026-11',{actual:123.45,note:'test'});
    await store.save(state);
    await store.confirmPayment('default','2026-11','budget:food','2026-11-12');
    now = new Date('2026-12-01T12:00:00Z');
    await store.rollover();
    const before = await store.readMonth('default','2026-11');
    const other = await store.readMonth('second','2026-11');
    const budget = before.base.budget.map(row => row.id === 'food' ? {...row,amount:12300} : row);
    await store.saveMonth(editedSnapshot(before,'default','2026-11',before.base.payroll,budget,[]));
    const edited = await store.readMonth('default','2026-11');
    assert.equal(edited.actualExpenses,7000);
    assert.equal(edited.actualSavings,12345);
    assert.equal(edited.planned-before.planned,5300);
    assert.deepEqual(await store.readMonth('second','2026-11'),other);
    assert.equal(goalProgress({...state.profiles[0],goal:{target:100,saved:100}},'2026-12',null).remaining,0);
    await assert.rejects(store.saveMonth({...edited.base,month:'2026-12'}));
  } finally {
    db.close();
  }
});

test('Native settings: salary conversion and confirmed reset data contract', async () => {
  const { convertSalary, resolveTheme } = await import('../../mobile/src/settings.mjs');
  const profile = { ...core.newProfile(), gross: 5000, payments: 13 };
  const netProfile = convertSalary(profile,'net');
  assert.equal(Number(netProfile.netInput),core.cents(core.calculatePayroll(profile).net)/100);
  const roundTrip = convertSalary(netProfile,'gross');
  assert.ok(Math.abs(Number(roundTrip.gross)-5000) < 0.03);
  assert.equal(resolveTheme({theme:'light',nativeUi:{appearance:'system'}},'dark'),'dark');
  assert.equal(resolveTheme({theme:'light',nativeUi:{appearance:'light'}},'dark'),'light');
  const db = adaptNodeSqlite(':memory:');
  try {
    const now = () => new Date('2026-12-15T12:00:00Z');
    let store = await createSqliteStore(db,{now});
    const state = store.state;
    state.onboarded = true;
    state.nativeUi = { appearance:'system',glass:'lite',swipe:false };
    state.history = [{profileId:'default',month:'2026-11',actual:1,note:''}];
    await store.save(state);
    await store.saveCategory({id:'cat-reset',profileId:'default',name:'Reset',createdAt:now().toISOString()},state);
    await store.saveMonth(core.snapshot(profile,'2026-11',[],[]));
    await store.confirmPayment('default','2026-12','budget:food','2026-12-15');
    store = await createSqliteStore(db,{now});
    assert.deepEqual(store.state.nativeUi,state.nativeUi);
    await store.replace(core.newState(),{expenses:[],categories:[]},[]);
    store = await createSqliteStore(db,{now});
    assert.equal(store.state.onboarded,false);
    assert.equal(store.state.history.length,0);
    assert.equal(store.state.nativeUi,undefined);
    assert.equal((await store.readPeriod('default','2026-12')).rows.length,0);
    assert.equal((await store.readPeriod('default','2026-12')).categories.length,0);
    assert.equal((await store.readMonth('default','2026-11')).base,undefined);
  } finally {
    db.close();
  }
});
