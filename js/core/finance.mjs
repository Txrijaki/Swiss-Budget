import { RESERVE_ID, payrollForMonth } from './payroll.mjs';
import { taxReserve } from './payroll-tax.mjs';

export const BASE = [
  { id: 'rent', name: 'Miete / Beitrag Haushalt', base: 420, type: 'fixed' },
  {
    id: 'health',
    name: 'Krankenkasse netto nach Prämienverbilligung',
    base: 130,
    type: 'fixed',
  },
  { id: 'phone', name: 'Telefon & Internet', base: 15, type: 'fixed' },
  {
    id: 'serafe',
    name: 'Serafe-Haushaltsabgabe (jährlich ÷ 12)',
    base: 335 / 12,
    type: 'fixed',
  },
  { id: 'liability', name: 'Haftpflicht', base: 8, type: 'fixed' },
  { id: 'household', name: 'Hausrat', base: 0, type: 'fixed' },
  { id: 'subscriptions', name: 'Abonnemente', base: 50, type: 'fixed' },
  { id: 'transport', name: 'ÖV', base: 80, type: 'fixed' },
  { id: 'food', name: 'Lebensmittel', base: 250, type: 'variable' },
  { id: 'coffee', name: 'Kaffee / Snacks', base: 40, type: 'variable' },
  { id: 'hygiene', name: 'Hygiene', base: 30, type: 'variable' },
  { id: 'clothes', name: 'Kleidung', base: 40, type: 'variable' },
  { id: 'leisure', name: 'Freizeit', base: 70, type: 'variable' },
  { id: 'restaurants', name: 'Restaurants', base: 40, type: 'variable' },
  { id: 'medical', name: 'Gesundheitsreserve', base: 30, type: 'reserve' },
  { id: 'unexpected', name: 'Unvorhergesehenes', base: 40, type: 'reserve' },
];

export const MODELS = { comfort: 1.18, balanced: 1, saver: 0.78 };

// Payroll planning parameters for 2026. All ceilings apply to the average monthly salary.
export const ALV_RATE = 1.1;
const INSURED_SALARY = 148200 / 12;
const BVG_ENTRY = 22680 / 12;
export const MAX_CHF = 1_000_000_000_000;

export function safeNum(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(MAX_CHF, Math.max(0, number)) : 0;
}

export function cents(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return NaN;
  const sign = number < 0 ? -1 : 1;
  const abs = Math.abs(number);
  return sign * Math.round((abs + Number.EPSILON * abs) * 100) || 0;
}

