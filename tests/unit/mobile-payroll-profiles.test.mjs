import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as core from '../../js/core/index.mjs';
import { createSqliteStore } from '../../mobile/src/storage/sqlite-store.mjs';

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

test('Native Payroll settings (multi-source, 13th month, Brutto/Netto, tax reserve) persist in SQLite and recalculate Dashboard/Budget', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'swiss-budget-48a1-'));
  const dbPath = join(dir, 'payroll.db');
  const clock = new Date('2026-07-01T12:00:00Z');
  const db1 = adaptNodeSqlite(dbPath);
  try {
    const store1 = await createSqliteStore(db1, { now: () => clock });
    const state = store1.state;
    state.onboarded = true;
    const profile = state.profiles[0];
    profile.name = 'Zürich Profil';
    profile.canton = 'ZH';
    profile.model = 'saver';

    const year2026 = core.defaultPayrollYear(profile);
    year2026.canton = 'ZH';
    year2026.birthYear = 1990;
    year2026.taxMode = 'mixed';
    year2026.ordinary = null; // Unknown ordinary tax -> incomplete budget
    year2026.credit = 60000;
    year2026.sources = [
      {
        ...core.defaultSource(),
        type: 'employee',
        mode: 'gross',
        amount: 500000,
        extraMonth: 12,
        withholding: 20000,
        extraTax: 45000,
        bvg: 15000,
        nbu: 4000,
      },
      {
        ...core.defaultSource(),
        type: 'self',
        mode: 'gross',
        amount: 50000,
        withholding: 0,
        selfMinimumCovered: true,
      },
      {
        ...core.defaultSource(),
        type: 'pension',
        mode: 'gross',
        amount: 30000,
        withholding: 0,
      },
    ];
    assert.equal(core.validPayrollYear(year2026, 2026), true);
    profile.payroll = { enabled: true, years: { 2026: year2026 } };
    await store1.save(state);

    // Unknown ordinary tax -> reserve is null -> planned budget is null, net is still known.
    const period1 = await store1.readPeriod('default', '2026-07');
    const base1 = core.snapshot(
      store1.state.profiles[0],
      '2026-07',
      period1.schedule,
      period1.categories,
    );
    const report1 = core.dashboard(base1, period1.rows, 'budget');
    assert.equal(report1.base.payrollDetails.reserve.amount, null);
    assert.equal(report1.planned, null);
    assert.ok(report1.net > 0);

    // Fill ordinary tax CHF 2'400/year with CHF 600 credit -> CHF 150/month reserve.
    const state2 = store1.state;
    state2.profiles[0].payroll.years[2026].ordinary = 240000;
    await store1.save(state2);
    db1.close();

    // Cold restart from SQLite file on disk.
    const db2 = adaptNodeSqlite(dbPath);
    try {
      const store2 = await createSqliteStore(db2, { now: () => clock });
      const reloaded = store2.state.profiles[0];
      assert.equal(reloaded.payroll.enabled, true);
      assert.equal(reloaded.payroll.years[2026].canton, 'ZH');
      assert.equal(reloaded.payroll.years[2026].sources.length, 3);

      const period2 = await store2.readPeriod('default', '2026-07');
      const base2 = core.snapshot(
        reloaded,
        '2026-07',
        period2.schedule,
        period2.categories,
      );
      const reserveRow = base2.budget.find((r) => r.id === core.RESERVE_ID);
      assert.equal(reserveRow.amount, 15000);

      // 13th salary month (December) doubles employee gross and applies extraTax.
      const dec = core.payrollForMonth(reloaded, '2026-12');
      assert.equal(dec.gross, 1080000);
      assert.equal(dec.amounts.tax.amount, 45000);

      // Brutto <-> Netto round-trip on single employee source.
      const netCheck = core.defaultPayrollYear(reloaded);
      netCheck.birthYear = 1990;
      netCheck.taxMode = 'ordinary';
      netCheck.ordinary = 0;
      netCheck.sources = [{ ...core.defaultSource(), amount: 500000, extraMonth: 12 }];
      const forward = core.payrollForMonth(
        { payroll: { enabled: true, years: { 2026: netCheck } } },
        '2026-12',
      );
      netCheck.sources[0] = {
        ...netCheck.sources[0],
        mode: 'net',
        amount: forward.averageNet,
      };
      const reverse = core.payrollForMonth(
        { payroll: { enabled: true, years: { 2026: netCheck } } },
        '2026-12',
      );
      assert.equal(reverse.gross, forward.gross);

      // Profile creation, switching, and cascading deletion in SQLite.
      const s3 = store2.state;
      const p2 = core.newProfile('p-second', 'ru');
      p2.name = 'Второй профиль';
      p2.canton = 'GE';
      p2.model = 'comfort';
      p2.gross = 4500;
      s3.profiles.push(p2);
      s3.activeProfileId = p2.id;
      await store2.save(s3);

      await store2.saveExpense({
        id: 'exp-p2',
        profileId: 'p-second',
        name: '',
        categoryId: 'sys-food',
        amount: 33,
        note: '',
        type: 'regular',
        date: '2026-07-01',
        createdAt: clock.toISOString(),
        updatedAt: clock.toISOString(),
      });
      assert.equal((await store2.readPeriod('p-second', '2026-07')).rows.length, 1);

      const s4 = store2.state;
      s4.profiles = s4.profiles.filter((p) => p.id !== 'p-second');
      s4.activeProfileId = 'default';
      await store2.removeProfile('p-second', s4);
      assert.equal(store2.state.profiles.length, 1);
      assert.equal((await store2.readPeriod('p-second', '2026-07')).rows.length, 0);
    } finally {
      db2.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
