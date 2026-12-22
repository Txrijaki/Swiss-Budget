import { cents } from './finance.mjs';
import { monthTotals, budgetCategory, isIncome } from './months.mjs';

export function previousMonth(month) {
  const [year, m] = month.split('-').map(Number);
  return (
    String(year - Number(m === 1)).padStart(4, '0') +
    '-' +
    String(m === 1 ? 12 : m - 1).padStart(2, '0')
  );
}

export function difference(value, base) {
  if (value == null || base == null) return { delta: null, percent: null };
  return {
    delta: value - base,
    percent: base === 0 ? null : ((value - base) * 100) / base,
  };
}

const descending = (a, b) => b.amount - a.amount;

// Snapshots store payroll and budget in rappen. Journal amounts arrive in CHF.
export function dashboard(base, rows, mode) {
  const totals = monthTotals(base, rows);
  const { operations, planned, actualExpenses } = totals;
  const net = base?.payroll.net ?? null;
  const schedule = [
    ...(base?.budget ?? []).map((row) => ({
      ...row,
      id: 'budget:' + row.id,
      budgetId: row.id,
      categoryId: budgetCategory(row),
    })),
    ...(base?.recurring ?? rows.filter((row) => row.type === 'recurring'))
      .filter((row) => !isIncome(row))
      .map((row) => ({ ...row, amount: cents(row.amount) })),
  ];
  const payments = new Map();
  const categories = new Map();
  function group(id) {
    if (!categories.has(id))
      categories.set(id, {
        id,
        plan: planned === null ? null : 0,
        actual: actualExpenses === null ? null : 0,
      });
    return categories.get(id);
  }
  for (const row of schedule) {
    const item = group(row.categoryId);
    if (item.plan !== null) item.plan += row.amount;
  }
  const transactions = operations
    .map((row) => ({ ...row, amount: cents(row.amount) }))
    .sort(descending);
  for (const row of transactions) {
    const item = group(row.categoryId);
    item.actual += row.amount;
    if (row.type === 'recurring-payment') payments.set(row.scheduleId, row);
  }
  const lines = schedule
    .filter((row) => row.amount > 0)
    .map((row) => {
      const paid = payments.get(row.id);
      payments.delete(row.id);
      return { ...row, paid };
    });
  const remaining =
    planned === null
      ? null
      : lines.reduce((sum, row) => sum + (row.paid ? 0 : row.amount), 0);
  for (const paid of payments.values())
    lines.push({ paid, categoryId: paid.categoryId });
  // Forecast: recorded facts plus still unpaid obligations. A paid obligation
  // therefore keeps its paid amount after its plan is changed or removed.
  const spending =
    mode === 'actual'
      ? actualExpenses
      : planned === null
        ? null
        : mode === 'total'
          ? actualExpenses + remaining
          : planned;
  const income = mode === 'actual' ? totals.receivedIncome : totals.forecastIncome;
  const balance = net === null || spending === null || income === null
    ? null
    : net + income - spending;
  const unpaid = (id) =>
    lines.reduce((sum, row) => sum + (!row.paid && row.categoryId === id ? row.amount : 0), 0);
  for (const item of categories.values()) {
    item.amount =
      spending === null
        ? null
        : mode === 'actual'
          ? item.actual
          : mode === 'total'
            ? item.actual + unpaid(item.id)
            : item.plan;
    Object.assign(item, difference(item.actual, item.plan));
    item.remaining = item.delta === null ? null : item.plan - item.actual;
    item.used =
      item.plan > 0 && item.actual !== null
        ? (100 * item.actual) / item.plan
        : null;
  }
  const ranked = [...categories.values()]
    .filter((item) => item.amount > 0)
    .sort(descending);
  const deductions = ['ahvIveo', 'alv', 'tax', 'nbu', 'bvg', 'other'].map(
    (key) => base?.payroll[key],
  );
  const deductionTotal = deductions.every((value) => value != null)
    ? deductions.reduce((sum, value) => sum + value, 0)
    : null;
  const saved = base?.goal ? cents(base.goal.saved) : null;
  const target = base?.goal ? cents(base.goal.target) : null;
  const goalPercent = target > 0 ? Math.min(100, (saved * 100) / target) : null;
  const rate = net > 0 && balance !== null ? (balance * 100) / net : null;
  return {
    ...totals,
    base,
    net,
    spending,
    balance,
    rate,
    deductionTotal,
    saved,
    target,
    goalPercent,
    lines,
    remaining,
    categories,
    ranked,
    transactions,
  };
}

export function comparison(current, prior) {
  const total = difference(current.spending, prior.spending);
  const ids = new Set([
    ...current.categories.keys(),
    ...prior.categories.keys(),
  ]);
  const amount = (report, id) =>
    report.spending === null ? null : (report.categories.get(id)?.amount ?? 0);
  return {
    total,
    items: [...ids].map((id) => ({
      id,
      ...difference(amount(current, id), amount(prior, id)),
    })),
  };
}
