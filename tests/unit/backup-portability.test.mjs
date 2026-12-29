import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../../js/core/index.mjs';

function makeDeterministicIdGen() {
  let seq = 0;
  return (prefix = 'imp') => `${prefix}-remapped-${++seq}`;
}

async function seedRichStore(clock) {
  const store = core.createMemoryStore({ now: () => clock });
  const state = store.state;
  state.lang = 'ru';
  state.theme = 'dark';
  state.nativeUi = { appearance: 'system' };
  state.onboarded = true;

  const p1 = state.profiles[0];
  p1.name = 'Anna Zürich';
  p1.canton = 'ZH';
  p1.gross = 6800;
  p1.payments = 13;
  p1.goal = { name: 'Reise', target: 8000, saved: 2500 };
  p1.custom = [
    { id: 'custom-gym', name: 'Fitness', base: 85, type: 'custom', expenseCategoryId: 'cat-gym' },
  ];
  p1.amounts = { food: 320, 'custom-gym': 90 };
  p1.archivedCategories = { 'cat-old': 'Altes Abo' };
  p1.retainedCategories = { 'cat-old': 'Altes Abo' };
  const py = core.defaultPayrollYear(p1);
  py.birthYear = 1994;
  py.taxMode = 'withholding';
  py.sources = [{ ...core.defaultSource(), amount: 680000, extraMonth: 12, withholding: 75000, extraTax: 150000 }];
  p1.payroll = { enabled: true, years: { 2026: py } };
  state.history = [
    { profileId: 'default', month: '2026-10', actual: 500, note: 'Oktober' },
    { profileId: 'second', month: '2026-10', actual: 250, note: 'Second Oct' },
  ];

  const p2 = core.newProfile('second', 'de');
  p2.name = 'Lukas Bern';
  p2.canton = 'BE';
  p2.gross = 4200;
  state.profiles.push(p2);

  await store.save(state);
  await store.saveCategory(
    { id: 'cat-gym', profileId: 'default', name: 'Fitnessstudio', createdAt: clock.toISOString() },
    store.state,
  );
  await store.saveCategory(
    { id: 'income-cat-bonus', profileId: 'default', name: 'Bonus', createdAt: clock.toISOString() },
    store.state,
  );
  await store.saveCategory(
    { id: 'cat-second', profileId: 'second', name: 'Hobby', createdAt: clock.toISOString() },
    store.state,
  );

  // Expenses, recurring plans, income, and payment confirmations
  await store.saveExpense({
    id: 'exp-rec-1',
    profileId: 'default',
    name: 'GA Abo',
    categoryId: 'sys-transport',
    amount: 340,
    type: 'recurring',
    date: '2026-10-01',
    note: 'SBB',
    createdAt: clock.toISOString(),
    updatedAt: clock.toISOString(),
  });
  await store.saveExpense({
    id: 'exp-gym-1',
    profileId: 'default',
    name: 'Probetraining',
    categoryId: 'cat-gym',
    amount: 45.5,
    type: 'regular',
    date: '2026-11-12',
    note: '',
    createdAt: clock.toISOString(),
    updatedAt: clock.toISOString(),
  });
  await store.saveExpense({
    id: 'inc-bonus-1',
    profileId: 'default',
    direction: 'income',
    name: 'Projektbonus',
    categoryId: 'income-cat-bonus',
    amount: 400,
    type: 'one-time',
    date: '2026-11-15',
    note: '',
    createdAt: clock.toISOString(),
    updatedAt: clock.toISOString(),
  });
  await store.confirmPayment('default', '2026-11', 'exp-rec-1', '2026-11-05');
  await store.confirmPayment('default', '2026-11', 'budget:food', '2026-11-06');

  // Second profile isolated data
  await store.saveExpense({
    id: 'exp-second-1',
    profileId: 'second',
    name: 'Kino',
    categoryId: 'cat-second',
    amount: 24,
    type: 'one-time',
    date: '2026-11-10',
    note: '',
    createdAt: clock.toISOString(),
    updatedAt: clock.toISOString(),
  });

  // Trigger rollover to generate 2026-11 snapshot
  clock.setUTCMonth(11); // December 2026
  await store.rollover();
  return store;
}

