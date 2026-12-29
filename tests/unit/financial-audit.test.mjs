import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../../js/core/index.mjs';

test('4.8C audit: cents() rounding symmetry on positive and negative half-cents', () => {
  assert.equal(core.cents(1.005), 101);
  assert.equal(core.cents(-1.005), -101);
  assert.equal(core.cents(0.145), 15);
  assert.equal(core.cents(-0.145), -15);
  assert.equal(core.cents(2.345), 235);
  assert.equal(core.cents(-2.345), -235);
  assert.equal(core.cents(0), 0);
  assert.equal(Object.is(core.cents(-0), 0), true);
  assert.equal(core.cents(19.99), 1999);
  assert.equal(core.cents(-19.99), -1999);
  assert.equal(Number.isNaN(core.cents(Number.NaN)), true);
  assert.equal(Number.isNaN(core.cents(Infinity)), true);
});

test('4.8C audit: legacy Brutto <-> Netto, capped ALV/NBU, custom socialRate, and 13th salary', () => {
  const base = {
    ...core.newProfile('audit', 'de'),
    age: 30,
    socialRate: 6.4,
    taxRate: 4.5,
    nbuRate: 0,
    bvg: 0,
    otherDeduct: 0,
    workHours: 42,
    payments: 12,
  };

  // Independent hand calculation: CHF 5,000 gross, age 30, BVG estimated
  // AHV/IV/EO (5.3%): 265.00; ALV (1.1%): 55.00; Tax (4.5%): 225.00
  // BVG 2026: (60,000 - 26,460) = 33,540 * 7% / 2 / 12 = 97.825 CHF -> wait:
  // default newProfile has age=19 (no BVG); test both age 19 and age 30!
  const young = core.calculatePayroll({ ...base, age: 19, gross: 5000 });
  assert.equal(core.cents(young.ahvIveo), 26500);
  assert.equal(core.cents(young.alv), 5500);
  assert.equal(core.cents(young.tax), 22500);
  assert.equal(young.bvg, 0);
  assert.equal(core.cents(young.net), 445500); // 5000 - (265 + 55 + 225)

  const adult30 = core.calculatePayroll({ ...base, age: 30, gross: 5000 });
  // Coordinated = 60,000 - 26,460 = 33,540; 7% / 2 / 12 = 97.825
  assert.equal(core.cents(adult30.bvg), 9783);
  assert.equal(core.cents(adult30.net), core.cents(5000 - 265 - 55 - 225 - 97.825));

  // Above ALV/NBU ceiling CHF 148,200/yr (= CHF 12,350/mo)
  const high = core.calculatePayroll({ ...base, age: 19, gross: 15000, nbuRate: 1.5 });
  assert.equal(core.cents(high.ahvIveo), 79500); // 15,000 * 5.3% (uncapped)
  assert.equal(core.cents(high.alv), 13585);    // 12,350 * 1.1% (capped)
  assert.equal(core.cents(high.nbu), 18525);    // 12,350 * 1.5% (capped)

  // NBU exemption below 8h/week (UVG Art. 8)
  assert.equal(core.calculatePayroll({ ...base, age: 19, gross: 6000, nbuRate: 1.06, workHours: 7.5 }).nbu, 0);
  assert.equal(core.cents(core.calculatePayroll({ ...base, age: 19, gross: 6000, nbuRate: 1.06, workHours: 8 }).nbu), 6360);

  // 13th salary annual average: 6,000 * 13 / 12 = 6,500
  const thirteenth = core.calculatePayroll({ ...base, age: 19, gross: 6000, payments: 13 });
  assert.equal(thirteenth.monthlyGross, 6500);
  assert.equal(core.cents(thirteenth.ahvIveo), 34450); // 6,500 * 5.3%
  assert.equal(core.cents(thirteenth.alv), 7150);      // 6,500 * 1.1%

  // Custom socialRate split: ALV = min(1.1, rate), AHV = remainder
  const lowSocial = core.calculatePayroll({ ...base, age: 19, gross: 5000, socialRate: 0.8 });
  assert.equal(lowSocial.alvRate, 0.8);
  assert.equal(lowSocial.ahvRate, 0);
  assert.equal(core.cents(lowSocial.alv), 4000);
  assert.equal(lowSocial.ahvIveo, 0);

  // BVG entry jump inversion (age 58, 18% credit -> min coordinated CHF 3,780 -> CHF 28.35/mo jump)
  const prof58 = { ...base, age: 58, nbuRate: 1.06, salaryMode: 'net' };
  const netAtEntry = 1890 - core.deductionsFor(1890, prof58).deductions;
  const justBelow = core.calculatePayroll({ ...prof58, netInput: netAtEntry - 0.5 });
  const justAbove = core.calculatePayroll({ ...prof58, netInput: netAtEntry + 0.5 });
  assert.ok(justBelow.monthlyGross < 1890 && justBelow.bvg === 0);
  assert.ok(justAbove.monthlyGross > 1890 && core.cents(justAbove.bvg) === 2835);
  assert.ok(Math.abs(justBelow.net - (netAtEntry - 0.5)) < 0.01);
  assert.ok(Math.abs(justAbove.net - (netAtEntry + 0.5)) < 0.01);
});

