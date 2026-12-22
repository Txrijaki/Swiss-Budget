import { cents, validDate } from './finance.mjs';
import {
  budgetCategory,
  carrySnapshot,
  expenseTotals,
  incomeTotals,
  isIncome,
  monthTotals,
  nextMonth,
  snapshot,
  zurichDate,
} from './months.mjs';

export class ConflictError extends Error {}

export function matchesJournalType(row, filter, paid) {
  if (filter === 'actual') return row.type !== 'recurring';
  if (filter === 'total') return row.type !== 'recurring' || !paid?.has(row.id);
  return !filter || row.type === filter;
}

export function filterJournal(
  source,
  {
    operation = '',
    category = 'all',
    direction = 'all',
    type = '',
    min = '',
    max = '',
    search = '',
    sort = 'newest',
  } = {},
  { locale = 'de', displayName = (row) => row.name, known = false } = {},
) {
  const query = search.trim().toLocaleLowerCase(locale);
  const paid = new Set(
    source
      .filter((row) => row.type === 'recurring-payment')
      .map((row) => row.scheduleId),
  );
  const visible = source
    .filter(
      (row) =>
        (!operation || operation === row.id) &&
        (category === 'all' || row.categoryId === category) &&
        (direction === 'all' || isIncome(row) === (direction === 'income')) &&
        matchesJournalType(row, type, paid) &&
        (min === '' || cents(row.amount) >= cents(min)) &&
        (max === '' || cents(row.amount) <= cents(max)) &&
        (!query ||
          [row.name, row.note, displayName(row)].some((text) =>
            text?.toLocaleLowerCase(locale).includes(query),
          )),
    )
    .sort((a, b) => {
      const date = b.date.localeCompare(a.date);
      const amount = cents(b.amount) - cents(a.amount);
      const order = {
        newest: date,
        oldest: -date,
        high: amount,
        low: -amount,
      };
      return order[sort] || date || a.id.localeCompare(b.id);
    });
  const knownExpense = known || expenseTotals(source).count !== null;
  const actualExpenses = expenseTotals(visible, knownExpense).actualExpenses;
  const plans = visible.filter(
    (row) => !isIncome(row) && row.type === 'recurring',
  );
  const plannedRecurring = plans.reduce(
    (sum, row) => sum + cents(row.amount),
    0,
  );
  const knownIncome =
    known || incomeTotals(source, [], false).receivedIncome !== null;
  const receivedIncome = incomeTotals(visible, [], knownIncome).receivedIncome;
  return {
    visible,
    actualExpenses,
    plans,
    plannedRecurring,
    receivedIncome,
  };
}

export function groupRecurringByCategory(recurring) {
  const groups = new Map();
  for (const row of recurring) {
    if (isIncome(row)) continue;
    groups.set(
      row.categoryId,
      (groups.get(row.categoryId) ?? 0) + cents(row.amount),
    );
  }
  return [...groups].map(([categoryId, amount]) => ({ categoryId, amount }));
}

export function buildPeriodView({
  rows,
  journal,
  recurring,
  categories,
  historical,
  journalSnapshot,
  month,
  end = month,
  observedMonth,
}) {
  return {
    rows,
    journal,
    schedule:
      historical?.recurring ??
      (month < observedMonth
        ? recurring.filter((row) => row.date.slice(0, 7) === month)
        : recurring),
    categories,
    recurring: groupRecurringByCategory(recurring),
    known: Boolean(historical) || month === observedMonth,
    journalKnown:
      Boolean(historical || journalSnapshot) ||
      (month <= observedMonth && observedMonth <= end),
    extra: expenseTotals(rows, true).additionalExpenses,
  };
}

export function buildMonthReport({ base, rows, categories, history }) {
  return {
    base,
    categories,
    knownRecurring: rows.filter((row) => row.type === 'recurring'),
    ...monthTotals(base, rows, history),
    operations: rows.filter((row) => row.type !== 'recurring'),
  };
}

export function validateExpenseWrite(
  item,
  { editing = false, previous = null, archivedCategories = {} } = {},
) {
  if (!editing) {
    if (Object.hasOwn(archivedCategories, item.categoryId))
      throw new ConflictError();
    return item;
  }
  if (
    previous?.profileId !== item.profileId ||
    previous.type === 'recurring-payment' ||
    isIncome(previous) !== isIncome(item) ||
    (previous.categoryId !== item.categoryId &&
      Object.hasOwn(archivedCategories, item.categoryId))
  )
    throw new ConflictError();
  return { ...item, createdAt: previous.createdAt };
}

export function validatePaymentDate(date, month, today = zurichDate()) {
  return (
    validDate(date) &&
    date.startsWith(month + '-') &&
    month <= today.slice(0, 7) &&
    date <= today
  );
}

export function resolvePaymentSchedule({
  scheduleId,
  profileId,
  profile,
  month,
  observedMonth,
  date,
  history,
  schedule,
}) {
  if (scheduleId.startsWith('budget:')) {
    const base =
      history ??
      (month === observedMonth ? snapshot(profile, month, [], []) : null);
    const row = base?.budget?.find(
      (item) => 'budget:' + item.id === scheduleId,
    );
    if (!row || row.amount <= 0) throw new ConflictError();
    return {
      profileId,
      type: 'recurring',
      date,
      name: row.name,
      amount: row.amount / 100,
      categoryId: budgetCategory(row),
    };
  }
  const resolved = history
    ? history.recurring.find((row) => row.id === scheduleId)
    : schedule;
  if (
    !history &&
    month < observedMonth &&
    resolved?.date.slice(0, 7) !== month
  )
    throw new ConflictError();
  if (
    !resolved ||
    resolved.profileId !== profileId ||
    resolved.type !== 'recurring' ||
    resolved.date.slice(0, 7) > month
  )
    throw new ConflictError();
  return resolved;
}

export function buildPaymentRecord({
  id,
  profileId,
  scheduleId,
  month,
  schedule,
  date,
  now = new Date().toISOString(),
}) {
  return {
    id,
    profileId,
    scheduleId,
    paymentMonth: month,
    ...(isIncome(schedule) ? { direction: 'income' } : {}),
    name: schedule.name ?? '',
    categoryId: schedule.categoryId,
    amount: schedule.amount,
    note: schedule.note ?? '',
    type: 'recurring-payment',
    date,
    createdAt: now,
    updatedAt: now,
  };
}

export function planRolloverMonths(previous, target) {
  if (!previous || previous >= target) return [];
  const months = [];
  for (let month = previous; month < target; month = nextMonth(month))
    months.push(month);
  return months;
}

export function missingSnapshotsForProfile(
  profile,
  months,
  existing,
  recurring,
  categories,
) {
  const saved = new Map(existing.map((entry) => [entry.month, entry]));
  const created = [];
  let prior = null;
  for (const month of months) {
    const existingMonth = saved.get(month);
    if (existingMonth) {
      prior = existingMonth;
      continue;
    }
    prior = prior
      ? carrySnapshot(prior, month, profile)
      : snapshot(profile, month, recurring, categories);
    created.push(prior);
  }
  return created;
}
