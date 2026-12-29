import {
  BASE,
  MAX_CHF,
  MODELS,
  safeNum,
  validDate,
  validMonth,
} from './finance.mjs';

import { payrollKeys, zurichDate } from './months.mjs';
import {
  CANTONS,
  YEARS,
  RESERVE_ID,
  validPayrollYear,
  validPayrollSnapshot,
} from './payroll.mjs';

export const BACKUP_VERSION = 4;
export const LEGACY_KEY = 'sbo_v2';
export const SUPPORTED_LANGS = Object.freeze(['de', 'fr', 'it', 'en', 'ru']);
export const DEFAULT_LANG = 'de';

export const DEFAULT_PROFILE_NAMES = Object.freeze({
  de: 'Mein Profil',
  fr: 'Mon profil',
  it: 'Il mio profilo',
  en: 'My Profile',
  ru: 'Мой профиль',
});

export const DEFAULT_GOAL_NAMES = Object.freeze({
  de: 'Notgroschen',
  fr: 'Fonds d’urgence',
  it: 'Fondo di emergenza',
  en: 'Emergency fund',
  ru: 'Финансовая подушка',
});

export const RECOVERED_PROFILE_NAMES = Object.freeze({
  de: 'Wiederhergestelltes Profil',
  fr: 'Profil récupéré',
  it: 'Profilo ripristinato',
  en: 'Recovered Profile',
  ru: 'Восстановленный профиль',
});

export function normalizeLang(lang) {
  if (typeof lang !== 'string') return DEFAULT_LANG;
  const code = lang.trim().toLowerCase().slice(0, 2);
  return SUPPORTED_LANGS.includes(code) ? code : DEFAULT_LANG;
}

const defaults = {
  age: 19,
  permit: 'S',
  family: 'single',
  church: 'no',
  region: '2',
  taxRate: 4.5,
  socialRate: 6.4,
  bvg: 0,
  otherDeduct: 0,
  nbuRate: 0,
  municipality: 'Thun',
  rent: 420,
  health: 130,
  householdSize: 5,
  serafeAnnual: 335,
  workHours: 42,
  taxTariff: 'A0N',
  children: 0,
  canton: 'BE',
  model: 'balanced',
  gross: 970,
  payments: 12,
  salaryMode: 'gross',
  netInput: 0,
};

const choices = {
  permit: ['S', 'B', 'C', 'other'],
  family: ['single', 'married', 'children'],
  church: ['no', 'yes'],
  region: ['2'],
  canton: CANTONS,
  taxTariff: ['A0N', 'A0Y', 'other'],
  model: Object.keys(MODELS),
  salaryMode: ['gross', 'net'],
  payments: [12, 13],
};

export const limits = {
  age: [16, 100],
  householdSize: [1, 1000],
  socialRate: [0, 20],
  taxRate: [0, 30],
  nbuRate: [0, 10],
  workHours: [0, 80],
};

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value, fallback = '') =>
  typeof value === 'string' ? value : fallback;