test('4.8C audit: statutory payroll 2026 (ch-2026.3) & 2027 (ch-2027.3) BVG tiers, caps, youth & 13th month', () => {
  const mkProfile = (year, birthYear, sources, extra = {}) => {
    const settings = core.defaultPayrollYear({});
    settings.birthYear = birthYear;
    settings.taxMode = 'ordinary';
    settings.ordinary = 0;
    settings.sources = sources;
    Object.assign(settings, extra);
    return { payroll: { enabled: true, years: { [year]: settings } } };
  };

  // Official BSV 2026 example: CHF 6,000/mo gross (72,000/yr), age 30 (BVG 7%)
  // AHV/IV/EO 5.3% = 318.00; ALV 1.1% = 66.00; NBU est 1.06% = 63.60
  // BVG 2026: (72,000 - 26,460) = 45,540 * 3.5% = 1,593.90 / 12 = 132.825 -> distributed 132.83 (months 1-6) / 132.82 (7-12)
  const emp2026 = mkProfile(2026, 1996, [{ ...core.defaultSource(), amount: 600000 }]);
  const resJul26 = core.payrollForMonth(emp2026, '2026-07');
  assert.equal(resJul26.version, 'ch-2026.3');
  assert.equal(resJul26.amounts.ahvIveo.amount, 31800);
  assert.equal(resJul26.amounts.alv.amount, 6600);
  assert.equal(resJul26.amounts.nbu.amount, 6360);
  assert.equal(resJul26.amounts.nbu.status, 'estimate');
  assert.equal(resJul26.amounts.bvg.amount, 13282);
  const annualBvg26 = Array.from({ length: 12 }, (_, i) =>
    core.payrollForMonth(emp2026, `2026-${String(i + 1).padStart(2, '0')}`).amounts.bvg.amount,
  ).reduce((a, b) => a + b, 0);
  assert.equal(annualBvg26, 159390); // exact annual rappen sum!

  // Same employee in 2027 (offset CHF 26,880 per BSV 2027)
  // BVG 2027: (72,000 - 26,880) = 45,120 * 3.5% = 1,579.20 / 12 = 131.60/mo
  const emp2027 = mkProfile(2027, 1997, [{ ...core.defaultSource(), amount: 600000 }]);
  const resJul27 = core.payrollForMonth(emp2027, '2027-07');
  assert.equal(resJul27.version, 'ch-2027.3');
  assert.equal(resJul27.amounts.bvg.amount, 13160);

  // All 4 BVG age tiers on CHF 100,000/yr (above upper cap 90,720 -> coordinated 64,260 in 2026; 65,280 in 2027)
  for (const [age, ratePct, exp2026Annual, exp2027Annual] of [
    [30, 7, 224910, 228480],   // 64,260 * 3.5% = 2,249.10 | 65,280 * 3.5% = 2,284.80
    [40, 10, 321300, 326400],  // 64,260 * 5.0% = 3,213.00 | 65,280 * 5.0% = 3,264.00
    [50, 15, 481950, 489600],  // 64,260 * 7.5% = 4,819.50 | 65,280 * 7.5% = 4,896.00
    [60, 18, 578340, 587520],  // 64,260 * 9.0% = 5,783.40 | 65,280 * 9.0% = 5,875.20
  ]) {
    const p26 = mkProfile(2026, 2026 - age, [{ ...core.defaultSource(), amount: 833333 }]);
    const sum26 = Array.from({ length: 12 }, (_, i) =>
      core.payrollForMonth(p26, `2026-${String(i + 1).padStart(2, '0')}`).amounts.bvg.amount,
    ).reduce((a, b) => a + b, 0);
    assert.equal(sum26, exp2026Annual, `2026 BVG age ${age} (${ratePct}%)`);

    const p27 = mkProfile(2027, 2027 - age, [{ ...core.defaultSource(), amount: 833333 }]);
    const sum27 = Array.from({ length: 12 }, (_, i) =>
      core.payrollForMonth(p27, `2027-${String(i + 1).padStart(2, '0')}`).amounts.bvg.amount,
    ).reduce((a, b) => a + b, 0);
    assert.equal(sum27, exp2027Annual, `2027 BVG age ${age} (${ratePct}%)`);
  }

  // Youth rules: age 17 (exempt from AHV/ALV/BVG), age 20 (AHV/ALV active, BVG savings 0 estimate)
  const youth17 = mkProfile(2026, 2009, [{ ...core.defaultSource(), type: 'apprentice', amount: 250000 }]);
  const y17 = core.payrollForMonth(youth17, '2026-06');
  assert.equal(y17.amounts.ahvIveo.amount, 0);
  assert.equal(y17.amounts.alv.amount, 0);
  assert.equal(y17.amounts.bvg.amount, 0);

  const youth20 = mkProfile(2026, 2006, [{ ...core.defaultSource(), type: 'apprentice', amount: 250000 }]);
  const y20 = core.payrollForMonth(youth20, '2026-06');
  assert.equal(y20.amounts.ahvIveo.amount, 13250); // 2,500 * 5.3%
  assert.equal(y20.amounts.alv.amount, 2750);      // 2,500 * 1.1%
  assert.deepEqual(y20.amounts.bvg, { amount: 0, status: 'estimate' });

  // Multiple employers: ALV ceiling applies per employer, NOT combined!
  const multi = mkProfile(2026, 1990, [
    { ...core.defaultSource(), amount: 1000000 }, // 120,000/yr (< 148,200 cap) -> ALV 110.00
    { ...core.defaultSource(), amount: 800000 },  // 96,000/yr (< 148,200 cap) -> ALV 88.00
    { ...core.defaultSource(), type: 'pension', amount: 150000 }, // no social deductions
  ]);
  const m = core.payrollForMonth(multi, '2026-07');
  assert.equal(m.gross, 1950000);
  assert.equal(m.amounts.ahvIveo.amount, 95400); // (10,000 + 8,000) * 5.3%
  assert.equal(m.amounts.alv.amount, 19800);     // (10,000 + 8,000) * 1.1% (NOT capped at 135.85!)

  // 13th month salary with annualized ALV cap (13,000/mo * 13 = 169,000 > 148,200)
  const cap13 = mkProfile(2026, 1990, [{ ...core.defaultSource(), amount: 1300000, extraMonth: 12 }]);
  const sumAlv13 = Array.from({ length: 12 }, (_, i) =>
    core.payrollForMonth(cap13, `2026-${String(i + 1).padStart(2, '0')}`).amounts.alv.amount,
  ).reduce((a, b) => a + b, 0);
  // 148,200 * 1.1% = 1,630.20 CHF = 163,020 rappen (±1 rappen from monthly rounding across 12 payments)
  assert.ok(Math.abs(sumAlv13 - 163020) <= 1, `annual ALV 13th=${sumAlv13}`);
  assert.equal(core.payrollForMonth(cap13, '2026-12').gross, 2600000);
});

