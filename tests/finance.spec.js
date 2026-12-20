const { test, expect } = require('@playwright/test');

test('2026 payroll applies configured AHV and capped ALV/NBU to the annualized base', async () => {
  const { calculatePayroll } = await import('../js/modules/finance.mjs');
  const { newProfile } = await import('../js/modules/state.mjs');
  const profile = newProfile();
  expect(calculatePayroll({ ...profile, gross: 5000 }).net).toBeCloseTo(
    4455,
    9,
  );
  const high = calculatePayroll({ ...profile, gross: 15000, nbuRate: 2 });
  expect(high.ahvIveo).toBeCloseTo(795, 9);
  expect(high.alv).toBeCloseTo(135.85, 9);
  expect(high.nbu).toBeCloseTo(247, 9);
  const capped = calculatePayroll({
    ...profile,
    gross: 11400,
    payments: 13,
    nbuRate: 2,
  });
  expect(capped.monthlyGross).toBe(12350);
  expect(capped.alv).toBeCloseTo(135.85, 9);
  expect(capped.nbu).toBe(247);
  expect(
    calculatePayroll({ ...profile, gross: 15000, nbuRate: 2, workHours: 7.99 })
      .nbu,
  ).toBe(0);
  expect(
    calculatePayroll({ ...profile, gross: 15000, nbuRate: 2, workHours: 8 })
      .nbu,
  ).toBe(247);
  expect(
    calculatePayroll({ ...profile, gross: 5000, socialRate: 9 }).social,
  ).toBeCloseTo(450, 9);
  expect(calculatePayroll({ ...profile, gross: 5000, socialRate: 0 }).net).toBe(
    4775,
  );
});

test('net inversion handles high fixed deductions and both sides of the BVG entry threshold', async () => {
  const { calculatePayroll, deductionsFor } =
    await import('../js/modules/finance.mjs');
  const { newProfile } = await import('../js/modules/state.mjs');
  const profile = { ...newProfile(), salaryMode: 'net', age: 35 };
  const high = calculatePayroll({
    ...profile,
    netInput: 5000,
    otherDeduct: 50000,
    bvg: 3000,
    taxRate: 30,
    socialRate: 20,
  });
  expect(high.net).toBeCloseTo(5000, 9);
  expect(high.monthlyGross).toBeGreaterThan(58000);
  const threshold = 1890 - deductionsFor(1890, profile).deductions;
  const lower = calculatePayroll({ ...profile, netInput: threshold - 1 });
  expect(lower.net).toBeCloseTo(threshold - 1, 8);
  expect(lower.monthlyGross).toBeLessThan(1890);
  const upper = calculatePayroll({ ...profile, netInput: threshold + 1 });
  expect(upper.net).toBeCloseTo(threshold + 1, 8);
  expect(upper.bvg).toBeGreaterThan(0);
  expect(calculatePayroll({ ...profile, netInput: 0 }).monthlyGross).toBe(0);
});

test('rappen totals keep plan, recurring and extras separate and preserve Serafe', async () => {
  const { summarizeMonth, budgetRows } =
    await import('../js/modules/finance.mjs');
  const { newProfile } = await import('../js/modules/state.mjs');
  const profile = {
    ...newProfile(),
    gross: 5000,
    householdSize: 10,
    amounts: { food: 200.01 },
  };
  const month = summarizeMonth(profile, '2026-07', {
    recurring: [{ categoryId: 'sys-food', amount: 3003 }],
    extra: 1507,
  });
  expect(month.rows.find((row) => row.id === 'food').amount).toBe(20001);
  expect(month.budget).toBe(month.planned + 3003);
  expect(month.spending).toBe(month.budget + 1507);
  expect(month.balance).toBe(month.net - month.spending);
  expect(month.plannedBalance).toBe(month.balance + 1507);
  expect(month.rate).toBeCloseTo((month.balance / month.net) * 100, 9);
  const serafe = (year) =>
    budgetRows(profile, year).find((row) => row.id === 'serafe').amount;
  expect(serafe(2026)).toBe(2792);
  expect(serafe(2027)).toBe(2600);
});

test('carrying Serafe distinguishes standard, custom, manual and legacy snapshot amounts', async () => {
  const { carrySnapshot, snapshot } = await import('../js/modules/months.mjs');
  const { newState } = await import('../js/modules/state.mjs');
  const profile = newState().profiles[0];
  const amount = (entry) =>
    entry.budget.find((row) => row.id === 'serafe').amount;
  const december = snapshot(profile, '2026-12', [], []);
  expect(amount(december)).toBe(2792);
  expect(amount(carrySnapshot(december, '2027-01'))).toBe(2600);
  const manual = snapshot(
    { ...profile, amounts: { ...profile.amounts, serafe: 27.92 } },
    '2026-12',
    [],
    [],
  );
  expect(amount(carrySnapshot(manual, '2027-01'))).toBe(2792);
  const custom = snapshot({ ...profile, serafeAnnual: 360 }, '2026-12', [], []);
  expect(amount(carrySnapshot(custom, '2027-01'))).toBe(3000);
  const legacy = { ...december };
  delete legacy.standardSerafe;
  expect(amount(carrySnapshot(legacy, '2027-01'))).toBe(2792);
});
