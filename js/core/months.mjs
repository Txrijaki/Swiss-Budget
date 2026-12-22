import {
  budgetRows,
  calculatePayroll,
  cents,
  monthlySerafe,
} from './finance.mjs';
import { RESERVE_ID } from './payroll.mjs';

const zurich = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Zurich',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const zurichDate = (now = new Date()) => zurich.format(now);
export const payrollKeys = [
  'gross',
  'net',
  'tax',
  'ahvIveo',
  'alv',
  'nbu',
  'bvg',
  'other',
];

export function nextMonth(month) {
  const [year, number] = month.split('-').map(Number);
  return number === 12
    ? String(year + 1).padStart(4, '0') + '-01'
    : month.slice(0, 4) + '-' + String(number + 1).padStart(2, '0');
}

const links = new Map(
  Object.entries({
    rent: 'housing',
    health: 'health',
    phone: 'communication',
    serafe: 'taxes',
    liability: 'insurance',
    household: 'insurance',
    subscriptions: 'subscriptions',
    transport: 'transport',
    food: 'food',
    coffee: 'restaurants',
    hygiene: 'personal-care',
    clothes: 'clothing',
    leisure: 'leisure',
    restaurants: 'restaurants',
    medical: 'health',
    unexpected: 'other',
  }),
);

export function budgetCategory(row) {
  if (row.categoryId || row.expenseCategoryId)
    return row.categoryId ?? row.expenseCategoryId;
  if (links.has(row.id)) return 'sys-' + links.get(row.id);
  return row.id.startsWith('custom-exp-')
    ? row.id.slice(11)
    : 'budget-' + row.id;
}

export function snapshot(profile, month, recurring, categories) {
  const salary = calculatePayroll(profile, month);
  const payroll = Object.fromEntries(
    payrollKeys.map((key) => {
      const value = key === 'gross' ? salary.monthlyGross : salary[key];
      return [key, value == null ? null : cents(value)];
    }),
  );
  const budget = budgetRows(
    profile,
    Number(month.slice(0, 4)),
    Number(month.slice(5)),
  ).map((row) => ({
    id: row.id,
    categoryId: budgetCategory(row),
    name: row.name,
    amount: row.amount,
  }));
  const savedNames = new Map(
    categories.map((category) => [category.id, category]),
  );
  for (const [id, name] of Object.entries(profile.retainedCategories ?? {})) {
    if (!savedNames.has(id))
      savedNames.set(id, { id, name, profileId: profile.id });
  }
  for (const row of profile.custom) {
    const id = row.expenseCategoryId ?? 'budget-' + row.id;
    savedNames.set(id, { id, name: row.name, profileId: profile.id });
  }
  return {
    profileId: profile.id,
    month,
    payroll,
    ...(salary.result ? { payrollDetails: salary.result } : {}),
    goal: { ...profile.goal },
    budget,
    recurring,
    categories: [...savedNames.values()],
    carriedFrom: null,
    standardSerafe:
      profile.serafeAnnual === 335 && !Object.hasOwn(profile.amounts, 'serafe'),
  };
}

export function carrySnapshot(prior, month, profile) {
  let budget = prior.standardSerafe
    ? prior.budget.map((row) =>
        row.id === 'serafe'
          ? {
              ...row,
              amount: cents(monthlySerafe(335, Number(month.slice(0, 4)))),
            }
          : row,
      )
    : prior.budget;
  if (profile?.payroll?.enabled) {
    const fresh = snapshot(profile, month, [], []);
    if (budget)
      budget = [
        ...budget.filter((row) => row.id !== RESERVE_ID),
        ...fresh.budget.filter((row) => row.id === RESERVE_ID),
      ];
    return {
      ...prior,
      budget,
      payroll: fresh.payroll,
      payrollDetails: fresh.payrollDetails,
      month,
      carriedFrom: prior.month,
      payrollCarried: false,
    };
  }
  return {
    ...prior,
    budget,
    month,
    carriedFrom: prior.month,
    ...(prior.payrollDetails ? { payrollCarried: true } : {}),
  };
}

export const isIncome = (row) => row.direction === 'income';

// A receipt replaces its planned occurrence. Orphan receipts remain actual.
export function incomeTotals(rows, schedule, known) {
  const actual = rows.filter((row) => isIncome(row) && row.type !== 'recurring');
  const received = actual.reduce((sum, row) => sum + cents(row.amount), 0);
  const confirmed = new Set(actual.filter((row) => row.type === 'recurring-payment').map((row) => row.scheduleId));
  const pending = schedule.filter((row) => isIncome(row) && !confirmed.has(row.id));
  return {
    receivedIncome: known || actual.length ? received : null,
    forecastIncome: known ? received + pending.reduce((sum, row) => sum + cents(row.amount), 0) : null,
  };
}

// Expense totals are in rappen. A persisted operation also establishes known facts.
export function expenseTotals(rows, known = false) {
  let additionalExpenses = 0;
  let confirmedRecurring = 0;
  let count = 0;
  for (const row of rows) {
    if (isIncome(row)) continue;
    if (row.type === 'recurring-payment')
      confirmedRecurring += cents(row.amount);
    else if (row.type === 'regular' || row.type === 'one-time')
      additionalExpenses += cents(row.amount);
    else continue;
    count++;
  }
  if (!known && count === 0) {
    return {
      additionalExpenses: null,
      confirmedRecurring: null,
      actualExpenses: null,
      count: null,
    };
  }
  return {
    additionalExpenses,
    confirmedRecurring,
    actualExpenses: additionalExpenses + confirmedRecurring,
    count,
  };
}

export function monthTotals(base, operations, history) {
  const expenses = operations.filter((row) => !isIncome(row) && row.type !== 'recurring');
  const schedule =
    base?.recurring ?? operations.filter((row) => row.type === 'recurring');
  const expenseSchedule = schedule.filter((row) => !isIncome(row));
  const plannedRecurring =
    base || expenseSchedule.length
      ? expenseSchedule.reduce((sum, row) => sum + cents(row.amount), 0)
      : null;
  const planned =
    base?.budget && base.payrollDetails?.reserve.amount !== null
      ? base.budget.reduce((sum, row) => sum + row.amount, 0) + plannedRecurring
      : null;
  const net = base?.payroll.net ?? null;
  return {
    planned,
    plannedRecurring,
    ...incomeTotals(operations, schedule, Boolean(base)),
    ...expenseTotals(expenses, Boolean(base)),
    plannedSavings:
      planned === null || net === null ? null : Math.max(0, net - planned),
    actualSavings: history ? cents(history.actual) : null,
    operations: expenses,
  };
}
