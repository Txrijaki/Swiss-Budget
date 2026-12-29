import { cents, expenseTotals, incomeTotals, isIncome, validDate } from '../../js/core/index.mjs';
import { categoryList, incomeCategory } from '../../js/modules/expense-labels.mjs';
import { parseAmount } from './budget.mjs';

export function expenseOverview(period) {
  const source = period.rows;
  const known = period.known;
  const expense = expenseTotals(source, known);
  const income = incomeTotals(source, [], known);
  const paid = new Map(period.rows.filter(row => row.type === 'recurring-payment')
    .map(row => [row.scheduleId, row]));
  const schedule = period.schedule;
  const scheduleIds = new Set(schedule.map(row => row.id));
  const paymentRows = [...schedule, ...[...paid.values()].filter(row => !scheduleIds.has(row.scheduleId))];
  const plans = schedule.filter(row => !isIncome(row));
  const sum = rows => period.known || schedule.length
    ? rows.reduce((total, row) => total + cents(row.amount), 0) : null;
  return {
    ...expense,
    receivedIncome: income.receivedIncome,
    paymentRows,
    paid,
    planned: sum(plans),
    open: sum(plans.filter(row => !paid.has(row.id))),
    confirmed: expenseTotals(period.rows, period.known).confirmedRecurring,
  };
}

export function makeExpense(draft, profileId, id, now) {
  const amount = parseAmount(draft.amount);
  if (!(amount > 0) || !validDate(draft.date) || !draft.categoryId ||
      !['regular', 'recurring', 'one-time'].includes(draft.type)) {
    throw new Error('Invalid operation');
  }
  return {
    id, profileId, amount, date: draft.date, categoryId: draft.categoryId,
    ...(draft.direction === 'income' ? { direction: 'income' } : {}),
    name: draft.name.trim(), note: draft.note.trim(), type: draft.type,
    createdAt: now, updatedAt: now,
  };
}

export function prepareCategory(profile, categories, lang, item) {
  const names = categoryList(profile, categories, lang);
  if ([...names].some(([id, name]) => incomeCategory(id) === incomeCategory(item.id) &&
      name.toLocaleLowerCase(lang) === item.name.toLocaleLowerCase(lang))) return false;
  if (!incomeCategory(item.id)) {
    profile.custom.push({
      id: 'custom-exp-' + item.id, name: item.name, base: 0,
      type: 'custom', expenseCategoryId: item.id,
    });
  }
  return true;
}

const dateFmtCache = new Map();

export function formatDate(date, lang) {
  const locale = lang === 'ru' ? 'ru-CH' : 'de-CH';
  let fmt = dateFmtCache.get(locale);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
    dateFmtCache.set(locale, fmt);
  }
  return fmt.format(new Date(date + 'T00:00:00Z'));
}

export function newId(prefix) {
  return prefix + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}
