import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as core from '../../js/core/index.mjs';
import {
  MAIN_TABS,
  createRequestGuard,
  needsMonthRollover,
  removeProfileFromState,
  resolveActiveTab,
  resolveBackAction,
} from '../../mobile/src/shell-helpers.mjs';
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

test('4.8A.2 navigation maps Mehr subroutes to More tab and resolves Android Back stack', () => {
  assert.deepEqual(MAIN_TABS, ['home', 'budget', 'expenses', 'more']);
  assert.equal(resolveActiveTab('home'), 'home');
  assert.equal(resolveActiveTab('budget'), 'budget');
  assert.equal(resolveActiveTab('expenses'), 'expenses');
  assert.equal(resolveActiveTab('more'), 'more');
  assert.equal(resolveActiveTab('history'), 'more');
  assert.equal(resolveActiveTab('goals'), 'more');
  assert.equal(resolveActiveTab('settings'), 'more');

  assert.deepEqual(
    resolveBackAction({ route: 'settings', creatingProfile: true }),
    { type: 'cancel-profile' },
  );
  assert.deepEqual(
    resolveBackAction({ route: 'history', creatingProfile: false }),
    { type: 'navigate', route: 'more' },
  );
  assert.deepEqual(
    resolveBackAction({ route: 'goals', creatingProfile: false }),
    { type: 'navigate', route: 'more' },
  );
  assert.deepEqual(
    resolveBackAction({ route: 'settings', creatingProfile: false }),
    { type: 'navigate', route: 'more' },
  );
  assert.deepEqual(
    resolveBackAction({ route: 'more', creatingProfile: false }),
    { type: 'navigate', route: 'home' },
  );
  assert.deepEqual(
    resolveBackAction({ route: 'budget', creatingProfile: false }),
    { type: 'navigate', route: 'home' },
  );
  assert.deepEqual(
    resolveBackAction({ route: 'home', creatingProfile: false }),
    { type: 'exit' },
  );
});

test('4.8A.2 request guard prevents stale async reads and detects Europe/Zurich month rollover', () => {
  const guard = createRequestGuard();
  const t1 = guard.next();
  assert.equal(guard.isCurrent(t1), true);
  const t2 = guard.next();
  assert.equal(guard.isCurrent(t1), false);
  assert.equal(guard.isCurrent(t2), true);
  guard.invalidate();
  assert.equal(guard.isCurrent(t2), false);

  // 2026-06-30T22:15:00Z is already 2026-07-01 00:15 in Europe/Zurich (CEST, UTC+2).
  const zurichJulyFirst = new Date('2026-06-30T22:15:00Z');
  assert.deepEqual(needsMonthRollover('2026-06', zurichJulyFirst), {
    currentMonth: '2026-07',
    shouldRollover: true,
  });
  assert.deepEqual(needsMonthRollover('2026-07', zurichJulyFirst), {
    currentMonth: '2026-07',
    shouldRollover: false,
  });
});

test('4.8A.2 deleting a profile cleans state.history and SQLite records without touching other profiles', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'swiss-budget-48a2-'));
  const dbPath = join(dir, 'shell.db');
  const clock = new Date('2026-07-01T12:00:00Z');
  const db1 = adaptNodeSqlite(dbPath);
  try {
    const store1 = await createSqliteStore(db1, { now: () => clock });
    const state = store1.state;
    state.onboarded = true;
    const p2 = core.newProfile('p-second', 'ru');
    p2.name = 'Удаляемый профиль';
    state.profiles.push(p2);
    state.activeProfileId = p2.id;
    state.history = [
      { profileId: 'default', month: '2026-06', actual: 450, note: 'Keep me' },
      { profileId: 'p-second', month: '2026-05', actual: 200, note: 'Remove 1' },
      { profileId: 'p-second', month: '2026-06', actual: 300, note: 'Remove 2' },
    ];
    await store1.save(state);

    // Cannot delete when only one profile exists.
    const single = removeProfileFromState(
      { ...state, profiles: [state.profiles[0]] },
      'default',
    );
    assert.equal(single.removed, false);

    // Remove p-second via shell helper + SQLite store.
    const { nextState, removed } = removeProfileFromState(
      store1.state,
      'p-second',
    );
    assert.equal(removed, true);
    assert.equal(nextState.activeProfileId, 'default');
    assert.equal(nextState.history.length, 1);
    assert.equal(nextState.history[0].profileId, 'default');

    await store1.removeProfile('p-second', nextState);
    db1.close();

    // Verify persistence across cold SQLite restart.
    const db2 = adaptNodeSqlite(dbPath);
    try {
      const store2 = await createSqliteStore(db2, { now: () => clock });
      assert.equal(store2.state.profiles.length, 1);
      assert.equal(store2.state.activeProfileId, 'default');
      assert.deepEqual(store2.state.history, [
        { profileId: 'default', month: '2026-06', actual: 450, note: 'Keep me' },
      ]);
    } finally {
      db2.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
