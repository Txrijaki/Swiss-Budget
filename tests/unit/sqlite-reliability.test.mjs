import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as core from '../../js/core/index.mjs';
import { createSqliteStore } from '../../mobile/src/storage/sqlite-store.mjs';

function adaptNodeSqlite(filePath, { failOnSqlIncludes = null } = {}) {
  const nativeDb = new DatabaseSync(filePath);
  const state = { failOnSqlIncludes };
  return {
    setFailOnSql(fragment) {
      state.failOnSqlIncludes = fragment;
    },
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
      if (state.failOnSqlIncludes && sql.includes(state.failOnSqlIncludes)) {
        throw new Error(`Injected SQL failure: ${state.failOnSqlIncludes}`);
      }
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

test('4.8C SQLite: rollback restores both database rows and in-memory state/observedMonth', async () => {
  const db = adaptNodeSqlite(':memory:');
  let clock = new Date('2026-11-15T12:00:00Z');
  try {
    const store = await createSqliteStore(db, { now: () => clock });
    const s = store.state;
    s.onboarded = true;
    s.profiles[0].name = 'Original';
    await store.save(s);
    await store.saveExpense({
      id: 'exp-keep',
      profileId: 'default',
      name: 'Migros',
      categoryId: 'sys-food',
      amount: 55.25,
      type: 'regular',
      date: '2026-11-10',
      note: '',
      createdAt: clock.toISOString(),
      updatedAt: clock.toISOString(),
    });

    // Advance clock to December 2026 so save() attempts rollover AND state persist inside the same transaction.
    clock = new Date('2026-12-05T12:00:00Z');
    db.setFailOnSql("VALUES (?, ?)"); // fails meta INSERT OR REPLACE after observedMonth update
    const nextState = store.state;
    nextState.profiles[0].name = 'ShouldRollback';
    await assert.rejects(() => store.save(nextState), /Injected SQL failure/);
    db.setFailOnSql(null);

    // In-memory state and observedMonth must match committed DB (Nov 2026, 'Original').
    assert.equal(store.state.profiles[0].name, 'Original');
    assert.equal(store.observedMonth, '2026-11');
    const period = await store.readPeriod('default', '2026-11');
    assert.equal(period.rows.length, 1);
    assert.equal(period.rows[0].amount, 55.25);

    // Interrupted full import must also roll back completely without losing existing data.
    const incoming = await store.backup();
    incoming.state.profiles[0].name = 'Imported';
    db.setFailOnSql('INSERT INTO expenses');
    await assert.rejects(() => store.importFullBackup(incoming), /Injected SQL failure/);
    db.setFailOnSql(null);

    assert.equal(store.state.profiles[0].name, 'Original');
    assert.equal(store.observedMonth, '2026-11');
    assert.equal((await store.readPeriod('default', '2026-11')).rows.length, 1);
    assert.equal(await store.getRecoveryInfo(), null);
  } finally {
    db.close();
  }
});

test('4.8C SQLite: pre-import recovery snapshot restores previous data atomically', async () => {
  const db = adaptNodeSqlite(':memory:');
  const clock = new Date('2026-12-15T12:00:00Z');
  try {
    const store = await createSqliteStore(db, { now: () => clock });
    const s = store.state;
    s.onboarded = true;
    s.profiles[0].name = 'Before Restore';
    s.profiles[0].gross = 5400;
    s.history = [{ profileId: 'default', month: '2026-11', actual: 750, note: 'Nov' }];
    await store.save(s);
    await store.saveExpense({
      id: 'exp-before-1',
      profileId: 'default',
      name: 'Coop',
      categoryId: 'sys-food',
      amount: 88,
      type: 'regular',
      date: '2026-12-03',
      note: '',
      createdAt: clock.toISOString(),
      updatedAt: clock.toISOString(),
    });

    const pwaBackup = {
      version: 4,
      state: {
        lang: 'de',
        theme: 'light',
        onboarded: true,
        activeProfileId: 'pwa-1',
        profiles: [{ ...core.newProfile('pwa-1', 'de'), name: 'PWA User', gross: 7200 }],
        history: [],
      },
      expenseData: {
        expenses: [{
          id: 'exp-pwa-1',
          profileId: 'pwa-1',
          name: 'SBB',
          categoryId: 'sys-transport',
          amount: 120,
          type: 'one-time',
          date: '2026-12-04',
          note: '',
          createdAt: clock.toISOString(),
          updatedAt: clock.toISOString(),
        }],
        categories: [],
      },
      months: [],
      observedMonth: '2026-12',
    };

    await store.importFullBackup(pwaBackup, { saveRecovery: true });
    assert.equal(store.state.profiles[0].name, 'PWA User');
    const recInfo = await store.getRecoveryInfo();
    assert.ok(recInfo);
    assert.equal(recInfo.reason, 'full-import');
    assert.equal(recInfo.profileCount, 1);
    assert.deepEqual(recInfo.profileNames, ['Before Restore']);

    // Now restore the recovery snapshot!
    await store.restoreRecoverySnapshot();
    assert.equal(store.state.profiles[0].name, 'Before Restore');
    assert.equal(store.state.profiles[0].gross, 5400);
    assert.equal(store.state.history[0].actual, 750);
    assert.equal((await store.readPeriod('default', '2026-12')).rows[0].amount, 88);
    assert.equal(await store.getRecoveryInfo(), null);

    // Calling restore again throws typed RECOVERY_MISSING error.
    await assert.rejects(
      () => store.restoreRecoverySnapshot(),
      (err) => err instanceof core.BackupError && err.code === 'RECOVERY_MISSING',
    );
  } finally {
    db.close();
  }
});

test('4.8C SQLite: importing older 2026 backup rolls forward to current Europe/Zurich month with Serafe 2027', async () => {
  const db = adaptNodeSqlite(':memory:');
  const clock = new Date('2027-02-01T00:15:00+01:00');
  try {
    const store = await createSqliteStore(db, { now: () => clock });
    const olderBackup = {
      version: 4,
      state: {
        lang: 'de',
        theme: 'light',
        onboarded: true,
        activeProfileId: 'default',
        profiles: [core.newProfile('default', 'de')],
        history: [],
      },
      expenseData: { expenses: [], categories: [] },
      months: [],
      observedMonth: '2026-11',
    };

    await store.importFullBackup(olderBackup, { saveRecovery: false });
    assert.equal(store.observedMonth, '2027-02');
    const dec2026 = await store.readMonth('default', '2026-12');
    const jan2027 = await store.readMonth('default', '2027-01');
    assert.equal(dec2026.base.budget.find((r) => r.id === 'serafe').amount, 2792);
    assert.equal(jan2027.base.budget.find((r) => r.id === 'serafe').amount, 2600);
    assert.equal(jan2027.base.carriedFrom, '2026-12');
    assert.equal((await store.readPeriod('default', '2027-02')).known, true);
  } finally {
    db.close();
  }
});

test('4.8C SQLite: single-profile export/import as-new & replace survive cold restart with strict isolation', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sb-48c-sqlite-'));
  const dbPath = join(dir, 'test.db');
  const clock = new Date('2026-12-20T12:00:00Z');
  const db1 = adaptNodeSqlite(dbPath);
  try {
    const store1 = await createSqliteStore(db1, { now: () => clock });
    const s = store1.state;
    s.onboarded = true;
    s.profiles[0].name = 'Alice';
    s.profiles.push({ ...core.newProfile('bob', 'ru'), name: 'Bob' });
    await store1.save(s);

    await store1.saveCategory(
      { id: 'cat-coffee', profileId: 'default', name: 'Kaffee', createdAt: clock.toISOString() },
      store1.state,
    );
    await store1.saveExpense({
      id: 'rec-phone',
      profileId: 'default',
      name: 'Swisscom',
      categoryId: 'cat-coffee',
      amount: 49,
      type: 'recurring',
      date: '2026-12-01',
      note: '',
      createdAt: clock.toISOString(),
      updatedAt: clock.toISOString(),
    });
    await store1.confirmPayment('default', '2026-12', 'rec-phone', '2026-12-05');

    // Export Alice and re-import as a new profile into the SAME DB.
    const exportedAlice = await store1.exportProfileBackup('default');
    const planNew = await store1.importProfileBackup(exportedAlice, { strategy: 'as-new' });
    assert.notEqual(planNew.targetProfileId, 'default');
    assert.equal(store1.state.profiles.length, 3);

    // Export Alice and replace Bob — Bob's rows replaced without touching Alice or Alice (Import)!
    await store1.importProfileBackup(exportedAlice, {
      strategy: 'replace',
      targetProfileId: 'bob',
      saveRecovery: true,
    });
    assert.ok(await store1.getRecoveryInfo());
    db1.close();

    // Cold restart on disk
    const db2 = adaptNodeSqlite(dbPath);
    try {
      const store2 = await createSqliteStore(db2, { now: () => clock });
      assert.equal(store2.state.profiles.length, 3);
      for (const p of store2.state.profiles) {
        const period = await store2.readPeriod(p.id, '2026-12');
        assert.equal(period.rows.length, 2, `profile ${p.id} should have recurring + payment`);
        assert.equal(period.categories.length, 1, `profile ${p.id} should have its own category`);
      }
    } finally {
      db2.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('4.8C SQLite: duplicate expense insert fails loudly and corrupted meta.state rejects startup', async () => {
  const db = adaptNodeSqlite(':memory:');
  const clock = new Date('2026-12-15T12:00:00Z');
  try {
    const store = await createSqliteStore(db, { now: () => clock });
    const s = store.state;
    s.onboarded = true;
    await store.save(s);
    const exp = {
      id: 'dup-1',
      profileId: 'default',
      name: 'Tea',
      categoryId: 'sys-food',
      amount: 5,
      type: 'regular',
      date: '2026-12-10',
      note: '',
      createdAt: clock.toISOString(),
      updatedAt: clock.toISOString(),
    };
    await store.saveExpense(exp, false);
    await assert.rejects(() => store.saveExpense(exp, false), core.ConflictError);

    // Corrupt meta.state directly and ensure reopen fails explicitly instead of zeroing out.
    await db.runAsync('INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)', ['state', '{corrupt']);
    await assert.rejects(() => createSqliteStore(db, { now: () => clock }), /Corrupted persisted state/);

    await db.runAsync('INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)', ['state', JSON.stringify({ profiles: [] })]);
    await assert.rejects(() => createSqliteStore(db, { now: () => clock }), /Corrupted persisted state/);
  } finally {
    db.close();
  }
});