test('4.8C portability: full backup round-trip preserves nativeUi and stays PWA v4 compatible', async () => {
  const clock = new Date('2026-11-15T12:00:00Z');
  const store = await seedRichStore(clock);
  const raw = await store.backup();
  const envelope = core.buildFullBackupEnvelope(raw, { sourceApp: 'native', exportedAt: clock.toISOString() });

  assert.equal(envelope.version, 4);
  assert.equal(envelope.kind, 'full');
  assert.equal(envelope.format, 'swiss-budget-backup');
  assert.equal(envelope.sourceApp, 'native');

  // PWA decodeBackup accepts the full envelope cleanly and preserves nativeUi.
  const decodedByPwa = core.decodeBackup(envelope, clock);
  assert.equal(decodedByPwa.state.lang, 'ru');
  assert.equal(decodedByPwa.state.theme, 'dark');
  assert.deepEqual(decodedByPwa.state.nativeUi, { appearance: 'system' });
  assert.equal(decodedByPwa.state.profiles.length, 2);
  assert.equal(decodedByPwa.months.length, 2);

  // Absent nativeUi remains undefined (backward compatible with PWA backups).
  const pwaStyle = JSON.parse(JSON.stringify(raw));
  delete pwaStyle.state.nativeUi;
  const decodedPwa = core.decodeBackup(pwaStyle, clock);
  assert.equal(decodedPwa.state.nativeUi, undefined);

  // Inspect with BOM-prefixed JSON string detects no conflicts against empty store.
  const inspectedEmpty = core.inspectBackup('\uFEFF' + JSON.stringify(envelope), null, clock);
  assert.equal(inspectedEmpty.kind, 'full');
  assert.equal(inspectedEmpty.formatVersion, 4);
  assert.equal(inspectedEmpty.migratedFrom, null);
  assert.equal(inspectedEmpty.totals.profiles, 2);
  assert.equal(inspectedEmpty.totals.operations, 3); // Probetraining + Projektbonus + Kino
  assert.equal(inspectedEmpty.totals.recurring, 1);
  assert.equal(inspectedEmpty.totals.payments, 2);
  assert.equal(inspectedEmpty.totals.categories, 3);
  assert.equal(inspectedEmpty.totals.snapshots, 2);
  assert.equal(inspectedEmpty.conflicts.hasConflicts, false);

  // Inspect against same store detects ID conflicts & duplicate risk.
  const inspectedSame = core.inspectBackup(envelope, raw, clock);
  assert.equal(inspectedSame.conflicts.hasConflicts, true);
  assert.equal(inspectedSame.conflicts.idConflicts.length, 2);
  assert.equal(inspectedSame.conflicts.duplicateRisk, true);
});

