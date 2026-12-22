import { withholdingTax, taxReserve } from './payroll-tax.mjs';

export const CANTONS =
  'AG AI AR BE BL BS FR GE GL GR JU LU NE NW OW SG SH SO SZ TG TI UR VD VS ZG ZH'.split(
    ' ',
  );
export const YEARS = [2026, 2027];
export const TYPES = ['employee', 'apprentice', 'self', 'pension'];
export const DEDUCTIONS = ['ahvIveo', 'alv', 'bvg', 'nbu', 'tax', 'other'];
export const RESERVE_ID = 'payroll:tax-reserve';
const LIMIT = 100_000_000_00;
const annualCents = (chf) => chf * 100;
const monthlyAmounts = [
  'ahvIveo',
  'alv',
  'bvg',
  'nbu',
  'withholding',
  'extraTax',
  'other',
];

// Informationsstelle AHV/IV, 2.01, 2.02 and 2.08. BVG mandatory savings
// credits are used as a planning estimate, with half attributed to the employee.
const selfScale2026 = [
  [10100, 5.371],
  [17600, 5.494],
  [23000, 5.617],
  [25500, 5.741],
  [28000, 5.864],
  [30500, 5.987],
  [33000, 6.235],
  [35500, 6.481],
  [38000, 6.728],
  [40500, 6.976],
  [43000, 7.222],
  [45500, 7.469],
  [48000, 7.84],
  [50500, 8.209],
  [53000, 8.58],
  [55500, 8.951],
  [58000, 9.321],
  [60500, 10],
];
// AS 2026 541 changes the income bands. IV and EO percentages remain
// proportional to the AHV rate, rounded separately to 0.001 percentage point.
const selfScale2027 = [
  [10300, 4.35],
  [17700, 4.45],
  [24000, 4.55],
  [26500, 4.65],
  [29000, 4.75],
  [31500, 4.85],
  [34000, 5.05],
  [36500, 5.25],
  [39000, 5.45],
  [41500, 5.65],
  [44000, 5.85],
  [46500, 6.05],
  [49000, 6.35],
  [51500, 6.65],
  [54000, 6.95],
  [56500, 7.25],
  [59000, 7.55],
  [61500, 8.1],
].map(([floor, ahv]) => [
  floor,
  (Math.round(ahv * 1000) +
    Math.round((ahv * 1400) / 8.1) +
    Math.round((ahv * 500) / 8.1)) /
    1000,
]);
const rules = {
  2026: {
    version: 'ch-2026.3',
    ahv: 5.3,
    alv: 1.1,
    nbuEstimate: 1.06,
    insured: 148200,
    small: 2500,
    allowance: 1400,
    entry: 22680,
    offset: 26460,
    lower: 3780,
    upper: 64260,
    selfMinimum: 530,
    selfScale: selfScale2026,
  },
  2027: {
    version: 'ch-2027.3',
    ahv: 5.3,
    alv: 1.1,
    nbuEstimate: 1.06,
    insured: 148200,
    small: 2500,
    allowance: 1400,
    entry: 23040,
    offset: 26880,
    lower: 3840,
    upper: 65280,
    selfMinimum: 541,
    selfScale: selfScale2027,
  },
};

export function defaultSource() {
  return {
    type: 'employee',
    mode: 'gross',
    amount: 0,
    extraMonth: 0,
    hours: 42,
    ahvIveo: null,
    alv: null,
    bvg: null,
    nbu: null,
    withholding: null,
    extraTax: null,
    other: null,
    smallExempt: false,
    retirementAllowance: true,
    selfMinimumCovered: false,
  };
}

export function defaultPayrollYear(profile) {
  return {
    canton: CANTONS.includes(profile.canton) ? profile.canton : 'BE',
    birthYear: null,
    referenceMonth: null,
    taxMode: 'ordinary',
    ordinary: null,
    credit: null,
    sources: [defaultSource()],
  };
}

const integer = (value, min, max) =>
  Number.isSafeInteger(value) && value >= min && value <= max;
const optionalMoney = (value) => value === null || integer(value, 0, LIMIT);

