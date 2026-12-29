import { isIncome } from './months.mjs';
import { BACKUP_VERSION, BackupError, decodeBackup } from './state.mjs';

export const FULL_BACKUP_VERSION = BACKUP_VERSION;
export const FULL_BACKUP_KIND = 'full';
export const FULL_BACKUP_FORMAT = 'swiss-budget-backup';
export const PROFILE_BACKUP_VERSION = 1;
export const PROFILE_BACKUP_KIND = 'profile';
export const PROFILE_BACKUP_FORMAT = 'swiss-budget-profile';

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const jsonClone = (value) =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value));

function defaultIdGenerator(prefix = 'imp') {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

function uniqueId(basePrefix, taken, makeId) {
  let candidate;
  do {
    candidate = makeId(basePrefix);
  } while (taken.has(candidate));
  taken.add(candidate);
  return candidate;
}

function remapCategoryIdPrefix(originalId) {
  if (typeof originalId === 'string' && originalId.startsWith('income-cat-')) {
    return 'income-cat';
  }
  return 'cat';
}

function uniqueProfileName(name, existingProfiles) {
  const trimmed = String(name ?? '').trim() || 'Profil';
  const taken = new Set(existingProfiles.map((p) => String(p.name ?? '').trim().toLowerCase()));
  if (!taken.has(trimmed.toLowerCase())) return trimmed;
  let candidate = `${trimmed} (Import)`;
  let counter = 2;
  while (taken.has(candidate.toLowerCase())) {
    candidate = `${trimmed} (Import ${counter++})`;
  }
  return candidate;
}

export function parseBackupJson(rawText) {
  if (typeof rawText !== 'string') {
    throw new BackupError('INVALID_JSON', 'Backup input must be a JSON string');
  }
  const stripped = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1).trim() : rawText.trim();
  if (!stripped) {
    throw new BackupError('EMPTY_INPUT', 'Backup input is empty');
  }
  try {
    return JSON.parse(stripped);
  } catch (error) {
    throw new BackupError('INVALID_JSON', error?.message || 'Invalid JSON syntax');
  }
}

export function buildFullBackupEnvelope(
  rawBackup,
  { sourceApp = 'native', exportedAt = new Date().toISOString() } = {},
) {
  if (!isObject(rawBackup)) {
    throw new BackupError('INVALID_STRUCTURE', 'Backup payload must be an object');
  }
  const cloned = jsonClone(rawBackup);
  return {
    ...cloned,
    version: FULL_BACKUP_VERSION,
    kind: FULL_BACKUP_KIND,
    format: FULL_BACKUP_FORMAT,
    sourceApp,
    exportedAt,
  };
}

export function buildProfileBackup(
  fullBackup,
  profileId,
  { sourceApp = 'native', exportedAt = new Date().toISOString() } = {},
) {
  if (!isObject(fullBackup) || !isObject(fullBackup.state) || !Array.isArray(fullBackup.state.profiles)) {
    throw new BackupError('INVALID_STRUCTURE', 'Invalid source backup');
  }
  const profile = fullBackup.state.profiles.find((p) => p?.id === profileId);
  if (!profile) {
    throw new BackupError('PROFILE_NOT_FOUND', `Profile not found: ${String(profileId)}`);
  }
  const expenses = (fullBackup.expenseData?.expenses ?? []).filter(
    (row) => row.profileId === profileId,
  );
  const categories = (fullBackup.expenseData?.categories ?? []).filter(
    (row) => row.profileId === profileId,
  );
  const history = (fullBackup.state.history ?? []).filter(
    (row) => row.profileId === profileId,
  );
  const months = (fullBackup.months ?? []).filter(
    (entry) => entry.profileId === profileId,
  );
  const preferences = {
    lang: fullBackup.state.lang === 'ru' ? 'ru' : 'de',
    theme: fullBackup.state.theme === 'dark' ? 'dark' : 'light',
    ...(isObject(fullBackup.state.nativeUi) &&
    ['light', 'dark', 'system'].includes(fullBackup.state.nativeUi.appearance)
      ? { nativeUi: { appearance: fullBackup.state.nativeUi.appearance } }
      : {}),
  };

  return jsonClone({
    kind: PROFILE_BACKUP_KIND,
    format: PROFILE_BACKUP_FORMAT,
    version: PROFILE_BACKUP_VERSION,
    backupVersion: FULL_BACKUP_VERSION,
    exportedAt,
    sourceApp,
    observedMonth: fullBackup.observedMonth,
    preferences,
    profile,
    history,
    expenseData: { expenses, categories },
    months,
  });
}

