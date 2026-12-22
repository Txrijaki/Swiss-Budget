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
