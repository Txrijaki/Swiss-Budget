import { calculatePayroll, cents, profileNumber } from '../../js/core/index.mjs';

export function convertSalary(form, mode) {
  if (mode === form.salaryMode) return form;
  const numeric = Object.fromEntries(
    ['gross','netInput','age','socialRate','taxRate','nbuRate','workHours','bvg','otherDeduct']
      .map(key => [key,profileNumber(key,String(form[key]).replace(',','.'))]),
  );
  const result = calculatePayroll({ ...form, ...numeric });
  const key = mode === 'net' ? 'netInput' : 'gross';
  const amount = mode === 'net' ? result.net : result.monthlyGross * 12 / form.payments;
  return { ...form, salaryMode:mode, [key]:String(cents(amount)/100) };
}

export function resolveTheme(state, scheme) {
  if (state?.nativeUi?.appearance === 'system') return scheme === 'dark' ? 'dark' : 'light';
  return state?.theme === 'dark' ? 'dark' : 'light';
}
