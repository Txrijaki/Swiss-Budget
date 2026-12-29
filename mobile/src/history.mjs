import { cents, isIncome, payrollKeys, previousMonth, summarizeMonth, validMonth } from '../../js/core/index.mjs';
import { parseAmount } from './budget.mjs';

export function historySeries(history, profileId) {
  return history.filter(row => row.profileId === profileId).sort((a,b) => a.month.localeCompare(b.month));
}

export function setHistory(state, profileId, month, entry) {
  if (state.activeProfileId !== profileId || !validMonth(month)) throw new Error('Invalid history target');
  state.history = state.history.filter(row => row.profileId !== profileId || row.month !== month);
  if (entry) state.history.push({ ...entry, month, profileId });
}

export function goalProgress(profile, month, period) {
  const { target, saved } = profile.goal;
  const remaining = Math.max(0, cents(target) - cents(saved));
  const summary = period ? summarizeMonth(profile, month, period) : null;
  return {
    remaining, percent: target > 0 ? Math.min(100, 100 * saved / target) : 0,
    incomplete: summary?.plannedBalance == null,
    months: remaining > 0 && summary?.plannedBalance > 0 ? Math.ceil(remaining / summary.plannedBalance) : null,
  };
}

export function historicalPayroll(fields, details) {
  return Object.fromEntries(payrollKeys.map(key => {
    const input = fields[key].trim();
    if (!input) return [key, null];
    const negativeNet = key === 'net' && details && input.startsWith('-');
    const amount = parseAmount(negativeNet ? input.slice(1) : input);
    if (amount == null) throw new Error('Invalid payroll amount');
    return [key, cents(amount) * (negativeNet ? -1 : 1)];
  }));
}

export function editedSnapshot(data, profileId, month, payroll, budget, recurring) {
  const base = data.base;
  const details = base?.payrollDetails;
  const previous = base?.recurring ?? data.knownRecurring;
  return {
    ...base, profileId, month, payroll,
    carriedFrom: base?.carriedFrom ?? null,
    ...(details ? { payrollDetails: { ...details, gross: payroll.gross, net: payroll.net,
      amounts: Object.fromEntries(Object.entries(details.amounts).map(([key,value]) => [
        key, value.amount === payroll[key] ? value : {
          amount: payroll[key], status: payroll[key] == null ? 'unavailable' : 'manual',
        },
      ])),
    } } : {}),
    standardSerafe: Boolean(base?.standardSerafe &&
      budget.find(row => row.id === 'serafe')?.amount === base.budget?.find(row => row.id === 'serafe')?.amount),
    budget: budget.length || base?.budget ? budget : null,
    recurring: [...previous.filter(isIncome), ...recurring],
    categories: base?.categories ?? data.categories,
  };
}

export function savingsWindow(rows, month, length) {
  const values = new Map(rows.map(row => [row.month, row]));
  const cells = [];
  for (let index = 0; index < length; index += 1) {
    cells.unshift({ month, actual: values.get(month)?.actual ?? null });
    month = previousMonth(month);
  }
  return cells;
}
