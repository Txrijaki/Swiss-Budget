import { zurichDate } from './months.mjs';
import {
  BACKUP_VERSION,
  decodeBackup,
  migrateLegacy,
} from './state.mjs';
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
} from './operations.mjs';

const clone = (value) => structuredClone(value);

// Platform-independent reference Store Adapter implementing the same contract
// as the browser IndexedDB adapter (js/modules/storage.mjs). Suitable for Node
// tests and as a contract template for React Native / Expo storage adapters.
export function createMemoryStore({
  now = () => new Date(),
  nextId,
  initialBackup = null,
  legacyState = null,
} = {}) {
  let seq = 0;
  const generateId =
    nextId ?? (() => `exp-mem-${++seq}`);
  const today = () => zurichDate(now());
  const activeMonth = () => today().slice(0, 7);

  let state;
  let observedMonth;
  let expenses = new Map();
  let categories = new Map();
  let months = new Map();

  const monthKey = (profileId, month) => `${profileId}\0${month}`;

  if (initialBackup) {
    const decoded = decodeBackup(initialBackup, now());
    state = clone(decoded.state);
    observedMonth = decoded.observedMonth;
    for (const row of decoded.expenseData.expenses)
      expenses.set(row.id, clone(row));
    for (const row of decoded.expenseData.categories)
      categories.set(row.id, clone(row));
    for (const row of decoded.months)
      months.set(monthKey(row.profileId, row.month), clone(row));
  } else {
    state = migrateLegacy(legacyState, { expenses: [], categories: [] });
    observedMonth = activeMonth();
  }

  function requireProfile(profileId) {
    const profile = state.profiles.find((p) => p.id === profileId);
    if (!profile) throw new ConflictError();
    return profile;
  }

  function recurringThrough(profileId, month) {
    const end = month + '-31';
    return [...expenses.values()].filter(
      (row) =>
        row.profileId === profileId &&
        row.type === 'recurring' &&
        row.date <= end,
    );
  }

  function monthRows(profileId, start, end = start) {
    const from = start + '-01';
    const to = end + '-31';
    return [...expenses.values()].filter(
      (row) =>
        row.profileId === profileId && row.date >= from && row.date <= to,
    );
  }

  function profileCategories(profileId) {
    return [...categories.values()].filter(
      (row) => row.profileId === profileId,
    );
  }

  function advanceIfNeeded(target = activeMonth()) {
    const previous = observedMonth;
    const rolloverMonths = planRolloverMonths(previous, target);
    if (!rolloverMonths.length) {
      if (!previous) observedMonth = target;
      return;
    }
    observedMonth = target;
    if (!state.onboarded) return;
    for (const profile of state.profiles) {
      const existing = rolloverMonths
        .map((m) => months.get(monthKey(profile.id, m)))
        .filter(Boolean);
      const created = missingSnapshotsForProfile(
        profile,
        rolloverMonths,
        existing,
        recurringThrough(profile.id, previous),
        profileCategories(profile.id),
      );
      for (const entry of created)
        months.set(monthKey(entry.profileId, entry.month), clone(entry));
    }
  }

  advanceIfNeeded();

  return {
    get state() {
      return clone(state);
    },
    get observedMonth() {
      return observedMonth;
    },
    async rollover() {
      advanceIfNeeded();
    },
    async save(nextState) {
      advanceIfNeeded();
      state = clone(nextState);
    },
    async readPeriod(profileId, month, end = month) {
      const rows = monthRows(profileId, month).map(clone);
      const journal =
        end !== month ? monthRows(profileId, month, end).map(clone) : undefined;
      const recurring = recurringThrough(profileId, month).map(clone);
      const cats = profileCategories(profileId).map(clone);
      const historical = months.get(monthKey(profileId, month));
      const journalSnapshot =
        end !== month
          ? [...months.values()].some(
              (entry) =>
                entry.profileId === profileId &&
                entry.month >= month &&
                entry.month <= end,
            )
          : false;
      return buildPeriodView({
        rows,
        journal,
        recurring,
        categories: cats,
        historical: historical ? clone(historical) : undefined,
        journalSnapshot,
        month,
        end,
        observedMonth,
      });
    },
    async saveExpense(item, editing = false) {
      advanceIfNeeded();
      const profile = requireProfile(item.profileId);
      const previous = editing ? expenses.get(item.id) : null;
      const next = validateExpenseWrite(item, {
        editing,
        previous,
        archivedCategories: profile.archivedCategories ?? {},
      });
      if (!editing && expenses.has(next.id)) throw new ConflictError();
      expenses.set(next.id, clone(next));
    },
    async confirmPayment(profileId, month, scheduleId, date) {
      if (!validatePaymentDate(date, month, today()))
        throw new Error('Invalid payment date');
      advanceIfNeeded();
      const profile = requireProfile(profileId);
      const duplicate = [...expenses.values()].find(
        (row) =>
          row.profileId === profileId &&
          row.scheduleId === scheduleId &&
          row.paymentMonth === month,
      );
      if (duplicate) return;
      const history = months.get(monthKey(profileId, month));
      const schedule = resolvePaymentSchedule({
        scheduleId,
        profileId,
        profile,
        month,
        observedMonth,
        date,
        history,
        schedule: expenses.get(scheduleId),
      });
      const record = buildPaymentRecord({
        id: generateId(),
        profileId,
        scheduleId,
        month,
        schedule,
        date,
        now: now().toISOString(),
      });
      expenses.set(record.id, clone(record));
    },
    async undoPayment(profileId, id) {
      advanceIfNeeded();
      requireProfile(profileId);
      const item = expenses.get(id);
      if (item?.profileId !== profileId || item.type !== 'recurring-payment')
        throw new ConflictError();
      expenses.delete(id);
    },
    async saveCategory(item, nextState) {
      advanceIfNeeded();
      requireProfile(item.profileId);
      if (categories.has(item.id)) throw new ConflictError();
      categories.set(item.id, clone(item));
      state = clone(nextState);
    },
    async removeExpense(profileId, id) {
      advanceIfNeeded();
      requireProfile(profileId);
      const item = expenses.get(id);
      if (item?.profileId !== profileId || item.type === 'recurring-payment')
        throw new ConflictError();
      expenses.delete(id);
    },
    async removeProfile(profileId, nextState) {
      advanceIfNeeded();
      requireProfile(profileId);
      for (const [key, row] of expenses)
        if (row.profileId === profileId) expenses.delete(key);
      for (const [key, row] of categories)
        if (row.profileId === profileId) categories.delete(key);
      for (const [key, row] of months)
        if (row.profileId === profileId) months.delete(key);
      state = clone(nextState);
    },
    async backup() {
      return {
        version: BACKUP_VERSION,
        state: clone(state),
        expenseData: {
          expenses: [...expenses.values()].map(clone),
          categories: [...categories.values()].map(clone),
        },
        months: [...months.values()].map(clone),
        observedMonth,
      };
    },
    async readMonth(profileId, month) {
      const base = months.get(monthKey(profileId, month));
      const rows = monthRows(profileId, month).map(clone);
      const cats = profileCategories(profileId).map(clone);
      const history = state.history.find(
        (row) => row.profileId === profileId && row.month === month,
      );
      return buildMonthReport({
        base: base ? clone(base) : undefined,
        rows,
        categories: cats,
        history,
      });
    },
    async saveMonth(base) {
      advanceIfNeeded();
      requireProfile(base.profileId);
      if (base.month >= observedMonth) throw new Error('Current month');
      months.set(monthKey(base.profileId, base.month), clone(base));
    },
    async replace(
      nextState,
      { expenses: nextExpenses, categories: nextCategories },
      nextMonths = [],
      month = activeMonth(),
    ) {
      expenses = new Map();
      categories = new Map();
      months = new Map();
      for (const row of nextExpenses) expenses.set(row.id, clone(row));
      for (const row of nextCategories) categories.set(row.id, clone(row));
      for (const row of nextMonths)
        months.set(monthKey(row.profileId, row.month), clone(row));
      state = clone(nextState);
      observedMonth = month;
    },
  };
}