const id = (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= 512;
const sortTime = (x) => x.updatedAt || x.createdAt;
export class BackupError extends Error {
  constructor(code, message = code, meta = {}) {
    super(message);
    this.name = 'BackupError';
    this.code = code;
    this.meta = meta;
  }
}

const requireData = (value, code = 'INVALID_STRUCTURE', message = 'Invalid backup', meta) => {
  if (!value) throw new BackupError(code, message, meta);
};
const finiteMoney = (value) =>
  typeof value === 'number' && value >= 0 && value <= MAX_CHF;

export function profileNumber(key, value) {
  const [min, max] = limits[key] ?? [0, MAX_CHF];
  return Math.min(max, Math.max(min, safeNum(value)));
}

export function newProfile(profileId = 'default', lang = DEFAULT_LANG) {
  const safeLang = normalizeLang(lang);
  return {
    ...defaults,
    id: profileId,
    name: DEFAULT_PROFILE_NAMES[safeLang],
    goal: {
      name: DEFAULT_GOAL_NAMES[safeLang],
      target: 5000,
      saved: 300,
    },
    custom: [],
    amounts: {},
    categoryNames: {},
    archivedCategories: {},
    retainedCategories: {},
  };
}

export function newState() {
  return {
    lang: 'de',
    theme: 'light',
    onboarded: false,
    activeProfileId: 'default',
    profiles: [newProfile()],
    history: [],
  };
}

function normalizedProfile(input, profileId, lang, strict) {
  const profile = newProfile(profileId, lang);
  for (const [key, fallback] of Object.entries(defaults)) {
    if (choices[key]) {
      const value = key === 'payments' ? Number(input[key]) : input[key];
      if (strict) requireData(choices[key].includes(value), 'CORRUPT_PROFILE', `Invalid profile field: ${key}`);
      if (choices[key].includes(value)) profile[key] = value;
    } else if (typeof fallback === 'number') {
      if (strict)
        requireData(
          finiteMoney(input[key]) &&
            profileNumber(key, input[key]) === input[key],
          'CORRUPT_PROFILE',
          `Invalid numeric profile field: ${key}`,
        );
      if (input[key] !== undefined && input[key] !== null)
        profile[key] = profileNumber(key, input[key]);
    } else {
      if (strict) requireData(typeof input[key] === 'string', 'CORRUPT_PROFILE', `Invalid text profile field: ${key}`);
      profile[key] = text(input[key], fallback);
    }
  }
  if (strict)
    requireData(
      typeof input.name === 'string' &&
        isObject(input.goal) &&
        finiteMoney(input.goal.target) &&
        finiteMoney(input.goal.saved) &&
        typeof input.goal.name === 'string' &&
        Array.isArray(input.custom) &&
        isObject(input.amounts) &&
        isObject(input.categoryNames),
      'CORRUPT_PROFILE',
      'Invalid profile metadata or goal',
    );
  profile.name = text(input.name, profile.name);
  if (isObject(input.goal)) {
    profile.goal = {
      name: text(input.goal.name, profile.goal.name),
      target: safeNum(input.goal.target ?? profile.goal.target),
      saved: safeNum(input.goal.saved ?? profile.goal.saved),
    };
  }
  const rowIds = new Set(BASE.map((row) => row.id));
  for (const row of Array.isArray(input.custom) ? input.custom : []) {
    const valid =
      isObject(row) &&
      id(row.id) &&
      row.id !== RESERVE_ID &&
      !rowIds.has(row.id) &&
      typeof row.name === 'string';
    if (strict)
      requireData(
        valid &&
          finiteMoney(row.base) &&
          (row.expenseCategoryId === undefined || id(row.expenseCategoryId)),
        'CORRUPT_PROFILE',
        'Invalid custom budget row',
      );
    if (!valid) continue;
    profile.custom.push({
      id: row.id,
      name: row.name,
      base: safeNum(row.base),
      type: 'custom',
      ...(id(row.expenseCategoryId)
        ? { expenseCategoryId: row.expenseCategoryId }
        : {}),
    });
    rowIds.add(row.id);
  }
  if (isObject(input.amounts))
    profile.amounts = Object.fromEntries(
      Object.entries(input.amounts)
        .filter(([key, value]) => {
          if (strict) requireData(rowIds.has(key) && finiteMoney(value), 'CORRUPT_PROFILE', 'Invalid budget amount');
          return rowIds.has(key);
        })
        .map(([key, value]) => [key, safeNum(value)]),
    );
  if (isObject(input.categoryNames))
    profile.categoryNames = Object.fromEntries(
      Object.entries(input.categoryNames).filter(([key, value]) => {
        if (strict) requireData(rowIds.has(key) && typeof value === 'string', 'CORRUPT_PROFILE', 'Invalid category label');
        return rowIds.has(key) && typeof value === 'string';
      }),
    );
  for (const field of ['archivedCategories', 'retainedCategories']) {
    if (input[field] === undefined) continue;
    if (strict) requireData(isObject(input[field]), 'CORRUPT_PROFILE', `Invalid ${field}`);
    if (isObject(input[field]))
      profile[field] = Object.fromEntries(
        Object.entries(input[field]).filter(([key, value]) => {
          const valid = id(key) && typeof value === 'string';
          if (strict) requireData(valid, 'CORRUPT_PROFILE', `Invalid entry in ${field}`);
          return valid;
        }),
      );
  }
  if (isObject(input.dashboard)) {
    const list = (value) =>
      Array.isArray(value) ? [...new Set(value.filter(id))] : [];
    profile.dashboard = {
      order: list(input.dashboard.order),
      hidden: list(input.dashboard.hidden),
    };
  }
  if (input.payroll !== undefined) {
    const valid =
      isObject(input.payroll) &&
      typeof input.payroll.enabled === 'boolean' &&
      isObject(input.payroll.years) &&
      Object.entries(input.payroll.years).every(
        ([year, value]) =>
          YEARS.includes(Number(year)) &&
          String(Number(year)) === year &&
          validPayrollYear(value, Number(year)),
      );
    if (strict) requireData(valid, 'CORRUPT_PROFILE', 'Invalid payroll configuration');
    if (valid) profile.payroll = structuredClone(input.payroll);
  }
  return profile;
}

function legacyBudgetRow(profile, categoryId) {
  const links = {
    'sys-food': 'food',
    'sys-restaurants': 'restaurants',
    'sys-transport': 'transport',
    'sys-subscriptions': 'subscriptions',
  };
  if (Object.hasOwn(links, categoryId)) return links[categoryId];
  return profile.custom.find((row) => row.expenseCategoryId === categoryId)?.id;
}

function removeLegacyMirrors(profile, expenses) {
  const latest = new Map();
  for (const entry of expenses) {
    const row = legacyBudgetRow(profile, entry.categoryId);
    const old = latest.get(row);
    if (row && (!old || sortTime(entry) >= sortTime(old)))
      latest.set(row, entry);
  }
  for (const [row, entry] of latest) {
    if (profile.amounts[row] === entry.amount) profile.amounts[row] = 0;
  }
}

function normalizeState(raw, expenseData, strict) {
  const state = newState();
  if (strict)
    requireData(
      isObject(raw) &&
        SUPPORTED_LANGS.includes(raw.lang) &&
        ['light', 'dark'].includes(raw.theme) &&
        typeof raw.onboarded === 'boolean' &&
        Array.isArray(raw.profiles) &&
        raw.profiles.length &&
        Array.isArray(raw.history) &&
        id(raw.activeProfileId),
      'INVALID_STRUCTURE',
      'Invalid application state',
    );
  if (!isObject(raw)) raw = {};
  state.lang = normalizeLang(raw.lang);
  state.theme = raw.theme === 'dark' ? 'dark' : 'light';
  state.onboarded = raw.onboarded === true;
  if (isObject(raw.nativeUi) && ['light', 'dark', 'system'].includes(raw.nativeUi.appearance)) {
    state.nativeUi = { appearance: raw.nativeUi.appearance };
  }
  const sources = Array.isArray(raw.profiles) ? raw.profiles : [];
  const profileIds = new Set();
  let activeId = raw.activeProfileId;
  if (!strict && !sources.some((p) => p?.id === activeId))
    activeId = sources[0]?.id ?? 'default';
  const recurringByProfile = new Map();
  if (!strict) {
    for (const expense of expenseData.expenses) {
      if (expense.type !== 'recurring') continue;
      if (!recurringByProfile.has(expense.profileId))
        recurringByProfile.set(expense.profileId, []);
      recurringByProfile.get(expense.profileId).push(expense);
    }
  }
  state.profiles = [];
  for (const source of sources.length ? sources : [{ id: activeId }]) {
    const valid =
      isObject(source) && id(source.id) && !profileIds.has(source.id);
    if (strict) requireData(valid, 'CORRUPT_PROFILE', 'Duplicate or invalid profile id');
    if (!valid) continue;
    // The last active legacy profile owns the global budget, salary and goal.
    const data =
      !strict && source.id === activeId
        ? { ...source, ...raw, name: raw.profileName ?? source.name }
        : source;
    const profile = normalizedProfile(data, source.id, state.lang, strict);
    if (!strict)
      removeLegacyMirrors(profile, recurringByProfile.get(profile.id) ?? []);
    state.profiles.push(profile);
    profileIds.add(profile.id);
  }
  if (!state.profiles.length) {
    state.profiles.push(newProfile());
    profileIds.add('default');
  }

  const history = new Map();
  for (const row of Array.isArray(raw.history) ? raw.history : []) {
    const profileId = row?.profileId ?? 'default';
    const valid = isObject(row) && id(profileId) && validMonth(row.month);
    if (strict)
      requireData(
        valid && finiteMoney(row.actual) && typeof row.note === 'string',
        'INVALID_STRUCTURE',
        'Invalid savings history entry',
      );
    if (valid)
      history.set(JSON.stringify([profileId, row.month]), {
        profileId,
        month: row.month,
        actual: safeNum(row.actual),
        note: text(row.note),
      });
  }
  state.history = [...history.values()];
  for (const { profileId } of [
    ...expenseData.categories,
    ...expenseData.expenses,
    ...state.history,
  ]) {
    if (profileIds.has(profileId)) continue;
    if (strict) requireData(false, 'ORPHAN_REFERENCE', `Record references missing profile: ${profileId}`);
    // Older builds could leave records behind after deleting a profile or clearing localStorage.
    const recovered = newProfile(profileId, state.lang);
    recovered.name = RECOVERED_PROFILE_NAMES[state.lang];
    state.profiles.push(recovered);
    profileIds.add(profileId);
  }
  if (strict) requireData(profileIds.has(activeId), 'ORPHAN_REFERENCE', 'activeProfileId not found in profiles');
  state.activeProfileId = profileIds.has(activeId)
    ? activeId
    : state.profiles[0].id;
  return state;
}

export function migrateLegacy(raw, expenseData) {
  return normalizeState(raw, expenseData, false);
}

export function decodeBackup(backup, now = new Date()) {
  requireData(isObject(backup), 'INVALID_STRUCTURE', 'Backup must be a JSON object');
  const strict = Object.hasOwn(backup, 'version');
  const hasSnapshots = [3, BACKUP_VERSION].includes(backup.version);
  const validDirection = (row) => row.direction === undefined || row.direction === 'expense' ||
    (backup.version === BACKUP_VERSION && row.direction === 'income' && !(typeof row.scheduleId === 'string' && row.scheduleId.startsWith('budget:')));
  if (strict) {
    requireData(
      [2, 3, BACKUP_VERSION].includes(backup.version),
      'UNSUPPORTED_VERSION',
      `Unsupported backup version: ${String(backup.version)}`,
      { foundVersion: backup.version, supportedVersions: [2, 3, BACKUP_VERSION] },
    );
    requireData(isObject(backup.state), 'INVALID_STRUCTURE', 'Backup state must be an object');
  } else {
    const raw = backup.state ?? backup;
    requireData(
      isObject(raw) &&
        Object.hasOwn(MODELS, raw.model) &&
        Array.isArray(raw.custom) &&
        isObject(raw.goal),
      'INVALID_STRUCTURE',
      'Unrecognized legacy backup format',
    );
  }
  const data = backup.expenseData ?? { expenses: [], categories: [] };
  requireData(
    (!strict || isObject(backup.expenseData)) &&
      isObject(data) &&
      Array.isArray(data.expenses) &&
      Array.isArray(data.categories),
    'INVALID_STRUCTURE',
    'Invalid expenseData container',
  );

  const clean = (rows, validate, convert, code) => {
    const ids = new Set();
    return rows.map((row) => {
      requireData(
        isObject(row) &&
          id(row.id) &&
          id(row.profileId) &&
          !ids.has(row.id) &&
          validate(row),
        code,
        `Invalid or duplicate record in ${code}`,
      );
      ids.add(row.id);
      return convert(row);
    });
  };
  const categories = clean(
    data.categories,
    (x) => typeof x.name === 'string' && x.name.trim(),
    (x) => ({
      id: x.id,
      profileId: x.profileId,
      name: x.name,
      createdAt: text(x.createdAt),
    }),
    'CORRUPT_CATEGORY',
  );
  const expenses = clean(
    data.expenses,
    (x) => {
      return (
        validDirection(x) &&
        validDate(x.date) &&
        id(x.categoryId) &&
        finiteMoney(strict ? x.amount : Number(x.amount)) &&
        Number(x.amount) > 0 &&
        (['regular', 'recurring', 'one-time'].includes(x.type ?? 'regular') ||
          (hasSnapshots &&
            x.type === 'recurring-payment' &&
            id(x.scheduleId) &&
            validMonth(x.paymentMonth) &&
            x.date.startsWith(x.paymentMonth + '-')))
      );
    },
    (x) => ({
      id: x.id,
      profileId: x.profileId,
      date: x.date,
      categoryId: x.categoryId,
      amount: Number(x.amount),
      ...(x.direction === 'income' ? { direction: x.direction } : {}),
      ...(typeof x.name === 'string' ? { name: x.name } : {}),
      ...(x.type === 'recurring-payment'
        ? { scheduleId: x.scheduleId, paymentMonth: x.paymentMonth }
        : {}),
      note: text(x.note),
      type: x.type ?? 'regular',
      createdAt: text(x.createdAt),
      updatedAt: text(x.updatedAt),
    }),
    'CORRUPT_EXPENSE',
  );
  const expenseData = { expenses, categories };
  const state = normalizeState(backup.state ?? backup, expenseData, strict);
  const currentMonth = zurichDate(now).slice(0, 7);
  const observedMonth =
    hasSnapshots
      ? backup.observedMonth
      : currentMonth;
  requireData(
    validMonth(observedMonth) && observedMonth <= currentMonth,
    'CORRUPT_SNAPSHOT',
    'Invalid or future observedMonth',
  );
  const months = hasSnapshots ? backup.months : [];
  requireData(Array.isArray(months), 'CORRUPT_SNAPSHOT', 'Backup months must be an array');
  const monthKeys = new Set();
  const profileIds = new Set(state.profiles.map((profile) => profile.id));
  const moneyInCents = (amount) =>
    Number.isSafeInteger(amount) && amount >= 0 && amount <= MAX_CHF * 100;
  const uniqueRows = (rows, validate) => {
    if (!Array.isArray(rows)) return false;
    const ids = new Set();
    return rows.every((row) => {
      if (!isObject(row) || !id(row.id) || ids.has(row.id) || !validate(row))
        return false;
      ids.add(row.id);
      return true;
    });
  };
  for (const entry of months) {
    requireData(
      isObject(entry) &&
        profileIds.has(entry.profileId) &&
        validMonth(entry.month) &&
        entry.month < observedMonth &&
        (entry.carriedFrom === null ||
          (validMonth(entry.carriedFrom) && entry.carriedFrom < entry.month)) &&
        (entry.standardSerafe === undefined ||
          (typeof entry.standardSerafe === 'boolean' &&
            (!entry.standardSerafe ||
              (Array.isArray(entry.budget) &&
                entry.budget.some((row) => row?.id === 'serafe'))))) &&
        (entry.goal === undefined ||
          (isObject(entry.goal) &&
            typeof entry.goal.name === 'string' &&
            finiteMoney(entry.goal.saved) &&
            finiteMoney(entry.goal.target))) &&
        isObject(entry.payroll) &&
        (entry.payrollDetails === undefined ||
          validPayrollSnapshot(entry.payrollDetails)) &&
        (entry.payrollCarried === undefined ||
          typeof entry.payrollCarried === 'boolean') &&
        payrollKeys.every(
          (key) =>
            entry.payroll[key] === null ||
            moneyInCents(entry.payroll[key]) ||
            (key === 'net' &&
              entry.payrollDetails &&
              Number.isSafeInteger(entry.payroll.net) &&
              entry.payroll.net < 0),
        ) &&
        (entry.budget === null ||
          uniqueRows(
            entry.budget,
            (row) =>
              (row.categoryId === undefined || id(row.categoryId)) &&
              typeof row.name === 'string' &&
              moneyInCents(row.amount),
          )) &&
        uniqueRows(
          entry.recurring,
          (row) =>
            validDirection(row) &&
            row.type === 'recurring' &&
            row.profileId === entry.profileId &&
            id(row.categoryId) &&
            validDate(row.date) &&
            row.date.slice(0, 7) <= entry.month &&
            finiteMoney(row.amount) &&
            row.amount > 0,
        ) &&
        uniqueRows(
          entry.categories,
          (row) =>
            row.profileId === entry.profileId && typeof row.name === 'string',
        ),
      'CORRUPT_SNAPSHOT',
      'Invalid monthly snapshot entry',
    );
    const key = JSON.stringify([entry.profileId, entry.month]);
    requireData(!monthKeys.has(key), 'CORRUPT_SNAPSHOT', 'Duplicate monthly snapshot key');
    monthKeys.add(key);
  }
  const payments = expenses.filter((row) => row.type === 'recurring-payment');
  requireData(
    new Set(
      payments.map((row) =>
        JSON.stringify([row.profileId, row.scheduleId, row.paymentMonth]),
      ),
    ).size === payments.length,
    'DUPLICATE_PAYMENT',
    'Duplicate recurring payment confirmation in backup',
  );
  return { state, expenseData, months, observedMonth };
}