export function validPayrollYear(value, year) {
  return (
    !!value &&
    CANTONS.includes(value.canton) &&
    (value.birthYear === null || integer(value.birthYear, year - 120, year)) &&
    (value.referenceMonth === null ||
      /^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(value.referenceMonth)) &&
    ['ordinary', 'withholding', 'mixed'].includes(value.taxMode) &&
    optionalMoney(value.ordinary) &&
    optionalMoney(value.credit) &&
    Array.isArray(value.sources) &&
    value.sources.length >= 1 &&
    value.sources.length <= 30 &&
    value.sources.filter((source) => source?.type === 'self').length <= 1 &&
    value.sources.every(
      (source) =>
        !!source &&
        TYPES.includes(source.type) &&
        ['gross', 'net'].includes(source.mode) &&
        integer(source.amount, 0, LIMIT) &&
        integer(source.extraMonth, 0, 12) &&
        Number.isFinite(source.hours) &&
        source.hours >= 0 &&
        source.hours <= 80 &&
        monthlyAmounts.every((key) => optionalMoney(source[key])) &&
        typeof source.selfMinimumCovered === 'boolean' &&
        typeof source.smallExempt === 'boolean' &&
        typeof source.retirementAllowance === 'boolean',
    )
  );
}

const known = (amount, status = 'exact') => ({ amount, status });
const unknown = (status = 'unavailable') => known(null, status);
const rate = (amount, percent) => Math.round((amount * percent) / 100);
const sum = (values) =>
  values.includes(null) ? null : values.reduce((a, b) => a + b, 0);
const distributed = (annual, month) =>
  Math.floor(annual / 12) + Number(month <= annual % 12);

// AHVG Art. 8 Abs. 1 rounds self-employment income down to CHF 100.
// KSR Rz 3012 (AHVV Art. 21 Abs. 2) caps the post-reference-age rate below the
// scale floor at the minimum contribution; Rz 3013.6-3013.7 split transition
// years into periods before and after reference age.
const roundDown100 = (amount) => Math.floor(amount / 10000) * 10000;

function annualSelf(
  beforeBase,
  afterBase,
  beforeMonths,
  tariff,
  minimumCovered,
) {
  const total = roundDown100(beforeBase + afterBase);
  const lowestRate = tariff.selfScale[0][1];
  const min = annualCents(tariff.selfMinimum);
  const bracket = tariff.selfScale.findLast(
    ([floor]) => total >= annualCents(floor),
  );
  if (bracket) {
    if (beforeMonths === 0 || beforeMonths === 12) return rate(total, bracket[1]);
    return (
      rate(roundDown100(beforeBase), bracket[1]) +
      rate(roundDown100(afterBase), bracket[1])
    );
  }
  const beforeMin = Math.round((min * beforeMonths) / 12);
  const beforeContribution =
    beforeMonths === 0
      ? 0
      : minimumCovered
        ? Math.min(rate(roundDown100(beforeBase), lowestRate), beforeMin)
        : beforeMin;
  const afterContribution =
    beforeMonths === 12 || afterBase === 0
      ? 0
      : Math.min(rate(roundDown100(afterBase), lowestRate), min - beforeMin);
  return beforeContribution + afterContribution;
}

function monthsAfterReferenceAge(settings, year) {
  if (settings.referenceMonth) {
    const [referenceYear, referenceMonth] = settings.referenceMonth.split('-').map(Number);
    return Math.max(0, Math.min(12, (year - referenceYear) * 12 + 12 - referenceMonth));
  }
  if (settings.birthYear === null) return null;
  const age = year - settings.birthYear;
  if (age >= 66) return 12;
  const earliestAge = settings.birthYear <= 1963 ? 64 : 65;
  return age < earliestAge ? 0 : null;
}

