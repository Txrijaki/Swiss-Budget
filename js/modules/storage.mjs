import { cents } from './finance.mjs';
import { BACKUP_VERSION, LEGACY_KEY, migrateLegacy } from './state.mjs';

const DB = 'swiss-budget-expenses';
const STATE = 'state';
const EXPENSES = 'expenses';
const CATEGORIES = 'categories';
const ALL_STORES = [STATE, EXPENSES, CATEGORIES];
const KEY = 'app';
const REVISION = 'revision';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      const expenses = db.objectStoreNames.contains(EXPENSES)
        ? request.transaction.objectStore(EXPENSES)
        : db.createObjectStore(EXPENSES, { keyPath: 'id' });
      if (!expenses.indexNames.contains('profileId')) {
        expenses.createIndex('profileId', 'profileId');
        expenses.createIndex('profileDate', ['profileId', 'date']);
      }
      expenses.createIndex('profileTypeDate', ['profileId', 'type', 'date']);
      if (!db.objectStoreNames.contains(CATEGORIES)) {
        db.createObjectStore(CATEGORIES, { keyPath: 'id' }).createIndex(
          'profileId',
          'profileId',
        );
      }
      db.createObjectStore(STATE);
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

export class ConflictError extends Error {}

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
          done(record);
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
  let queue = Promise.resolve();

  function mutate(stores, change) {
    const committed = queue
      .then(() =>
        transaction(
          db,
          [STATE, ...stores],
          'readwrite',
          (table, receive, done) => {
            receive(table(STATE).get(KEY), (record) => {
              if (record.revision !== revision) throw new ConflictError();
              change(record, table, receive);
              record.revision++;
              table(STATE).put(record, KEY);
              table(STATE).put(record.revision, REVISION);
              done(record.revision);
            });
          },
        ),
      )
      .then((committedRevision) => {
        revision = committedRevision;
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
    async readPeriod(profileId, month) {
      const { rows, recurring, categories } = await read(
        [EXPENSES, CATEGORIES],
        (table) => ({
          rows: table(EXPENSES)
            .index('profileDate')
            .getAll(
              IDBKeyRange.bound(
                [profileId, month + '-01'],
                [profileId, month + '-31'],
              ),
            ),
          recurring: table(EXPENSES)
            .index('profileTypeDate')
            .getAll(
              IDBKeyRange.bound(
                [profileId, 'recurring', ''],
                [profileId, 'recurring', month + '-31'],
              ),
            ),
          categories: table(CATEGORIES).index('profileId').getAll(profileId),
        }),
      );
      const groups = new Map();
      for (const row of recurring) {
        groups.set(
          row.categoryId,
          (groups.get(row.categoryId) ?? 0) + cents(row.amount),
        );
      }
      return {
        rows,
        categories,
        recurring: [...groups].map(([categoryId, amount]) => ({
          categoryId,
          amount,
        })),
        extra: rows.reduce(
          (sum, row) =>
            row.type === 'recurring' ? sum : sum + cents(row.amount),
          0,
        ),
      };
    },
    saveExpense(item, editing) {
      return mutate([EXPENSES], (record, table, receive) => {
        requireProfile(record, item.profileId);
        const store = table(EXPENSES);
        if (!editing) {
          store.add(item);
          return;
        }
        receive(store.get(item.id), (previous) => {
          if (previous?.profileId !== item.profileId) throw new ConflictError();
          store.put({ ...item, createdAt: previous.createdAt });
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
          if (item?.profileId !== profileId) throw new ConflictError();
          store.delete(id);
        });
      });
    },
    removeProfile(profileId, nextState) {
      return mutate([EXPENSES, CATEGORIES], (record, table, receive) => {
        requireProfile(record, profileId);
        for (const name of [EXPENSES, CATEGORIES])
          deleteForProfile(table(name), profileId, receive);
        record.state = nextState;
      });
    },
    async backup() {
      const { record, ...expenseData } = await read(
        [EXPENSES, CATEGORIES],
        (table) => ({
          record: table(STATE).get(KEY),
          expenses: table(EXPENSES).getAll(),
          categories: table(CATEGORIES).getAll(),
        }),
      );
      return { version: BACKUP_VERSION, state: record.state, expenseData };
    },
    replace(state, { expenses, categories }) {
      return mutate([EXPENSES, CATEGORIES], (record, table) => {
        table(EXPENSES).clear();
        table(CATEGORIES).clear();
        for (const row of expenses) table(EXPENSES).add(row);
        for (const row of categories) table(CATEGORIES).add(row);
        record.state = state;
      });
    },
  };
}
