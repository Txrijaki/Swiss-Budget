import { zurichDate } from '../core/months.mjs';
import { BACKUP_VERSION, LEGACY_KEY, migrateLegacy } from '../core/state.mjs';
import {
  ConflictError,
  buildMonthReport,
  buildPaymentRecord,
  buildPeriodView,
  missingSnapshotsForProfile,
  planRolloverMonths,
  resolvePaymentSchedule,
  validateExpenseWrite,
  validatePaymentDate,
} from '../core/operations.mjs';

export { ConflictError };

const DB = 'swiss-budget-expenses';
const STATE = 'state';
const EXPENSES = 'expenses';
const CATEGORIES = 'categories';
const MONTHS = 'months';
const ALL_STORES = [STATE, EXPENSES, CATEGORIES, MONTHS];
const KEY = 'app';
const REVISION = 'revision';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      const expenses = db.objectStoreNames.contains(EXPENSES)
        ? request.transaction.objectStore(EXPENSES)
        : db.createObjectStore(EXPENSES, { keyPath: 'id' });
      if (!expenses.indexNames.contains('profileId')) {
        expenses.createIndex('profileId', 'profileId');
        expenses.createIndex('profileDate', ['profileId', 'date']);
      }
      if (!expenses.indexNames.contains('profileTypeDate')) {
        expenses.createIndex('profileTypeDate', ['profileId', 'type', 'date']);
      }
      if (!db.objectStoreNames.contains(CATEGORIES)) {
        db.createObjectStore(CATEGORIES, { keyPath: 'id' }).createIndex(
          'profileId',
          'profileId',
        );
      }
      if (!db.objectStoreNames.contains(STATE)) db.createObjectStore(STATE);
      expenses.createIndex(
        'profilePayment',
        ['profileId', 'scheduleId', 'paymentMonth'],
        { unique: true },
      );
      db.createObjectStore(MONTHS, {
        keyPath: ['profileId', 'month'],
      }).createIndex('profileId', 'profileId');
    };
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(
        new DOMException(
          'Close older Swiss Budget tabs before upgrading',
          'BlockedUpgradeError',
        ),
      );
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

function transaction(db, stores, mode, work) {
  return new Promise((resolve, reject) => {
    const txn = db.transaction(stores, mode);
    let result, failure;
    txn.oncomplete = () => resolve(result);
    txn.onabort = () =>
      reject(failure ?? txn.error ?? new Error('Storage transaction aborted'));
    const run = (callback) => {
      try {
        callback();
      } catch (error) {
        failure = error;
        txn.abort();
      }
    };
    const receive = (request, callback) => {
      request.onsuccess = () => run(() => callback(request.result));
    };
    run(() =>
      work(
        (name) => txn.objectStore(name),
        receive,
        (value) => {
          result = value;
        },
      ),
    );
  });
}

function collect(requests, receive, ready) {
  const results = {};
  let pending = Object.keys(requests).length;
  for (const [name, request] of Object.entries(requests)) {
    receive(request, (value) => {
      results[name] = value;
      if (--pending === 0) ready(results);
    });
  }
}

const activeMonth = () => zurichDate().slice(0, 7);
const dateRange = (profileId, start, end = start) =>
  IDBKeyRange.bound([profileId, start + '-01'], [profileId, end + '-31']);
const recurringThrough = (table, profileId, month) =>
  table(EXPENSES)
    .index('profileTypeDate')
    .getAll(
      IDBKeyRange.bound(
        [profileId, 'recurring', ''],
        [profileId, 'recurring', month + '-31'],
      ),
    );
const monthRows = (table, profileId, start, end) =>
  table(EXPENSES)
    .index('profileDate')
    .getAll(dateRange(profileId, start, end));

function advanceMonth(record, table, receive, now, after) {
  const previous = record.observedMonth;
  if (previous && previous >= now) {
    after(false);
    return;
  }
  record.observedMonth = now;
  const profiles =
    record.state.onboarded && previous ? record.state.profiles : [];
  if (!profiles.length) {
    after(true);
    return;
  }
  const months = planRolloverMonths(previous, now);
  let remaining = profiles.length;
  for (const profile of profiles) {
    collect(
      {
        existing: table(MONTHS).getAll(
          IDBKeyRange.bound(
            [profile.id, previous],
            [profile.id, months.at(-1)],
          ),
        ),
        recurring: recurringThrough(table, profile.id, previous),
        categories: table(CATEGORIES).index('profileId').getAll(profile.id),
      },
      receive,
      ({ existing, recurring, categories }) => {
        for (const entry of missingSnapshotsForProfile(
          profile,
          months,
          existing,
          recurring,
          categories,
        ))
          table(MONTHS).add(entry);
        if (--remaining === 0) after(true);
      },
    );
  }
}