function sourceMonths(settings, source, year, gross) {
  const tariff = rules[year];
  const age = settings.birthYear === null ? null : year - settings.birthYear;
  const pension = source.type === 'pension';
  const self = source.type === 'self';
  const retiredMonths = monthsAfterReferenceAge(settings, year);
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const retired = retiredMonths !== null && month > 12 - retiredMonths;
    const extra = source.extraMonth === month;
    return { month, retired, extra, gross: gross * (extra ? 2 : 1) };
  });
  const annualGross = gross * (source.extraMonth ? 13 : 12);
  const retirementMonths = months.filter((month) => month.retired);
  const retirementGross = retirementMonths.reduce(
    (total, month) => total + month.gross,
    0,
  );
  const exemption =
    tariff && source.retirementAllowance
      ? Math.min(
          retirementGross,
          annualCents(tariff.allowance) * retirementMonths.length,
        )
      : 0;
  const beforeBase = annualGross - retirementGross;
  const afterBase = retirementGross - exemption;
  const beforeMonths = 12 - retirementMonths.length;
  let retiredGrossSoFar = 0;
  // Contribution thresholds use each employment relationship separately.
  // For a stable full-year contract the ceiling is allocated over salary payments.
  const small =
    tariff && source.smallExempt && annualGross <= annualCents(tariff.small);
  const insured = tariff
    ? Math.min(annualGross, annualCents(tariff.insured))
    : null;
  function monthAmounts(item) {
    const statutory = (key) => {
      if (!tariff) return unknown();
      if (key === 'nbu') {
        if (self || source.hours < 8) return known(0);
        return known(rate(paymentBase, tariff.nbuEstimate), 'estimate');
      }
      if (age === null || retiredMonths === null) return unknown();
      if (key === 'ahvIveo') {
        if (age < 18 || small) return known(0);
        if (self)
          return known(
            distributed(
              annualSelf(
                beforeBase,
                afterBase,
                beforeMonths,
                tariff,
                source.selfMinimumCovered,
              ),
              item.month,
            ),
            'estimate',
          );
        return known(
          rate(item.gross - employeeExemption, tariff.ahv),
          exemption ? 'estimate' : 'exact',
        );
      }
      if (key === 'alv') {
        return item.retired || self || age < 18 || small
          ? known(0)
          : known(rate(paymentBase, tariff.alv), 'estimate');
      }
      if (self || item.retired || annualGross <= annualCents(tariff.entry))
        return known(0);
      // There are no mandatory savings credits yet. Actual risk premiums
      // depend on the pension fund and can be entered as a manual override.
      if (age < 25) return age < 18 ? known(0) : known(0, 'estimate');
      const coordinated = Math.min(
        annualCents(tariff.upper),
        Math.max(
          annualCents(tariff.lower),
          annualGross - annualCents(tariff.offset),
        ),
      );
      const credit = age < 35 ? 7 : age < 45 ? 10 : age < 55 ? 15 : 18;
      return known(
        distributed(rate(coordinated, credit / 2), item.month),
        'estimate',
      );
    };
    let employeeExemption = 0;
    if (item.retired && retirementGross > 0) {
      const priorAllowance = Math.round(
        exemption * (retiredGrossSoFar / retirementGross),
      );
      retiredGrossSoFar += item.gross;
      employeeExemption =
        Math.round(exemption * (retiredGrossSoFar / retirementGross)) -
        priorAllowance;
    }
    const paymentBase = annualGross
      ? Math.round((insured * item.gross) / annualGross)
      : 0;
    const manualOr = (key, fallback) =>
      source[key] === null ? fallback() : known(source[key], 'manual');
    const amounts = Object.fromEntries(
      DEDUCTIONS.slice(0, 4).map((key) => [
        key,
        source[key] !== null
          ? known(source[key], 'manual')
          : pension
            ? known(0)
            : statutory(key),
      ]),
    );
    amounts.tax =
      settings.taxMode === 'ordinary'
        ? known(0)
        : withholdingTax(source, item.extra);
    amounts.other = manualOr('other', () => known(0));
    const deductions = sum(Object.values(amounts).map((value) => value.amount));
    return {
      gross: item.gross,
      net: deductions === null ? null : item.gross - deductions,
      amounts,
    };
  }
  return months.map(monthAmounts);
}

