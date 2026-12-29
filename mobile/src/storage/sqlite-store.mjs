import {
  BACKUP_VERSION,
  BackupError,
  ConflictError,
  buildFullBackupEnvelope,
  buildMonthReport,
  buildPaymentRecord,
  buildPeriodView,
  buildProfileBackup,
  decodeBackup,
  inspectBackup,
  missingSnapshotsForProfile,
  newState,
  planProfileImport,
  planRolloverMonths,
  resolvePaymentSchedule,
  validateExpenseWrite,
  validatePaymentDate,
  zurichDate,
} from '../../../js/core/index.mjs';

const clone = (value) => JSON.parse(JSON.stringify(value));

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  profileId TEXT NOT NULL,
  type TEXT NOT NULL,
  date TEXT NOT NULL,
  scheduleId TEXT,
  paymentMonth TEXT,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_expenses_profile_date
  ON expenses(profileId, date);
CREATE INDEX IF NOT EXISTS idx_expenses_profile_type_date
  ON expenses(profileId, type, date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_profile_payment
  ON expenses(profileId, scheduleId, paymentMonth)
  WHERE scheduleId IS NOT NULL AND paymentMonth IS NOT NULL;
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  profileId TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_categories_profile
  ON categories(profileId);
CREATE TABLE IF NOT EXISTS months (
  profileId TEXT NOT NULL,
  month TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (profileId, month)
);
CREATE INDEX IF NOT EXISTS idx_months_profile
  ON months(profileId);
`;

function defaultId() {
  return (
    'exp-' +
    Date.now().toString(36) +
    '-' +
    Math.random().toString(36).slice(2, 10)
  );
}

// Persistent SQLite Store Adapter implementing the Swiss Budget Store Contract
// (same interface as js/modules/storage.mjs and js/core/memory-store.mjs).
export async function createSqliteStore(
  db,
  { now = () => new Date(), nextId = defaultId } = {},
) {
  const today = () => zurichDate(now());
  const activeMonth = () => today().slice(0, 7);

  // Best-effort reliability PRAGMAs (no schema changes; safely skipped on unsupported shims).
  for (const pragma of [
    'PRAGMA busy_timeout = 5000;',
    'PRAGMA journal_mode = WAL;',
    'PRAGMA synchronous = NORMAL;',
  ]) {
    try {
      await db.execAsync(pragma);
    } catch {
      // Some environments (e.g. :memory: or minimal mocks) do not support every PRAGMA.
    }
  }

  await db.execAsync(SCHEMA_SQL);

  let state;
  let observedMonth;
  let queue = Promise.resolve();

  function validateLoadedState(candidate) {
    if (
      !candidate ||
      typeof candidate !== 'object' ||
      Array.isArray(candidate) ||
      !Array.isArray(candidate.profiles) ||
      candidate.profiles.length === 0 ||
      typeof candidate.activeProfileId !== 'string' ||
      !candidate.profiles.some((p) => p && typeof p.id === 'string' && p.id === candidate.activeProfileId)
    ) {
      throw new Error('Corrupted persisted state in SQLite');
    }
    return candidate;
  }

  async function recurringThrough(profileId, month) {
    const rows = await db.getAllAsync(
      `SELECT data FROM expenses
       WHERE profileId = ? AND type = 'recurring' AND date <= ?`,
      [profileId, month + '-31'],
    );
    return rows.map((row) => JSON.parse(row.data));
  }

  async function monthRows(profileId, start, end = start) {
    const rows = await db.getAllAsync(
      `SELECT data FROM expenses
       WHERE profileId = ? AND date >= ? AND date <= ?`,
      [profileId, start + '-01', end + '-31'],
    );
    return rows.map((row) => JSON.parse(row.data));
  }

  async function profileCategories(profileId) {
    const rows = await db.getAllAsync(
      'SELECT data FROM categories WHERE profileId = ?',
      [profileId],
    );
    return rows.map((row) => JSON.parse(row.data));
  }

  async function getSnapshot(profileId, month) {
    const row = await db.getFirstAsync(
      'SELECT data FROM months WHERE profileId = ? AND month = ?',
      [profileId, month],
    );
    return row ? JSON.parse(row.data) : undefined;
  }

  async function buildBackupData() {
    const expenseRows = await db.getAllAsync('SELECT data FROM expenses');
    const categoryRows = await db.getAllAsync('SELECT data FROM categories');
    const monthEntries = await db.getAllAsync('SELECT data FROM months');
    return {
      version: BACKUP_VERSION,
      state: clone(state),
      expenseData: {
        expenses: expenseRows.map((row) => JSON.parse(row.data)),
        categories: categoryRows.map((row) => JSON.parse(row.data)),
      },
      months: monthEntries.map((row) => JSON.parse(row.data)),
      observedMonth,
    };
  }

  async function saveRecoveryInTxn(reason) {
    const backup = await buildBackupData();
    const record = {
      savedAt: now().toISOString(),
      reason,
      backup,
    };
    await db.runAsync(
      'INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)',
      ['recoveryBackup', JSON.stringify(record)],
    );
  }

  async function clearRecoveryInTxn() {
    await db.runAsync('DELETE FROM meta WHERE key = ?', ['recoveryBackup']);
  }

  async function insertProfileRecordsInTxn(expenseData, monthEntries) {
    for (const row of expenseData.expenses) {
      await db.runAsync(
        `INSERT INTO expenses
         (id, profileId, type, date, scheduleId, paymentMonth, data)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          row.profileId,
          row.type,
          row.date,
          row.scheduleId ?? null,
          row.paymentMonth ?? null,
          JSON.stringify(row),
        ],
      );
    }
    for (const row of expenseData.categories) {
      await db.runAsync(
        'INSERT INTO categories(id, profileId, data) VALUES (?, ?, ?)',
        [row.id, row.profileId, JSON.stringify(row)],
      );
    }
    for (const entry of monthEntries) {
      await db.runAsync(
        'INSERT INTO months(profileId, month, data) VALUES (?, ?, ?)',
        [entry.profileId, entry.month, JSON.stringify(entry)],
      );
    }
  }

  async function replaceTablesInTxn(nextState, expenseData, nextMonths, month) {
    await db.runAsync('DELETE FROM expenses');
    await db.runAsync('DELETE FROM categories');
    await db.runAsync('DELETE FROM months');
    await insertProfileRecordsInTxn(expenseData, nextMonths);
    observedMonth = month;
    await persistStateInTxn(nextState);
    await db.runAsync(
      'INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)',
      ['observedMonth', observedMonth],
    );
  }

  function requireProfile(profileId) {
    const profile = state.profiles.find((p) => p.id === profileId);
    if (!profile) throw new ConflictError();
    return profile;
  }

  async function advanceProfileSnapshotsInTxn(profile, previous, target) {
    const rolloverMonths = planRolloverMonths(previous, target);
    if (!rolloverMonths.length) return;
    const existingRows = await db.getAllAsync(
      `SELECT data FROM months
       WHERE profileId = ? AND month >= ? AND month <= ?`,
      [profile.id, previous, rolloverMonths.at(-1)],
    );
    const existing = existingRows.map((row) => JSON.parse(row.data));
    const recurring = await recurringThrough(profile.id, previous);
    const cats = await profileCategories(profile.id);
    for (const entry of missingSnapshotsForProfile(
      profile,
      rolloverMonths,
      existing,
      recurring,
      cats,
    )) {
      await db.runAsync(
        'INSERT INTO months(profileId, month, data) VALUES (?, ?, ?)',
        [entry.profileId, entry.month, JSON.stringify(entry)],
      );
    }
  }

  async function advanceIfNeededInTxn(target = activeMonth()) {
    const previous = observedMonth;
    const rolloverMonths = planRolloverMonths(previous, target);
    if (!rolloverMonths.length) {
      if (!previous) {
        observedMonth = target;
        await db.runAsync(
          'INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)',
          ['observedMonth', observedMonth],
        );
      }
      return;
    }
    observedMonth = target;
    await db.runAsync(
      'INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)',
      ['observedMonth', observedMonth],
    );
    if (!state.onboarded) return;
    for (const profile of state.profiles) {
      await advanceProfileSnapshotsInTxn(profile, previous, target);
    }
  }

  async function persistStateInTxn(nextState) {
    state = clone(nextState);
    await db.runAsync(
      'INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)',
      ['state', JSON.stringify(state)],
    );
  }

  function enqueue(work) {
    const run = queue.then(async () => {
      const prevState = state;
      const prevObservedMonth = observedMonth;
      let result;
      try {
        await db.withTransactionAsync(async () => {
          result = await work();
        });
        return result;
      } catch (error) {
        state = prevState;
        observedMonth = prevObservedMonth;
        throw error;
      }
    });
    queue = run.catch(() => {});
    return run;
  }

  async function readSerialized(work) {
    await queue;
    return work();
  }

  // Load or initialize persistent state.
  await enqueue(async () => {
    const stateRow = await db.getFirstAsync(
      'SELECT value FROM meta WHERE key = ?',
      ['state'],
    );
    const monthRow = await db.getFirstAsync(
      'SELECT value FROM meta WHERE key = ?',
      ['observedMonth'],
    );
    if (stateRow) {
      let parsed;
      try {
        parsed = JSON.parse(stateRow.value);
      } catch {
        throw new Error('Corrupted persisted state JSON in SQLite');
      }
      state = validateLoadedState(parsed);
      observedMonth = monthRow?.value ?? activeMonth();
      await advanceIfNeededInTxn();
    } else {
      state = newState();
      observedMonth = activeMonth();
      await db.runAsync(
        'INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)',
        ['schemaVersion', '1'],
      );
      await persistStateInTxn(state);
      await db.runAsync(
        'INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)',
        ['observedMonth', observedMonth],
      );
    }
  });

  return {
    get state() {
      return clone(state);
    },
    get observedMonth() {
      return observedMonth;
    },
    rollover() {
      return enqueue(() => advanceIfNeededInTxn());
    },
    save(nextState) {
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        await persistStateInTxn(nextState);
      });
    },
    readPeriod(profileId, month, end = month) {
      return readSerialized(async () => {
        const rows = await monthRows(profileId, month);
        const journal =
          end !== month ? await monthRows(profileId, month, end) : undefined;
        const recurring = await recurringThrough(profileId, month);
        const cats = await profileCategories(profileId);
        const historical = await getSnapshot(profileId, month);
        let journalSnapshot = false;
        if (end !== month) {
          const snap = await db.getFirstAsync(
            `SELECT 1 AS hit FROM months
             WHERE profileId = ? AND month >= ? AND month <= ? LIMIT 1`,
            [profileId, month, end],
          );
          journalSnapshot = Boolean(snap);
        }
        return buildPeriodView({
          rows,
          journal,
          recurring,
          categories: cats,
          historical,
          journalSnapshot,
          month,
          end,
          observedMonth,
        });
      });
    },
    saveExpense(item, editing = false) {
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        const profile = requireProfile(item.profileId);
        const existingRow = await db.getFirstAsync(
          'SELECT data FROM expenses WHERE id = ?',
          [item.id],
        );
        const previous = existingRow ? JSON.parse(existingRow.data) : null;
        if (!editing && previous) throw new ConflictError();
        const next = validateExpenseWrite(item, {
          editing,
          previous,
          archivedCategories: profile.archivedCategories ?? {},
        });
        await db.runAsync(
          editing
            ? `INSERT OR REPLACE INTO expenses
               (id, profileId, type, date, scheduleId, paymentMonth, data)
               VALUES (?, ?, ?, ?, ?, ?, ?)`
            : `INSERT INTO expenses
               (id, profileId, type, date, scheduleId, paymentMonth, data)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            next.id,
            next.profileId,
            next.type,
            next.date,
            next.scheduleId ?? null,
            next.paymentMonth ?? null,
            JSON.stringify(next),
          ],
        );
      });
    },
    confirmPayment(profileId, month, scheduleId, date) {
      if (!validatePaymentDate(date, month, today())) {
        return Promise.reject(new Error('Invalid payment date'));
      }
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        const profile = requireProfile(profileId);
        const duplicate = await db.getFirstAsync(
          `SELECT id FROM expenses
           WHERE profileId = ? AND scheduleId = ? AND paymentMonth = ?`,
          [profileId, scheduleId, month],
        );
        if (duplicate) return;
        const history = await getSnapshot(profileId, month);
        let schedule;
        if (!scheduleId.startsWith('budget:') && !history) {
          const row = await db.getFirstAsync(
            'SELECT data FROM expenses WHERE id = ?',
            [scheduleId],
          );
          schedule = row ? JSON.parse(row.data) : undefined;
        }
        const resolved = resolvePaymentSchedule({
          scheduleId,
          profileId,
          profile,
          month,
          observedMonth,
          date,
          history,
          schedule,
        });
        const record = buildPaymentRecord({
          id: nextId(),
          profileId,
          scheduleId,
          month,
          schedule: resolved,
          date,
          now: now().toISOString(),
        });
        await db.runAsync(
          `INSERT INTO expenses
           (id, profileId, type, date, scheduleId, paymentMonth, data)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            record.id,
            record.profileId,
            record.type,
            record.date,
            record.scheduleId,
            record.paymentMonth,
            JSON.stringify(record),
          ],
        );
      });
    },
    undoPayment(profileId, id) {
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        requireProfile(profileId);
        const row = await db.getFirstAsync(
          'SELECT data FROM expenses WHERE id = ?',
          [id],
        );
        const item = row ? JSON.parse(row.data) : null;
        if (item?.profileId !== profileId || item.type !== 'recurring-payment')
          throw new ConflictError();
        await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
      });
    },
    saveCategory(item, nextState) {
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        requireProfile(item.profileId);
        const existing = await db.getFirstAsync(
          'SELECT id FROM categories WHERE id = ?',
          [item.id],
        );
        if (existing) throw new ConflictError();
        await db.runAsync(
          'INSERT INTO categories(id, profileId, data) VALUES (?, ?, ?)',
          [item.id, item.profileId, JSON.stringify(item)],
        );
        await persistStateInTxn(nextState);
      });
    },
    removeExpense(profileId, id) {
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        requireProfile(profileId);
        const row = await db.getFirstAsync(
          'SELECT data FROM expenses WHERE id = ?',
          [id],
        );
        const item = row ? JSON.parse(row.data) : null;
        if (item?.profileId !== profileId || item.type === 'recurring-payment')
          throw new ConflictError();
        await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
      });
    },
    removeProfile(profileId, nextState) {
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        requireProfile(profileId);
        await db.runAsync('DELETE FROM expenses WHERE profileId = ?', [
          profileId,
        ]);
        await db.runAsync('DELETE FROM categories WHERE profileId = ?', [
          profileId,
        ]);
        await db.runAsync('DELETE FROM months WHERE profileId = ?', [
          profileId,
        ]);
        const cleanedState = Array.isArray(nextState?.history)
          ? {
              ...nextState,
              history: nextState.history.filter(
                (row) => row.profileId !== profileId,
              ),
            }
          : nextState;
        await persistStateInTxn(cleanedState);
      });
    },
    backup() {
      return readSerialized(buildBackupData);
    },
    readMonth(profileId, month) {
      return readSerialized(async () => {
        const base = await getSnapshot(profileId, month);
        const rows = await monthRows(profileId, month);
        const cats = await profileCategories(profileId);
        const history = state.history.find(
          (row) => row.profileId === profileId && row.month === month,
        );
        return buildMonthReport({ base, rows, categories: cats, history });
      });
    },
    saveMonth(base) {
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        requireProfile(base.profileId);
        if (base.month >= observedMonth) throw new Error('Current month');
        await db.runAsync(
          'INSERT OR REPLACE INTO months(profileId, month, data) VALUES (?, ?, ?)',
          [base.profileId, base.month, JSON.stringify(base)],
        );
      });
    },
    replace(
      nextState,
      expenseData,
      nextMonths = [],
      month = activeMonth(),
    ) {
      return enqueue(async () => {
        await replaceTablesInTxn(nextState, expenseData, nextMonths, month);
        if (
          nextState?.onboarded === false &&
          !expenseData.expenses.length &&
          !expenseData.categories.length &&
          !nextMonths.length
        ) {
          await clearRecoveryInTxn();
        }
      });
    },
    async exportFullBackup({ sourceApp = 'native' } = {}) {
      await enqueue(() => advanceIfNeededInTxn());
      const raw = await readSerialized(buildBackupData);
      return buildFullBackupEnvelope(raw, {
        sourceApp,
        exportedAt: now().toISOString(),
      });
    },
    async exportProfileBackup(profileId, { sourceApp = 'native' } = {}) {
      await enqueue(() => advanceIfNeededInTxn());
      const raw = await readSerialized(buildBackupData);
      return buildProfileBackup(raw, profileId, {
        sourceApp,
        exportedAt: now().toISOString(),
      });
    },
    async importFullBackup(rawBackup, { saveRecovery = true } = {}) {
      const decoded = decodeBackup(rawBackup, now());
      await enqueue(async () => {
        if (saveRecovery && state?.onboarded) {
          await saveRecoveryInTxn('full-import');
        }
        await replaceTablesInTxn(
          decoded.state,
          decoded.expenseData,
          decoded.months,
          decoded.observedMonth,
        );
        await advanceIfNeededInTxn(activeMonth());
      });
      return decoded;
    },
    importProfileBackup(
      rawOrInspected,
      {
        sourceProfileId,
        strategy = 'as-new',
        targetProfileId = null,
        saveRecovery = true,
      } = {},
    ) {
      return enqueue(async () => {
        await advanceIfNeededInTxn();
        const currentSnapshot = await buildBackupData();
        const inspected =
          rawOrInspected && rawOrInspected.decoded && rawOrInspected.profiles
            ? rawOrInspected
            : inspectBackup(rawOrInspected, currentSnapshot, now());
        const plan = planProfileImport(inspected, currentSnapshot, {
          sourceProfileId,
          strategy,
          targetProfileId,
        });
        if (saveRecovery && strategy === 'replace' && state?.onboarded) {
          await saveRecoveryInTxn('profile-replace');
        }
        const nextState = clone(state);
        if (strategy === 'replace') {
          await db.runAsync('DELETE FROM expenses WHERE profileId = ?', [
            plan.targetProfileId,
          ]);
          await db.runAsync('DELETE FROM categories WHERE profileId = ?', [
            plan.targetProfileId,
          ]);
          await db.runAsync('DELETE FROM months WHERE profileId = ?', [
            plan.targetProfileId,
          ]);
          const idx = nextState.profiles.findIndex(
            (p) => p.id === plan.targetProfileId,
          );
          if (idx >= 0) nextState.profiles[idx] = plan.profile;
          else nextState.profiles.push(plan.profile);
          nextState.history = [
            ...nextState.history.filter(
              (h) => h.profileId !== plan.targetProfileId,
            ),
            ...plan.history,
          ];
        } else {
          const isFreshPlaceholder =
            !nextState.onboarded &&
            nextState.profiles.length === 1 &&
            currentSnapshot.expenseData.expenses.length === 0 &&
            currentSnapshot.expenseData.categories.length === 0 &&
            currentSnapshot.months.length === 0 &&
            currentSnapshot.state.history.length === 0;
          if (isFreshPlaceholder) {
            nextState.profiles = [plan.profile];
          } else {
            nextState.profiles.push(plan.profile);
          }
          nextState.history = [...nextState.history, ...plan.history];
        }
        nextState.onboarded = true;
        nextState.activeProfileId = plan.targetProfileId;

        await insertProfileRecordsInTxn(plan.expenseData, plan.months);
        if (plan.observedMonth && plan.observedMonth < observedMonth) {
          await advanceProfileSnapshotsInTxn(
            plan.profile,
            plan.observedMonth,
            observedMonth,
          );
        }
        await persistStateInTxn(nextState);
        return plan;
      });
    },
    getRecoveryInfo() {
      return readSerialized(async () => {
        const row = await db.getFirstAsync(
          'SELECT value FROM meta WHERE key = ?',
          ['recoveryBackup'],
        );
        if (!row) return null;
        try {
          const parsed = JSON.parse(row.value);
          const profiles = parsed?.backup?.state?.profiles ?? [];
          if (!Array.isArray(profiles) || !profiles.length) return null;
          return {
            savedAt: parsed.savedAt ?? null,
            reason: parsed.reason ?? 'import',
            profileCount: profiles.length,
            profileNames: profiles.map((p) => p.name),
          };
        } catch {
          return null;
        }
      });
    },
    restoreRecoverySnapshot() {
      return enqueue(async () => {
        const row = await db.getFirstAsync(
          'SELECT value FROM meta WHERE key = ?',
          ['recoveryBackup'],
        );
        if (!row) {
          throw new BackupError('RECOVERY_MISSING', 'No recovery snapshot available');
        }
        let parsed;
        try {
          parsed = JSON.parse(row.value);
        } catch {
          throw new BackupError('CORRUPT_SNAPSHOT', 'Recovery snapshot JSON is corrupted');
        }
        const decoded = decodeBackup(parsed?.backup, now());
        await replaceTablesInTxn(
          decoded.state,
          decoded.expenseData,
          decoded.months,
          decoded.observedMonth,
        );
        await advanceIfNeededInTxn(activeMonth());
        await clearRecoveryInTxn();
        return decoded;
      });
    },
    importJsonBackup(rawBackup) {
      return this.importFullBackup(rawBackup, { saveRecovery: false });
    },
  };
}