export function localDate(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

export function validMonth(month) {
  return typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

export function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return false;
  const day = new Date(date + 'T00:00:00Z');
  return (
    Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === date
  );
}

export function estimateBvg(gross, age) {
  if (age < 25 || gross <= BVG_ENTRY) return 0;
  const coordinated = Math.min(64260, Math.max(3780, gross * 12 - 26460));
  const credit = age <= 34 ? 7 : age <= 44 ? 10 : age <= 54 ? 15 : 18;
  return (coordinated * credit) / 100 / 2 / 12;
}

export function deductionsFor(gross, profile) {
  const alvRate = Math.min(ALV_RATE, profile.socialRate);
  const ahvRate = profile.socialRate - alvRate;
  const ahvIveo = (gross * ahvRate) / 100;
  const alv = (Math.min(gross, INSURED_SALARY) * alvRate) / 100;
  const social = ahvIveo + alv;
  const tax = (gross * profile.taxRate) / 100;
  const nbu =
    profile.workHours >= 8
      ? (Math.min(gross, INSURED_SALARY) * profile.nbuRate) / 100
      : 0;
  const bvgEstimated = profile.bvg === 0;
  const bvg = bvgEstimated ? estimateBvg(gross, profile.age) : profile.bvg;
  const other = profile.otherDeduct;
  return {
    ahvRate,
    alvRate,
    ahvIveo,
    alv,
    social,
    tax,
    nbu,
    bvg,
    bvgEstimated,
    other,
    deductions: social + tax + nbu + bvg + other,
  };
}

function grossForNet(target, profile) {
  if (target === 0) return 0;
  const aboveTarget = (gross) =>
    gross - deductionsFor(gross, profile).deductions >= target;
  // The modeled minimum BVG introduces a downward jump just above the entry threshold.
  let low = 0;
  let high = BVG_ENTRY;
  if (!aboveTarget(high)) {
    low = high;
    // At accepted rates, at least 40% of gross remains before fixed deductions.
    high =
      (target + Math.max(profile.bvg, 6000) + profile.otherDeduct + 1) / 0.4;
  }
  for (let i = 0; i < 54; i++) {
    const mid = (low + high) / 2;
    if (aboveTarget(mid)) high = mid;
    else low = mid;
  }
  return high;
}

export function calculatePayroll(profile, month) {
  const result = month && payrollForMonth(profile, month);
  if (result) {
    const chf = (value) => (value === null ? null : value / 100);
    const amounts = Object.fromEntries(
      Object.entries(result.amounts).map(([key, value]) => [
        key,
        chf(value.amount),
      ]),
    );
    return {
      ...amounts,
      monthlyGross: chf(result.gross),
      net: chf(result.net),
      result,
    };
  }
  const monthlyGross =
    profile.salaryMode === 'net'
      ? grossForNet(profile.netInput, profile)
      : (profile.gross * profile.payments) / 12;
  const deductions = deductionsFor(monthlyGross, profile);
  return {
    monthlyGross,
    ...deductions,
    net: Math.max(0, monthlyGross - deductions.deductions),
  };
}

export function monthlySerafe(annual, year) {
  return (year >= 2027 && annual === 335 ? 312 : annual) / 12;
}

export function budgetRows(profile, year, month = 1) {
  const amounts = {
    rent: profile.rent,
    health: profile.health,
    serafe: monthlySerafe(profile.serafeAnnual, year),
  };
  const rows = [...BASE, ...profile.custom].map((row) => {
    const base = amounts[row.id] ?? row.base;
    const factor = row.type === 'fixed' ? 1 : MODELS[profile.model];
    const amount = Object.hasOwn(profile.amounts, row.id)
      ? cents(profile.amounts[row.id])
      : cents(base * factor);
    return { ...row, amount, name: profile.categoryNames[row.id] ?? row.name };
  });
  if (profile.payroll?.enabled) {
    const reserve = taxReserve(profile.payroll.years[year], month);
    if (reserve.amount > 0)
      rows.push({
        id: RESERVE_ID,
        categoryId: 'sys-taxes',
        name: 'Steuerrücklage',
        amount: reserve.amount,
        type: 'fixed',
      });
  }
  return rows;
}

// Amounts in this interface are rappen. The input contains an explicit profile and period.
export function summarizeMonth(
  profile,
  month,
  { recurring, extra },
  payroll = calculatePayroll(profile, month),
) {
  const rows = budgetRows(
    profile,
    Number(month.slice(0, 4)),
    Number(month.slice(5)),
  );
  const planned = rows.reduce((sum, row) => sum + row.amount, 0);
  const recurringTotal = recurring.reduce(
    (sum, group) => sum + group.amount,
    0,
  );
  const budget =
    payroll.result?.reserve.amount === null ? null : planned + recurringTotal;
  const spending = budget === null ? null : budget + extra;
  const net = payroll.net === null ? null : cents(payroll.net);
  const balance = net === null || spending === null ? null : net - spending;
  return {
    rows,
    recurring,
    planned,
    recurringTotal,
    budget,
    extra,
    spending,
    net,
    balance,
    rate: balance === null ? null : net > 0 ? (balance / net) * 100 : 0,
    reserve: payroll.result?.reserve,
    plannedBalance: net === null || budget === null ? null : net - budget,
  };
}
