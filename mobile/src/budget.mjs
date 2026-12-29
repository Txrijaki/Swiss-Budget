import { BASE, RESERVE_ID, cents, dashboard, difference } from '../../js/core/index.mjs';
import { reserveLabel } from '../../js/modules/expense-labels.mjs';
import { budgetName } from '../../js/modules/i18n.mjs';

const standard = new Map(BASE.map(row => [row.id, row]));

export function budgetGroups(rows, payments = false) {
  const groups = new Map(['fixed', 'variable', 'reserve', 'custom'].map(key => [key, []]));
  for (const row of rows) {
    const id = payments ? row.budgetId : row.id;
    const group = id === RESERVE_ID ? 'reserve' : standard.get(id)?.type ??
      (payments && !id && row.id ? 'fixed' : 'custom');
    groups.get(group).push(row);
  }
  return [...groups].filter(([, items]) => items.length);
}

export function label(row, profile, lang, historical = false) {
  const id = row.budgetId ?? row.id;
  if (id === RESERVE_ID) return reserveLabel(lang);
  if (historical && standard.has(id) && standard.get(id).name !== row.name) return row.name;
  return budgetName({...row, id}, historical ? {categoryNames: {}} : profile, lang);
}

export async function pastBudget(store, profileId, month) {
  const data = await store.readMonth(profileId, month);
  return dashboard(data.base, [...data.operations, ...data.knownRecurring], 'actual');
}

export function overview({planned, actualExpenses}) {
  const left = difference(planned, actualExpenses).delta;
  const percent = planned > 0 && actualExpenses != null ? Math.round(100 * actualExpenses / planned) : null;
  return {left, percent};
}

export function parseAmount(input) {
  const value = input.trim().replace(',', '.');
  const amount = cents(value);
  return /^\d+(\.\d{1,2})?$/.test(value) && Number.isSafeInteger(amount) ? amount / 100 : null;
}

// Only mutate the SQLite store's detached state copy.
export function changeBudget(state, profileId, month, today, edit) {
  const profile = state.profiles.find(p => p.id === profileId);
  const { id, action } = edit;
  if (!profile || state.activeProfileId !== profileId || month !== today.slice(0,7) ||
      !id || id === RESERVE_ID) throw new Error('Invalid budget target');
  const custom = profile.custom.find(row => row.id === id);
  const name = edit.name?.trim();
  if (action === 'add') {
    if (!name || custom || !id.startsWith('custom-') || profile.retainedCategories?.['budget-' + id])
      throw new Error('Invalid category');
    profile.custom.push({id, name, base: 0, type: 'custom', expenseCategoryId: 'budget-' + id});
    return;
  }
  if (!custom && !standard.has(id)) throw new Error('Unknown category');
  if (action === 'delete') {
    if (!custom) {
      profile.amounts[id] = 0;
      return;
    }
    const key = custom.expenseCategoryId ?? 'budget-' + id;
    for (const field of ['retainedCategories', 'archivedCategories'])
      profile[field] = {...profile[field], [key]: custom.name};
    profile.custom = profile.custom.filter(row => row.id !== id);
    delete profile.amounts[id];
    delete profile.categoryNames[id];
    return;
  }
  const amount = parseAmount(edit.amount);
  if (action !== 'save' || amount === null) throw new Error('Invalid amount');
  if (name !== edit.original) {
    if (custom && name) custom.name = name;
    else if (!custom && name) profile.categoryNames[id] = name;
    else if (!custom) delete profile.categoryNames[id];
  }
  profile.amounts[id] = amount;
}