test('4.8C portability: single-profile export isolates data and remaps all IDs on duplicate as-new import', async () => {
  const clock = new Date('2026-11-15T12:00:00Z');
  const store = await seedRichStore(clock);
  const full = await store.backup();

  const profileBackup = core.buildProfileBackup(full, 'default', {
    sourceApp: 'native',
    exportedAt: clock.toISOString(),
  });
  assert.equal(profileBackup.kind, 'profile');
  assert.equal(profileBackup.version, 1);
  assert.equal(profileBackup.profile.id, 'default');
  assert.ok(profileBackup.expenseData.expenses.every((r) => r.profileId === 'default'));
  assert.ok(profileBackup.expenseData.categories.every((r) => r.profileId === 'default'));
  assert.ok(profileBackup.history.every((h) => h.profileId === 'default'));
  assert.ok(profileBackup.months.every((m) => m.profileId === 'default'));
  assert.deepEqual(profileBackup.preferences.nativeUi, { appearance: 'system' });

  // Re-import the exact same profile into the SAME store as a new copy.
  const inspected = core.inspectBackup(JSON.stringify(profileBackup), full, clock);
  assert.equal(inspected.kind, 'profile');
  assert.equal(inspected.conflicts.idConflicts.length, 1);
  assert.equal(inspected.conflicts.duplicateRisk, true);

  const plan = core.planProfileImport(inspected, full, {
    strategy: 'as-new',
    makeId: makeDeterministicIdGen(),
  });

  assert.notEqual(plan.targetProfileId, 'default');
  assert.notEqual(plan.targetProfileId, 'second');
  assert.equal(plan.profile.name, 'Anna Zürich (Import)');

  // Zero PK collisions across expenses and categories!
  const existingExpIds = new Set(full.expenseData.expenses.map((r) => r.id));
  const existingCatIds = new Set(full.expenseData.categories.map((r) => r.id));
  for (const exp of plan.expenseData.expenses) {
    assert.equal(exp.profileId, plan.targetProfileId);
    assert.equal(existingExpIds.has(exp.id), false, `expense PK collision: ${exp.id}`);
  }
  for (const cat of plan.expenseData.categories) {
    assert.equal(cat.profileId, plan.targetProfileId);
    assert.equal(existingCatIds.has(cat.id), false, `category PK collision: ${cat.id}`);
  }

  // Verify recurring-payment.scheduleId stayed linked to the remapped recurring plan!
  const remappedRec = plan.expenseData.expenses.find((e) => e.type === 'recurring');
  const remappedPay = plan.expenseData.expenses.find(
    (e) => e.type === 'recurring-payment' && !e.scheduleId.startsWith('budget:'),
  );
  assert.equal(remappedPay.scheduleId, remappedRec.id);
  const remappedBudgetPay = plan.expenseData.expenses.find(
    (e) => e.type === 'recurring-payment' && e.scheduleId === 'budget:food',
  );
  assert.ok(remappedBudgetPay);

  // Verify custom category ID links updated everywhere consistently.
  const remappedGymCat = plan.expenseData.categories.find((c) => c.name === 'Fitnessstudio');
  const remappedGymExp = plan.expenseData.expenses.find((e) => e.name === 'Probetraining');
  assert.equal(remappedGymExp.categoryId, remappedGymCat.id);
  assert.equal(plan.profile.custom[0].expenseCategoryId, remappedGymCat.id);
  assert.ok(plan.months[0].recurring.some((r) => r.id === remappedRec.id && r.profileId === plan.targetProfileId));
  // Archived custom category remapped consistently
  const archivedKeys = Object.keys(plan.profile.archivedCategories);
  assert.equal(archivedKeys.length, 1);
  assert.notEqual(archivedKeys[0], 'cat-old');
  assert.deepEqual(Object.keys(plan.profile.retainedCategories), archivedKeys);
});

test('4.8C portability: extract profile from multi-profile full backup & replace safely without touching other profiles', async () => {
  const clock = new Date('2026-11-15T12:00:00Z');
  const store = await seedRichStore(clock);
  const full = await store.backup();
  const inspected = core.inspectBackup(full, full, clock);

  // Replace 'second' using 'default' from full backup — colliding PKs vs 'default' must be remapped!
  const plan = core.planProfileImport(inspected, full, {
    sourceProfileId: 'default',
    strategy: 'replace',
    targetProfileId: 'second',
    makeId: makeDeterministicIdGen(),
  });
  assert.equal(plan.targetProfileId, 'second');
  assert.equal(plan.profile.id, 'second');
  const defaultExpIds = new Set(full.expenseData.expenses.filter((r) => r.profileId === 'default').map((r) => r.id));
  for (const exp of plan.expenseData.expenses) {
    assert.equal(exp.profileId, 'second');
    assert.equal(defaultExpIds.has(exp.id), false);
  }
});

test('4.8C portability: migrates legacy pre-v2, v2, and v3 backups with accurate migratedFrom', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const profile = core.newProfile('default', 'de');
  profile.name = 'Legacy User';

  // Legacy pre-v2 (no version key)
  const legacyPreV2 = {
    lang: 'de',
    theme: 'light',
    model: 'balanced',
    custom: [],
    goal: { name: 'Notgroschen', target: 4000, saved: 500 },
  };
  const iLegacy = core.inspectBackup(legacyPreV2, null, now);
  assert.equal(iLegacy.migratedFrom, 'legacy');
  assert.equal(iLegacy.formatVersion, 4);
  assert.equal(iLegacy.decoded.state.profiles[0].goal.target, 4000);

  // v2 backup (no months snapshots)
  const v2 = {
    version: 2,
    state: {
      lang: 'de',
      theme: 'light',
      onboarded: true,
      activeProfileId: 'default',
      profiles: [profile],
      history: [],
    },
    expenseData: { expenses: [], categories: [] },
  };
  const iV2 = core.inspectBackup(v2, null, now);
  assert.equal(iV2.migratedFrom, 2);
  assert.equal(iV2.decoded.months.length, 0);

  // v3 backup (snapshots, no income direction)
  const v3 = {
    version: 3,
    state: v2.state,
    expenseData: { expenses: [], categories: [] },
    months: [],
    observedMonth: '2026-12',
  };
  const iV3 = core.inspectBackup(v3, null, now);
  assert.equal(iV3.migratedFrom, 3);
  assert.equal(iV3.observedMonth, '2026-12');
});