test('4.8C audit: self-employed 2026 & 2027 statutory scale, minimum, AS 2026 541 and reverse Brutto/Netto', () => {
  const mkSelf = (year, birthYear, amount, extra = {}) => {
    const s = core.defaultPayrollYear({});
    s.birthYear = birthYear;
    s.taxMode = 'ordinary';
    s.ordinary = 0;
    s.sources = [{ ...core.defaultSource(), type: 'self', amount, ...extra }];
    return { payroll: { enabled: true, years: { [year]: s } } };
  };
  const annualAhv = (p, year) =>
    Array.from({ length: 12 }, (_, i) =>
      core.payrollForMonth(p, `${year}-${String(i + 1).padStart(2, '0')}`).amounts.ahvIveo.amount,
    ).reduce((a, b) => a + b, 0);

  // Full rate 10.0% above CHF 60,500 (2026) / CHF 61,500 (2027)
  // 2026: CHF 60,500/yr = 5041.67/mo -> 60,500 * 10% = 6,050.00 CHF
  assert.equal(annualAhv(mkSelf(2026, 1986, 600000), 2026), 720000); // 72,000 * 10% = 7,200.00
  // 2027: CHF 61,000/yr (below 61,500 cap!) -> uses 7.55% + 1.305% + 0.466% = 9.321% -> 61,000 * 9.321% = 5,685.81 CHF
  assert.equal(annualAhv(mkSelf(2027, 1987, 508333), 2027), 567649); // floor(60,999.96/100)*100 = 60,900 -> 60,900 * 9.321% = 5,676.489 -> 5,676.49

  // Below floor minimum contribution (CHF 530 in 2026, CHF 541 in 2027)
  assert.equal(annualAhv(mkSelf(2026, 1986, 50000), 2026), 53000);
  assert.equal(annualAhv(mkSelf(2027, 1987, 50000), 2027), 54100);

  // Minimum covered via employment -> lowest scale rate 5.371% on roundDown100(6,000) = 6,000 -> CHF 322.26
  assert.equal(annualAhv(mkSelf(2026, 1986, 50000, { selfMinimumCovered: true }), 2026), 32226);

  // Reverse Brutto <-> Netto round-trip across employee, apprentice, self, pension
  for (const [type, gross] of [
    ['employee', 520000],
    ['apprentice', 180000],
    ['self', 420000],
    ['pension', 240000],
  ]) {
    const s = core.defaultPayrollYear({});
    s.birthYear = 1992;
    s.taxMode = 'ordinary';
    s.ordinary = 0;
    s.sources = [{ ...core.defaultSource(), type, amount: gross }];
    const fwd = core.payrollForMonth({ payroll: { enabled: true, years: { 2026: s } } }, '2026-07');
    const revSettings = { ...s, sources: [{ ...s.sources[0], mode: 'net', amount: fwd.averageNet }] };
    const rev = core.payrollForMonth({ payroll: { enabled: true, years: { 2026: revSettings } } }, '2026-07');
    assert.ok(Math.abs(rev.averageNet - fwd.averageNet) <= 1, `${type} net round-trip`);
    // For self-employed, AHVG Art. 8 Abs. 1 roundDown100 creates a step where a slightly lower gross
    // (dropping into the lower CHF 100 annual bracket) can produce the exact same target net.
    const grossTolerance = type === 'self' ? 100 : 2;
    assert.ok(Math.abs(rev.gross - fwd.gross) <= grossTolerance, `${type} gross round-trip`);
  }
});

