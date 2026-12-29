import { comparison, dashboard, previousMonth, snapshot } from '../../js/core/index.mjs';

export const homePrimary = ['overview', 'metrics', 'structure', 'payments'];
export const homeExtra = ['top', 'transactions', 'compare', 'variance', 'deductions', 'distribution', 'recommendation', 'models', 'cashflow'];

export function homeLayout(settings = {}) {
  const groups = [homePrimary, homeExtra, ['goal']];
  const order = groups.flatMap(group => [...new Set([...(settings.order ?? []), ...group])]
    .filter(id => group.includes(id)));
  return { order, hidden: settings.hidden ?? ['overview'] };
}

export function homeGroup(id) {
  return homePrimary.includes(id) ? 'primary' : homeExtra.includes(id) ? 'extra' : 'goal';
}

export async function homePeriod(store, profile, month, current, period) {
  const prior = store.readMonth(profile.id, previousMonth(month));
  const selected = month === current ? Promise.resolve(period) : store.readMonth(profile.id, month);
  const [data, previous] = await Promise.all([selected, prior]);
  if (!data) throw new Error('Current period unavailable');
  const active = month === current
    ? { base: snapshot(profile, month, data.schedule, data.categories), rows: data.rows }
    : historical(data);
  return { active, previous: historical(previous) };
}

function historical(data) {
  return { base: data.base, rows: [...data.operations, ...data.knownRecurring] };
}

export function homeReports({ active, previous }, mode) {
  const report = dashboard(active.base, active.rows, mode);
  const prior = dashboard(previous.base, previous.rows, mode);
  return {
    report, prior, differences: comparison(report, prior),
    forecast: mode === 'total' ? report : dashboard(active.base, active.rows, 'total'),
  };
}