test('4.8C portability: rejects invalid, corrupt, unsupported, and cross-profile backups with typed BackupError codes', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const expectCode = (fn, code) => {
    assert.throws(fn, (err) => {
      assert.ok(err instanceof core.BackupError, `expected BackupError, got ${err}`);
      assert.equal(err.code, code);
      return true;
    });
  };

  expectCode(() => core.parseBackupJson('   '), 'EMPTY_INPUT');
  expectCode(() => core.parseBackupJson('{bad json'), 'INVALID_JSON');
  expectCode(() => core.inspectBackup('[]', null, now), 'INVALID_STRUCTURE');
  expectCode(() => core.inspectBackup({ version: 99, state: {} }, null, now), 'UNSUPPORTED_VERSION');
  expectCode(() => core.inspectBackup({ kind: 'profile', version: 2, profile: { id: 'p1' } }, null, now), 'UNSUPPORTED_VERSION');

  const validProfile = core.newProfile('p1', 'de');
  const validFull = {
    version: 4,
    state: {
      lang: 'de',
      theme: 'light',
      onboarded: true,
      activeProfileId: 'p1',
      profiles: [validProfile],
      history: [],
    },
    expenseData: { expenses: [], categories: [] },
    months: [],
    observedMonth: '2026-12',
  };

  // Corrupt profile
  expectCode(() => core.inspectBackup({
    ...validFull,
    state: { ...validFull.state, profiles: [{ ...validProfile, canton: 'XX' }] },
  }, null, now), 'CORRUPT_PROFILE');

  // Corrupt category
  expectCode(() => core.inspectBackup({
    ...validFull,
    expenseData: { expenses: [], categories: [{ id: 'c1', profileId: 'p1', name: '  ' }] },
  }, null, now), 'CORRUPT_CATEGORY');

  // Corrupt expense
  expectCode(() => core.inspectBackup({
    ...validFull,
    expenseData: {
      categories: [],
      expenses: [{ id: 'e1', profileId: 'p1', categoryId: 'sys-food', date: '2026-12-01', amount: -5, type: 'regular' }],
    },
  }, null, now), 'CORRUPT_EXPENSE');

  // Duplicate recurring-payment confirmation
  const pay = {
    id: 'pay-1',
    profileId: 'p1',
    categoryId: 'sys-food',
    date: '2026-12-05',
    amount: 100,
    type: 'recurring-payment',
    scheduleId: 'budget:food',
    paymentMonth: '2026-12',
  };
  expectCode(() => core.inspectBackup({
    ...validFull,
    expenseData: {
      categories: [],
      expenses: [pay, { ...pay, id: 'pay-2' }],
    },
  }, null, now), 'DUPLICATE_PAYMENT');

  // Corrupt snapshot (future month)
  expectCode(() => core.inspectBackup({
    ...validFull,
    observedMonth: '2028-01',
  }, null, now), 'CORRUPT_SNAPSHOT');

  // Orphan reference inside single-profile backup (cross-profile leak)
  expectCode(() => core.inspectBackup({
    kind: 'profile',
    version: 1,
    backupVersion: 4,
    observedMonth: '2026-12',
    profile: validProfile,
    history: [],
    expenseData: {
      categories: [],
      expenses: [{ id: 'e-leak', profileId: 'other', categoryId: 'sys-food', date: '2026-12-05', amount: 10, type: 'regular' }],
    },
    months: [],
  }, null, now), 'ORPHAN_REFERENCE');
});