function grossForNet(settings, source, year) {
  // Search each interval separately because contribution thresholds can cause
  // a drop in net pay as gross pay increases.
  const tariff = rules[year];
  const payments = source.extraMonth ? 13 : 12;
  const tariffMonths = source.retirementAllowance
    ? (monthsAfterReferenceAge(settings, year) ?? 0)
    : 0;
  const thresholds = tariff
    ? [
        ...[tariff.small, tariff.entry].map(
          (amount) => annualCents(amount) / payments,
        ),
        ...tariff.selfScale.flatMap(([floor]) => {
          const retiredPayments =
            tariffMonths + Number(source.extraMonth > 12 - tariffMonths);
          const exemption = annualCents(tariff.allowance) * tariffMonths;
          return [
            (annualCents(floor) + exemption) / payments,
            annualCents(floor) / (payments - retiredPayments || payments),
          ];
        }),
      ].flatMap((boundary) => {
        return [Math.floor(boundary), Math.floor(boundary) + 1];
      })
    : [];
  const bounds = [...new Set([0, ...thresholds, LIMIT + 1])].sort(
    (a, b) => a - b,
  );
  const net = (gross) => {
    const annual = sum(
      sourceMonths(settings, source, year, gross).map((month) => month.net),
    );
    return annual === null ? null : Math.round(annual / 12);
  };
  for (let i = 0; i < bounds.length - 1; i++) {
    let low = bounds[i],
      high = bounds[i + 1] - 1;
    const ceiling = net(high);
    if (ceiling === null || ceiling < source.amount) continue;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (net(mid) >= source.amount) high = mid;
      else low = mid + 1;
    }
    if (Math.abs(net(low) - source.amount) <= 1) return low;
  }
  return null;
}

export function payrollForMonth(profile, period) {
  if (!profile.payroll?.enabled) return null;
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5));
  const settings = profile.payroll.years[year];
  const reserve = taxReserve(settings, month);
  const schedules = (settings?.sources ?? []).map((source) => {
    const gross =
      source.mode === 'gross'
        ? source.amount
        : grossForNet(settings, source, year);
    return gross === null ? null : sourceMonths(settings, source, year, gross);
  });
  const complete = schedules.length > 0 && schedules.every(Boolean);
  const total = (key, selected) => {
    const value = complete
      ? sum(
          schedules.flatMap((schedule) =>
            (selected ? [schedule[selected - 1]] : schedule).map(
              (row) => row[key],
            ),
          ),
        )
      : null;
    return value === null || selected ? value : Math.round(value / 12);
  };
  const entries = complete
    ? schedules.map((schedule) => schedule[month - 1])
    : [];
  const amounts = Object.fromEntries(
    DEDUCTIONS.map((key) => {
      const values = entries.map((row) => row.amounts[key]);
      const amount = complete ? sum(values.map((value) => value.amount)) : null;
      const status =
        amount === null
          ? 'unavailable'
          : values.some((value) => value.status === 'estimate')
            ? 'estimate'
            : values.some((value) => value.status === 'manual')
              ? 'manual'
              : 'exact';
      return [key, { amount, status }];
    }),
  );
  return {
    year,
    canton: settings?.canton ?? null,
    version: rules[year]?.version ?? null,
    gross: total('gross', month),
    net: total('net', month),
    averageGross: total('gross'),
    averageNet: total('net'),
    reserve,
    amounts,
  };
}

export function validPayrollSnapshot(value) {
  const result = (entry) =>
    entry &&
    (entry.amount === null ||
      integer(entry.amount, 0, Number.MAX_SAFE_INTEGER)) &&
    ['exact', 'estimate', 'manual', 'unavailable'].includes(entry.status);
  return (
    value &&
    integer(value.year, 1900, 9999) &&
    (value.canton === null || CANTONS.includes(value.canton)) &&
    (value.version === null || typeof value.version === 'string') &&
    ['gross', 'net', 'averageGross', 'averageNet'].every(
      (key) =>
        value[key] === null ||
        integer(value[key], -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
    ) &&
    result(value.reserve) &&
    DEDUCTIONS.every((key) => result(value.amounts?.[key]))
  );
}