export function readLegacy() {
  const value = localStorage.getItem(LEGACY_KEY);
  if (value === null) return null;
  const legacy = JSON.parse(value);
  if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) {
    throw new SyntaxError('Invalid legacy state');
  }
  return legacy;
}

export async function openStore() {
  const db = await openDatabase();
  const initial = await transaction(
    db,
    ALL_STORES,
    'readwrite',
    (table, receive, done) => {
      receive(table(STATE).get(KEY), (record) => {
        if (record) {
          advanceMonth(record, table, receive, activeMonth(), (changed) => {
            if (changed) {
              record.revision++;
              table(STATE).put(record, KEY);
              table(STATE).put(record.revision, REVISION);
            }
            done(record);
          });
          return;
        }
        collect(
          {
            expenses: table(EXPENSES).getAll(),
            categories: table(CATEGORIES).getAll(),
          },
          receive,
          (data) => {
            const record = {
              state: migrateLegacy(readLegacy(), data),
              revision: 0,
              observedMonth: activeMonth(),
            };
            table(STATE).add(record, KEY);
            table(STATE).add(record.revision, REVISION);
            done(record);
          },
        );
      });
    },
  );
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // The IndexedDB transaction already committed, including the migration.
  }

  let revision = initial.revision;
  let observedMonth = initial.observedMonth;
  let queue = Promise.resolve();

  function mutate(stores, change, now = activeMonth()) {
    const advance = now > observedMonth;
    const committed = queue
      .then(() =>
        transaction(
          db,
          advance ? ALL_STORES : [STATE, ...stores],
          'readwrite',
          (table, receive, done) => {
            receive(table(STATE).get(KEY), (record) => {
              if (record.revision !== revision) throw new ConflictError();
              const update = () => {
                change(record, table, receive);
                record.revision++;
                table(STATE).put(record, KEY);
                table(STATE).put(record.revision, REVISION);
                done({
                  revision: record.revision,
                  observedMonth: record.observedMonth,
                });
              };
              if (advance) advanceMonth(record, table, receive, now, update);
              else update();
            });
          },
        ),
      )
      .then((committed) => {
        revision = committed.revision;
        observedMonth = committed.observedMonth;
      });
    queue = committed.catch(() => {});
    return committed;
  }

  async function read(stores, requests) {
    await queue;
    return transaction(
      db,
      [STATE, ...stores],
      'readonly',
      (table, receive, done) => {
        collect(
          { revision: table(STATE).get(REVISION), ...requests(table) },
          receive,
          ({ revision: version, ...data }) => {
            if (version !== revision) throw new ConflictError();
            done(data);
          },
        );
      },
    );
  }

  function deleteForProfile(table, profileId, receive) {
    const store = table;
    receive(
      store.index('profileId').openKeyCursor(IDBKeyRange.only(profileId)),
      (cursor) => {
        if (!cursor) return;
        store.delete(cursor.primaryKey);
        cursor.continue();
      },
    );
  }

  function requireProfile(record, profileId) {
    if (!record.state.profiles.some((profile) => profile.id === profileId))
      throw new ConflictError();
  }

  return {
    initial: initial.state,
    save(state) {
      const snapshot = structuredClone(state);
      return mutate([], (record) => {
        record.state = snapshot;
      });
    },
    get observedMonth() {
      return observedMonth;
    },
    rollover() {
      const now = activeMonth();
      return now > observedMonth ? mutate([], () => {}, now) : queue;
    },
    async readPeriod(profileId, month, end = month) {
      const {
        rows,
        journal,
        recurring,
        categories,
        historical,
        journalSnapshot,
      } = await read([EXPENSES, CATEGORIES, MONTHS], (table) => ({
        rows: monthRows(table, profileId, month),
        ...(end !== month
          ? {
              journal: monthRows(table, profileId, month, end),
              journalSnapshot: table(MONTHS).getKey(
                IDBKeyRange.bound([profileId, month], [profileId, end]),
              ),
            }
          : {}),
        recurring: recurringThrough(table, profileId, month),
        categories: table(CATEGORIES).index('profileId').getAll(profileId),
        historical: table(MONTHS).get([profileId, month]),
      }));
      return buildPeriodView({
        rows,
        journal,
        recurring,
        categories,
        historical,
        journalSnapshot,
        month,
        end,
        observedMonth,
      });
    },
    saveExpense(item, editing) {
      return mutate([EXPENSES], (record, table, receive) => {
        requireProfile(record, item.profileId);
        const store = table(EXPENSES);
        const archivedCategories =
          record.state.profiles.find((profile) => profile.id === item.profileId)
            .archivedCategories ?? {};
        if (!editing) {
          store.add(
            validateExpenseWrite(item, { editing: false, archivedCategories }),
          );
          return;
        }
        receive(store.get(item.id), (previous) => {
          store.put(
            validateExpenseWrite(item, {
              editing: true,
              previous,
              archivedCategories,
            }),
          );
        });
      });
    },
    confirmPayment(profileId, month, scheduleId, date) {
      if (!validatePaymentDate(date, month)) {
        return Promise.reject(new Error('Invalid payment date'));
      }
      return mutate([EXPENSES, MONTHS], (record, table, receive) => {
        requireProfile(record, profileId);
        const expenses = table(EXPENSES);
        receive(
          expenses.index('profilePayment').get([profileId, scheduleId, month]),
          (existing) => {
            if (existing) return;
            const save = (resolved) => {
              expenses.add(
                buildPaymentRecord({
                  id: 'exp-' + crypto.randomUUID(),
                  profileId,
                  scheduleId,
                  month,
                  schedule: resolved,
                  date,
                }),
              );
            };
            receive(table(MONTHS).get([profileId, month]), (history) => {
              const profile = record.state.profiles.find(
                (p) => p.id === profileId,
              );
              const persistResolved = (schedule) =>
                save(
                  resolvePaymentSchedule({
                    scheduleId,
                    profileId,
                    profile,
                    month,
                    observedMonth: record.observedMonth,
                    date,
                    history,
                    schedule,
                  }),
                );
              if (scheduleId.startsWith('budget:') || history)
                persistResolved();
              else receive(expenses.get(scheduleId), persistResolved);
            });
          },
        );
      });
    },
    undoPayment(profileId, id) {
      return mutate([EXPENSES], (record, table, receive) => {
        requireProfile(record, profileId);
        const expenses = table(EXPENSES);
        receive(expenses.get(id), (item) => {
          if (
            item?.profileId !== profileId ||
            item.type !== 'recurring-payment'
          )
            throw new ConflictError();
          expenses.delete(id);
        });
      });
    },
    saveCategory(item, state) {
      const snapshot = structuredClone(state);
      return mutate([CATEGORIES], (record, table) => {
        requireProfile(record, item.profileId);
        table(CATEGORIES).add(item);
        record.state = snapshot;
      });
    },
    removeExpense(profileId, id) {
      return mutate([EXPENSES], (record, table, receive) => {
        requireProfile(record, profileId);
        const store = table(EXPENSES);
        receive(store.get(id), (item) => {
          if (
            item?.profileId !== profileId ||
            item.type === 'recurring-payment'
          )
            throw new ConflictError();
          store.delete(id);
        });
      });
    },
    removeProfile(profileId, nextState) {
      return mutate(
        [EXPENSES, CATEGORIES, MONTHS],
        (record, table, receive) => {
          requireProfile(record, profileId);
          for (const name of [EXPENSES, CATEGORIES, MONTHS])
            deleteForProfile(table(name), profileId, receive);
          record.state = nextState;
        },
      );
    },
    async backup() {
      const { record, months, ...expenseData } = await read(
        [EXPENSES, CATEGORIES, MONTHS],
        (table) => ({
          record: table(STATE).get(KEY),
          months: table(MONTHS).getAll(),
          expenses: table(EXPENSES).getAll(),
          categories: table(CATEGORIES).getAll(),
        }),
      );
      return {
        version: BACKUP_VERSION,
        state: record.state,
        expenseData,
        months,
        observedMonth: record.observedMonth,
      };
    },
    async readMonth(profileId, month) {
      const { base, rows, app, categories } = await read(
        [MONTHS, EXPENSES, CATEGORIES],
        (table) => ({
          base: table(MONTHS).get([profileId, month]),
          rows: monthRows(table, profileId, month),
          app: table(STATE).get(KEY),
          categories: table(CATEGORIES).index('profileId').getAll(profileId),
        }),
      );
      const history = app.state.history.find(
        (row) => row.profileId === profileId && row.month === month,
      );
      return buildMonthReport({ base, rows, categories, history });
    },
    saveMonth(base) {
      return mutate([MONTHS], (record, table) => {
        requireProfile(record, base.profileId);
        if (base.month >= record.observedMonth)
          throw new Error('Current month');
        table(MONTHS).put(base);
      });
    },
    replace(
      state,
      { expenses, categories },
      months = [],
      month = activeMonth(),
    ) {
      return mutate([EXPENSES, CATEGORIES, MONTHS], (record, table) => {
        table(EXPENSES).clear();
        table(CATEGORIES).clear();
        table(MONTHS).clear();
        for (const row of expenses) table(EXPENSES).add(row);
        for (const row of categories) table(CATEGORIES).add(row);
        for (const month of months) table(MONTHS).add(month);
        record.state = state;
        record.observedMonth = month;
      });
    },
  };
}