test('4.8C audit: Quellensteuer, tax reserve rappen allocation, Serafe 2026->2027, Dashboard & Goal ETA', () => {
  // Tax reserve allocation: CHF 1,000.05/yr = 100,005 rp -> 8,334 rp for Jan-Sep (9 months) + 8,333 rp for Oct-Dec (3 months)
  const settings = { taxMode: 'mixed', ordinary: 150005, credit: 50000 };
  const months = Array.from({ length: 12 }, (_, i) => core.taxReserve(settings, i + 1).amount);
  assert.equal(months.slice(0, 9).every((v) => v === 8334), true);
  assert.equal(months.slice(9).every((v) => v === 8333), true);
  assert.equal(months.reduce((a, b) => a + b, 0), 100005);

  // Explicit 0 tax vs unknown null tax
  assert.deepEqual(core.taxReserve({ taxMode: 'ordinary', ordinary: 0, credit: 0 }, 1), { amount: 0, status: 'manual' });
  assert.deepEqual(core.taxReserve({ taxMode: 'ordinary', ordinary: null, credit: 0 }, 1), { amount: null, status: 'unavailable' });
  assert.deepEqual(core.taxReserve({ taxMode: 'withholding', ordinary: null, credit: null }, 1), { amount: 0, status: 'exact' });

  // Serafe 2026 (335/12 = 27.92) -> 2027 (312/12 = 26.00)
  assert.equal(core.cents(core.monthlySerafe(335, 2026)), 2792);
  assert.equal(core.cents(core.monthlySerafe(335, 2027)), 2600);
  assert.equal(core.cents(core.monthlySerafe(360, 2027)), 3000); // custom fee unchanged

  // Dashboard Aktuell / Budget / Gesamt with confirmed, unpaid, extra expense, and recurring income
  const base = {
    payroll: { net: 400000 }, // CHF 4,000.00
    budget: [
      { id: 'rent', categoryId: 'sys-housing', name: 'Miete', amount: 150000 },
      { id: 'food', categoryId: 'sys-food', name: 'Lebensmittel', amount: 40000 },
    ],
    recurring: [
      { id: 'inc-plan', direction: 'income', categoryId: 'income-default', type: 'recurring', amount: 500 },
      { id: 'exp-plan', categoryId: 'sys-transport', type: 'recurring', amount: 100 },
    ],
  };
  const rows = [
    ...base.recurring.map((r) => ({ ...r, date: '2026-07-01' })),
    // Confirm rent with actual CHF 1,550 (50 more than plan)
    { id: 'p-rent', type: 'recurring-payment', scheduleId: 'budget:rent', categoryId: 'sys-housing', amount: 1550, date: '2026-07-02' },
    // Extra one-time expense CHF 75
    { id: 'e-extra', type: 'one-time', categoryId: 'sys-leisure', amount: 75, date: '2026-07-05' },
  ];

  const actual = core.dashboard(base, rows, 'actual');
  const budget = core.dashboard(base, rows, 'budget');
  const forecast = core.dashboard(base, rows, 'total');

  // Aktuell: spending = 1,550 + 75 = 1,625; income = 0; balance = 4,000 - 1,625 = 2,375
  assert.equal(actual.spending, 162500);
  assert.equal(actual.receivedIncome, 0);
  assert.equal(actual.balance, 237500);

  // Budget: spending = 1,500 + 400 + 100 = 2,000; forecastIncome = 500; balance = 4,000 + 500 - 2,000 = 2,500
  assert.equal(budget.spending, 200000);
  assert.equal(budget.forecastIncome, 50000);
  assert.equal(budget.balance, 250000);

  // Gesamt (forecast): actual (1,625) + unpaid food (400) + unpaid exp-plan (100) = 2,125; balance = 4,000 + 500 - 2,125 = 2,375
  assert.equal(forecast.spending, 212500);
  assert.equal(forecast.balance, 237500);
  // Planned savings unaffected by extra income: max(0, 4,000 - 2,000) = 2,000
  assert.equal(forecast.plannedSavings, 200000);

  // Goal ETA rounding up: remaining CHF 4,001 / planned CHF 2,000 = 2.0005 -> ceil 3 months
  const eta = Math.ceil(400100 / forecast.plannedSavings);
  assert.equal(eta, 3);
});