export function decodeProfileBackup(raw, now = new Date()) {
  if (!isObject(raw)) {
    throw new BackupError('INVALID_STRUCTURE', 'Profile backup must be a JSON object');
  }
  if (raw.kind !== PROFILE_BACKUP_KIND) {
    throw new BackupError('INVALID_STRUCTURE', 'Backup is not a single-profile backup');
  }
  if (raw.version !== PROFILE_BACKUP_VERSION) {
    throw new BackupError(
      'UNSUPPORTED_VERSION',
      `Unsupported profile backup version: ${String(raw.version)}`,
      { foundVersion: raw.version, supportedVersions: [PROFILE_BACKUP_VERSION] },
    );
  }
  if (!isObject(raw.profile) || typeof raw.profile.id !== 'string' || !raw.profile.id.trim()) {
    throw new BackupError('CORRUPT_PROFILE', 'Profile object or id is missing');
  }
  const targetId = raw.profile.id;
  const expenses = raw.expenseData?.expenses;
  const categories = raw.expenseData?.categories;
  const history = raw.history ?? [];
  const months = raw.months ?? [];

  if (!isObject(raw.expenseData) || !Array.isArray(expenses) || !Array.isArray(categories)) {
    throw new BackupError('INVALID_STRUCTURE', 'Profile backup expenseData is invalid');
  }
  if (!Array.isArray(history)) {
    throw new BackupError('INVALID_STRUCTURE', 'Profile backup history must be an array');
  }
  if (!Array.isArray(months)) {
    throw new BackupError('CORRUPT_SNAPSHOT', 'Profile backup months must be an array');
  }

  // Strictly forbid cross-profile record leakage inside a single-profile backup.
  for (const row of [...expenses, ...categories, ...history, ...months]) {
    if (!isObject(row) || row.profileId !== targetId) {
      throw new BackupError(
        'ORPHAN_REFERENCE',
        'Single-profile backup contains record belonging to another profile',
      );
    }
  }

  const prefs = isObject(raw.preferences) ? raw.preferences : {};
  const backupVersion = raw.backupVersion ?? FULL_BACKUP_VERSION;
  const synthetic = {
    version: backupVersion,
    state: {
      lang: prefs.lang === 'ru' ? 'ru' : 'de',
      theme: prefs.theme === 'dark' ? 'dark' : 'light',
      ...(isObject(prefs.nativeUi) &&
      ['light', 'dark', 'system'].includes(prefs.nativeUi.appearance)
        ? { nativeUi: { appearance: prefs.nativeUi.appearance } }
        : {}),
      onboarded: true,
      activeProfileId: targetId,
      profiles: [raw.profile],
      history,
    },
    expenseData: { expenses, categories },
    months,
    observedMonth: raw.observedMonth,
  };

  const decoded = decodeBackup(synthetic, now);
  return {
    kind: PROFILE_BACKUP_KIND,
    version: PROFILE_BACKUP_VERSION,
    sourceVersion: backupVersion,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : null,
    sourceApp: typeof raw.sourceApp === 'string' ? raw.sourceApp : null,
    observedMonth: decoded.observedMonth,
    preferences: {
      lang: decoded.state.lang,
      theme: decoded.state.theme,
      ...(decoded.state.nativeUi ? { nativeUi: decoded.state.nativeUi } : {}),
    },
    profile: decoded.state.profiles[0],
    history: decoded.state.history,
    expenseData: decoded.expenseData,
    months: decoded.months,
  };
}

function summarizeCounts({ expenses = [], categories = [], months = [], history = [] }) {
  let regular = 0;
  let incomes = 0;
  let recurring = 0;
  let payments = 0;
  for (const row of expenses) {
    if (row.type === 'recurring-payment') payments++;
    else if (row.type === 'recurring') recurring++;
    else if (isIncome(row)) incomes++;
    else regular++;
  }
  return {
    operations: regular + incomes,
    expenses: regular,
    incomes,
    recurring,
    payments,
    categories: categories.length,
    snapshots: months.length,
    history: history.length,
  };
}

