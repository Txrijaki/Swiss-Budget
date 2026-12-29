import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  buildFullBackupEnvelope,
  buildProfileBackup,
  newProfile,
  newState,
  snapshot,
} from '../../js/core/index.mjs';
import {
  formatBackupError,
  isTemporaryBackupFilename,
  sanitizeErrorDetail,
} from '../../mobile/src/backup-helpers.mjs';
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

test('4.8D MVP lifecycle: onboarding, profile isolation, payments, 2026→2027 rollover, recovery, reset', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'swiss-budget-mvp-'));
  const dbPath = join(dir, 'mvp.db');
  let clock = new Date('2026-12-15T12:00:00Z');
  const db = adaptNodeSqlite(dbPath);
  try {
    const store = await createSqliteStore(db, { now: () => clock });

    // Onboarding in French + second profile in Italian.
    const next = structuredClone(store.state);
    next.onboarded = true;
    next.lang = 'fr';
    next.profiles[0].name = 'Léman';
    next.profiles[0].canton = 'VD';
    next.profiles[0].gross = 6800;
    const profileIt = newProfile('ticino', 'it');
    profileIt.name = 'Lugano';
    profileIt.canton = 'TI';
    profileIt.gross = 5900;
    next.profiles.push(profileIt);
    next.activeProfileId = 'default';
    await store.save(next);

    // Profile isolation: expense, income, recurring, category strictly scoped.
    await store.saveExpense({
      id: 'exp-vd-1',
      profileId: 'default',
      name: 'Migros',
      categoryId: 'sys-food',
      amount: 85.4,
      note: 'Courses',
      type: 'regular',
      date: '2026-12-10',
      createdAt: '2026-12-10T10:00:00Z',
    });
    await store.saveExpense({
      id: 'inc-vd-1',
      profileId: 'default',
      name: 'Bonus',
      categoryId: 'income-default',
      amount: 500,
      note: '',
      type: 'regular',
      direction: 'income',
      date: '2026-12-12',
      createdAt: '2026-12-12T10:00:00Z',
    });
    await store.saveExpense({
      id: 'rec-vd-1',
      profileId: 'default',
      name: 'SBB GA',
      categoryId: 'sys-transport',
      amount: 340,
      note: '',
      type: 'recurring',
      date: '2026-12-01',
      createdAt: '2026-12-01T08:00:00Z',
    });

    const tiDec = await store.readPeriod('ticino', '2026-12');
    assert.equal(tiDec.rows.length, 0);

    // Confirm recurring payment twice: idempotent guard keeps strictly 1 payment row.
    await store.confirmPayment('default', '2026-12', 'rec-vd-1', '2026-12-15');
    await store.confirmPayment('default', '2026-12', 'rec-vd-1', '2026-12-14');
    const vdAfterPay = await store.readPeriod('default', '2026-12');
    const payments = vdAfterPay.rows.filter((r) => r.type === 'recurring-payment');
    assert.equal(payments.length, 1);
    const payment = payments[0];

    // DB-level unique index idx_expenses_profile_payment blocks duplicate inserts.
    await assert.rejects(() =>
      db.runAsync(
        `INSERT INTO expenses (id, profileId, type, date, scheduleId, paymentMonth, data)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ['dup-pay', 'default', 'recurring-payment', '2026-12-14', 'rec-vd-1', '2026-12', JSON.stringify(payment)],
      ),
    );

    await store.undoPayment('default', payment.id);
    const vdAfterUndo = await store.readPeriod('default', '2026-12');
    assert.equal(vdAfterUndo.rows.some((r) => r.type === 'recurring-payment'), false);
    await store.confirmPayment('default', '2026-12', 'rec-vd-1', '2026-12-15');

    // Month rollover 2026-12 -> 2027-01: Dec snapshot closed, Serafe 335 -> 312 CHF, lang kept.
    clock = new Date('2027-01-10T12:00:00Z');
    await store.rollover();
    assert.equal(store.state.lang, 'fr');
    const decClosed = await store.readMonth('default', '2026-12');
    assert.ok(decClosed.base?.budget);
    const decSerafe = decClosed.base.budget.find((b) => b.id === 'serafe');
    const jan2027 = snapshot(store.state.profiles[0], '2027-01', [], []);
    const janSerafe = jan2027.budget.find((b) => b.id === 'serafe');
    assert.equal(decSerafe.amount, 2792);
    assert.equal(janSerafe.amount, 2600);

    // Export full backup + profile backup, restore another full backup, then recover prior state.
    const fullExport = await store.exportFullBackup({ sourceApp: 'native' });
    assert.equal(fullExport.state.lang, 'fr');
    const profExport = await store.exportProfileBackup('default', { sourceApp: 'native' });
    assert.equal(profExport.preferences.lang, 'fr');

    const altState = newState();
    altState.onboarded = true;
    altState.lang = 'en';
    altState.profiles[0].name = 'Temp';
    const altBackup = buildFullBackupEnvelope(
      {
        state: altState,
        expenseData: { expenses: [], categories: [] },
        months: [],
        observedMonth: '2027-01',
      },
      { sourceApp: 'pwa', exportedAt: '2027-01-10T12:00:00Z' },
    );
    await store.importFullBackup(altBackup, { saveRecovery: true });
    assert.equal(store.state.profiles[0].name, 'Temp');
    const recInfo = await store.getRecoveryInfo();
    assert.equal(recInfo.profileCount, 2);

    await store.restoreRecoverySnapshot();
    assert.equal(store.state.lang, 'fr');
    assert.equal(store.state.profiles.length, 2);
    assert.equal(await store.getRecoveryInfo(), null);

    // Full reset clears recovery & preserves selected language.
    const reset = newState();
    reset.lang = 'fr';
    reset.profiles = [newProfile(reset.activeProfileId, 'fr')];
    await store.replace(reset, { expenses: [], categories: [] }, []);
    assert.equal(store.state.onboarded, false);
    assert.equal(store.state.lang, 'fr');
    assert.equal(await store.getRecoveryInfo(), null);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('4.8D first-launch as-new profile import replaces untouched placeholder without ghost profile', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'swiss-budget-first-import-'));
  const dbPath = join(dir, 'first.db');
  const db = adaptNodeSqlite(dbPath);
  try {
    const store = await createSqliteStore(db, { now: () => new Date('2026-12-20T12:00:00Z') });
    assert.equal(store.state.onboarded, false);
    assert.equal(store.state.profiles.length, 1);

    const srcState = newState();
    srcState.onboarded = true;
    srcState.lang = 'it';
    srcState.profiles[0].id = 'p-src';
    srcState.profiles[0].name = 'Profilo Importato';
    srcState.profiles[0].canton = 'TI';
    srcState.activeProfileId = 'p-src';
    const profileBackup = buildProfileBackup(
      {
        state: srcState,
        expenseData: {
          expenses: [
            {
              id: 'e-1',
              profileId: 'p-src',
              name: 'Caffè',
              categoryId: 'sys-food',
              amount: 4.5,
              note: '',
              type: 'regular',
              date: '2026-12-19',
              createdAt: '2026-12-19T08:00:00Z',
            },
          ],
          categories: [],
        },
        months: [],
        observedMonth: '2026-12',
      },
      'p-src',
      { sourceApp: 'pwa', exportedAt: '2026-12-20T10:00:00Z' },
    );

    // Fresh untouched DB: replaces placeholder instead of leaving ghost "Mein Profil".
    await store.importProfileBackup(profileBackup, {
      sourceProfileId: 'p-src',
      strategy: 'as-new',
    });
    assert.equal(store.state.onboarded, true);
    assert.equal(store.state.profiles.length, 1);
    assert.equal(store.state.profiles[0].name, 'Profilo Importato');

    // Already onboarded DB: as-new keeps appending as separate profile.
    await store.importProfileBackup(profileBackup, {
      sourceProfileId: 'p-src',
      strategy: 'as-new',
    });
    assert.equal(store.state.profiles.length, 2);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('4.8D privacy helpers match temp backup filenames and sanitize error details', () => {
  assert.equal(isTemporaryBackupFilename('swiss-budget-backup-2026-12-29.json'), true);
  assert.equal(isTemporaryBackupFilename('swiss-budget-profile-max-2026-12-29.json'), true);
  assert.equal(isTemporaryBackupFilename('notes.json'), false);
  assert.equal(isTemporaryBackupFilename('../swiss-budget-backup-2026-12-29.json'), false);
  assert.equal(isTemporaryBackupFilename('swiss-budget.db'), false);

  assert.equal(
    sanitizeErrorDetail('Failed opening file:///var/mobile/Containers/Data/secret/backup.json'),
    'Failed opening [path]',
  );
  assert.equal(
    sanitizeErrorDetail('ENOENT: /data/user/0/ch.swissbudget.app/cache/temp.json missing'),
    'ENOENT: [path] missing',
  );
  assert.equal(
    sanitizeErrorDetail('Cannot read /Users/alice/Downloads/payroll.json'),
    'Cannot read [path]',
  );
  assert.equal(sanitizeErrorDetail('Bad payload {"gross":9000,"name":"Alice"}'), '[redacted]');
  assert.equal(sanitizeErrorDetail('SyntaxError: unexpected "token"'), '[redacted]');
  assert.ok(sanitizeErrorDetail('x'.repeat(500)).length <= 160);

  const formatted = formatBackupError(
    { code: 'FILE_READ_ERROR', message: 'Cannot access /var/mobile/Containers/backup.json' },
    'de',
  );
  assert.equal(formatted.code, 'FILE_READ_ERROR');
  assert.ok(!formatted.detail.includes('/var/mobile'));
  assert.ok(formatted.detail.includes('[path]'));
});