function buildProfileSummaries(state, expenseData, months) {
  return state.profiles.map((profile) => {
    const pid = profile.id;
    const pExpenses = expenseData.expenses.filter((r) => r.profileId === pid);
    const pCats = expenseData.categories.filter((r) => r.profileId === pid);
    const pMonths = months.filter((m) => m.profileId === pid);
    const pHistory = state.history.filter((h) => h.profileId === pid);
    return {
      id: pid,
      name: profile.name,
      canton: profile.canton,
      model: profile.model,
      payrollEnabled: Boolean(profile.payroll?.enabled),
      counts: summarizeCounts({
        expenses: pExpenses,
        categories: pCats,
        months: pMonths,
        history: pHistory,
      }),
    };
  });
}

function detectConflicts(incomingProfiles, incomingExpenseData, incomingMonths, currentSnapshot) {
  const existingProfiles = currentSnapshot?.state?.profiles ?? [];
  const existingById = new Map(existingProfiles.map((p) => [p.id, p]));
  const existingByName = new Map(
    existingProfiles.map((p) => [String(p.name ?? '').trim().toLowerCase(), p]),
  );
  const existingExpIds = new Set(
    (currentSnapshot?.expenseData?.expenses ?? []).map((r) => r.id),
  );
  const existingSnapKeys = new Set(
    (currentSnapshot?.months ?? []).map((m) => `${m.profileId}\0${m.month}`),
  );

  const idConflicts = [];
  const nameConflicts = [];
  let duplicateRisk = false;

  for (const profile of incomingProfiles) {
    if (existingById.has(profile.id)) {
      idConflicts.push({
        incomingId: profile.id,
        incomingName: profile.name,
        existingId: profile.id,
        existingName: existingById.get(profile.id).name,
      });
      const hasExpOverlap = incomingExpenseData.expenses.some(
        (r) => r.profileId === profile.id && existingExpIds.has(r.id),
      );
      const hasSnapOverlap = incomingMonths.some(
        (m) => m.profileId === profile.id && existingSnapKeys.has(`${m.profileId}\0${m.month}`),
      );
      if (hasExpOverlap || hasSnapOverlap) duplicateRisk = true;
    } else {
      const normalized = String(profile.name ?? '').trim().toLowerCase();
      if (normalized && existingByName.has(normalized)) {
        const match = existingByName.get(normalized);
        nameConflicts.push({
          incomingId: profile.id,
          incomingName: profile.name,
          existingId: match.id,
          existingName: match.name,
        });
      }
    }
  }

  return {
    hasConflicts: idConflicts.length > 0 || nameConflicts.length > 0,
    idConflicts,
    nameConflicts,
    duplicateRisk,
  };
}

export function inspectBackup(rawInput, currentSnapshot = null, now = new Date()) {
  const parsed = typeof rawInput === 'string' ? parseBackupJson(rawInput) : rawInput;
  if (!isObject(parsed)) {
    throw new BackupError('INVALID_STRUCTURE', 'Backup must be a JSON object');
  }

  if (parsed.kind === PROFILE_BACKUP_KIND) {
    const decoded = decodeProfileBackup(parsed, now);
    const syntheticState = {
      lang: decoded.preferences.lang,
      theme: decoded.preferences.theme,
      ...(decoded.preferences.nativeUi ? { nativeUi: decoded.preferences.nativeUi } : {}),
      onboarded: true,
      activeProfileId: decoded.profile.id,
      profiles: [decoded.profile],
      history: decoded.history,
    };
    const profiles = buildProfileSummaries(syntheticState, decoded.expenseData, decoded.months);
    const conflicts = detectConflicts(
      syntheticState.profiles,
      decoded.expenseData,
      decoded.months,
      currentSnapshot,
    );
    return {
      kind: PROFILE_BACKUP_KIND,
      formatVersion: decoded.version,
      migratedFrom:
        decoded.sourceVersion !== FULL_BACKUP_VERSION ? decoded.sourceVersion : null,
      exportedAt: decoded.exportedAt,
      sourceApp: decoded.sourceApp,
      observedMonth: decoded.observedMonth,
      totals: {
        profiles: 1,
        ...profiles[0].counts,
      },
      profiles,
      conflicts,
      decoded,
    };
  }

  const rawVersion = Object.hasOwn(parsed, 'version') ? parsed.version : 'legacy';
  const decoded = decodeBackup(parsed, now);
  const profiles = buildProfileSummaries(decoded.state, decoded.expenseData, decoded.months);
  const conflicts = detectConflicts(
    decoded.state.profiles,
    decoded.expenseData,
    decoded.months,
    currentSnapshot,
  );
  const totals = {
    profiles: decoded.state.profiles.length,
    ...summarizeCounts({
      expenses: decoded.expenseData.expenses,
      categories: decoded.expenseData.categories,
      months: decoded.months,
      history: decoded.state.history,
    }),
  };

  return {
    kind: FULL_BACKUP_KIND,
    formatVersion: FULL_BACKUP_VERSION,
    migratedFrom: rawVersion !== FULL_BACKUP_VERSION ? rawVersion : null,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
    sourceApp:
      typeof parsed.sourceApp === 'string'
        ? parsed.sourceApp
        : rawVersion === 'legacy' || rawVersion < FULL_BACKUP_VERSION
          ? 'pwa'
          : null,
    observedMonth: decoded.observedMonth,
    totals,
    profiles,
    conflicts,
    decoded,
  };
}

function extractBundle(inspected, sourceProfileId) {
  if (inspected.kind === PROFILE_BACKUP_KIND) {
    const d = inspected.decoded;
    return {
      profile: jsonClone(d.profile),
      history: jsonClone(d.history),
      expenses: jsonClone(d.expenseData.expenses),
      categories: jsonClone(d.expenseData.categories),
      months: jsonClone(d.months),
      observedMonth: d.observedMonth,
    };
  }
  const d = inspected.decoded;
  const chosenId = sourceProfileId ?? d.state.activeProfileId ?? d.state.profiles[0]?.id;
  const profile = d.state.profiles.find((p) => p.id === chosenId);
  if (!profile) {
    throw new BackupError('PROFILE_NOT_FOUND', `Profile not found in backup: ${String(chosenId)}`);
  }
  return {
    profile: jsonClone(profile),
    history: jsonClone(d.state.history.filter((r) => r.profileId === chosenId)),
    expenses: jsonClone(d.expenseData.expenses.filter((r) => r.profileId === chosenId)),
    categories: jsonClone(d.expenseData.categories.filter((r) => r.profileId === chosenId)),
    months: jsonClone(d.months.filter((m) => m.profileId === chosenId)),
    observedMonth: d.observedMonth,
  };
}

function remapDictionaryKeys(dict, idMap) {
  if (!isObject(dict)) return {};
  const next = {};
  for (const [key, value] of Object.entries(dict)) {
    next[idMap.get(key) ?? key] = value;
  }
  return next;
}

export function planProfileImport(
  inspected,
  currentSnapshot,
  {
    sourceProfileId,
    strategy = 'as-new',
    targetProfileId = null,
    makeId = defaultIdGenerator,
  } = {},
) {
  if (!['as-new', 'replace'].includes(strategy)) {
    throw new BackupError('INVALID_STRUCTURE', `Invalid import strategy: ${String(strategy)}`);
  }
  const bundle = extractBundle(inspected, sourceProfileId);
  const existingProfiles = currentSnapshot?.state?.profiles ?? [];
  const existingProfileIds = new Set(existingProfiles.map((p) => p.id));

  let resolvedProfileId;
  let resolvedProfileName = bundle.profile.name;

  if (strategy === 'replace') {
    if (!targetProfileId || !existingProfileIds.has(targetProfileId)) {
      throw new BackupError('PROFILE_NOT_FOUND', `Target profile not found: ${String(targetProfileId)}`);
    }
    resolvedProfileId = targetProfileId;
  } else {
    resolvedProfileId = uniqueId('profile', existingProfileIds, makeId);
    resolvedProfileName = uniqueProfileName(bundle.profile.name, existingProfiles);
  }

  // Global PK sets belonging to profiles we MUST NOT collide with.
  const protectedExpenses = (currentSnapshot?.expenseData?.expenses ?? []).filter(
    (row) => strategy === 'as-new' || row.profileId !== resolvedProfileId,
  );
  const protectedCategories = (currentSnapshot?.expenseData?.categories ?? []).filter(
    (row) => strategy === 'as-new' || row.profileId !== resolvedProfileId,
  );
  const takenExpenseIds = new Set(protectedExpenses.map((row) => row.id));
  const takenCategoryIds = new Set(protectedCategories.map((row) => row.id));

  // Also avoid assigning two incoming IDs the same value.
  const categoryIdMap = new Map();
  const collectCategoryToMap = (catId) => {
    if (!catId || categoryIdMap.has(catId)) return;
    if (strategy === 'as-new' || takenCategoryIds.has(catId)) {
      categoryIdMap.set(catId, uniqueId(remapCategoryIdPrefix(catId), takenCategoryIds, makeId));
    } else {
      takenCategoryIds.add(catId);
    }
  };

  for (const cat of bundle.categories) {
    collectCategoryToMap(cat.id);
  }
  for (const entry of bundle.months) {
    for (const cat of entry.categories ?? []) {
      // Only remap IDs that represent custom persisted categories (not sys-* / income-default / budget-*).
      if (
        cat.id &&
        !cat.id.startsWith('sys-') &&
        cat.id !== 'income-default' &&
        !cat.id.startsWith('budget-')
      ) {
        collectCategoryToMap(cat.id);
      }
    }
  }

  const mapCat = (catId) => categoryIdMap.get(catId) ?? catId;

  // Remap expense IDs (including recurring plans referenced by snapshots & payments).
  const expenseIdMap = new Map();
  const collectExpenseToMap = (expId) => {
    if (!expId || expenseIdMap.has(expId)) return;
    if (strategy === 'as-new' || takenExpenseIds.has(expId)) {
      expenseIdMap.set(expId, uniqueId('exp', takenExpenseIds, makeId));
    } else {
      takenExpenseIds.add(expId);
    }
  };

  for (const exp of bundle.expenses) {
    collectExpenseToMap(exp.id);
  }
  for (const entry of bundle.months) {
    for (const rec of entry.recurring ?? []) {
      collectExpenseToMap(rec.id);
    }
  }
  const mapExp = (expId) => expenseIdMap.get(expId) ?? expId;

  // Apply remappings to profile object.
  const profile = {
    ...bundle.profile,
    id: resolvedProfileId,
    name: resolvedProfileName,
    custom: (bundle.profile.custom ?? []).map((row) => ({
      ...row,
      ...(row.expenseCategoryId
        ? { expenseCategoryId: mapCat(row.expenseCategoryId) }
        : {}),
    })),
    archivedCategories: remapDictionaryKeys(bundle.profile.archivedCategories, categoryIdMap),
    retainedCategories: remapDictionaryKeys(bundle.profile.retainedCategories, categoryIdMap),
  };

  // Apply remappings to categories, expenses, history, and monthly snapshots.
  const categories = bundle.categories.map((cat) => ({
    ...cat,
    id: mapCat(cat.id),
    profileId: resolvedProfileId,
  }));

  const expenses = bundle.expenses.map((exp) => ({
    ...exp,
    id: mapExp(exp.id),
    profileId: resolvedProfileId,
    categoryId: mapCat(exp.categoryId),
    ...(exp.type === 'recurring-payment' &&
    typeof exp.scheduleId === 'string' &&
    !exp.scheduleId.startsWith('budget:')
      ? { scheduleId: mapExp(exp.scheduleId) }
      : {}),
  }));

  const history = bundle.history.map((row) => ({
    ...row,
    profileId: resolvedProfileId,
  }));

  const months = bundle.months.map((entry) => ({
    ...entry,
    profileId: resolvedProfileId,
    ...(Array.isArray(entry.budget)
      ? {
          budget: entry.budget.map((row) => ({
            ...row,
            ...(row.categoryId ? { categoryId: mapCat(row.categoryId) } : {}),
          })),
        }
      : {}),
    recurring: (entry.recurring ?? []).map((rec) => ({
      ...rec,
      id: mapExp(rec.id),
      profileId: resolvedProfileId,
      categoryId: mapCat(rec.categoryId),
    })),
    categories: (entry.categories ?? []).map((cat) => ({
      ...cat,
      id: mapCat(cat.id),
      profileId: resolvedProfileId,
    })),
  }));

  return {
    strategy,
    targetProfileId: resolvedProfileId,
    profile,
    history,
    expenseData: { expenses, categories },
    months,
    observedMonth: bundle.observedMonth,
  };
}
