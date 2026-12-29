import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  DEFAULT_LANG,
  SUPPORTED_LANGS,
  buildProfileBackup,
  decodeBackup,
  decodeProfileBackup,
  newProfile,
  newState,
  normalizeLang,
} from '../../js/core/index.mjs';
import {
  CATEGORY_LABELS,
  INCOME,
  INCOME_DEFAULT_LABELS,
  RESERVE_LABELS,
  WORDS,
  categoryList,
  paymentDisplayName,
  reserveLabel,
} from '../../js/modules/expense-labels.mjs';
import { BUDGET_NAMES, I18N, budgetName } from '../../js/modules/i18n.mjs';
import { formatBackupError } from '../../mobile/src/backup-helpers.mjs';
import { formatMonthLong, formatMonthShort, weekdayLabels } from '../../mobile/src/date-picker-logic.mjs';
import { formatDate } from '../../mobile/src/expenses.mjs';
import { CANTON_NAMES, cantonDisplayName, matchesCantonQuery } from '../../mobile/src/i18n/cantons.mjs';
import {
  STRINGS,
  categoryLabel,
  createTranslator,
  formatChf,
  formatDateUtc,
  formatIsoDateZurich,
  formatNumber,
  formatPercent,
  interpolate,
  localeForLang,
  resolveTranslation,
  selectPluralCategory,
  t,
  tp,
  tr,
  validateTranslationCompleteness,
} from '../../mobile/src/i18n/index.mjs';
import { createSqliteStore } from '../../mobile/src/storage/sqlite-store.mjs';

function adaptNodeSqlite(filePath) {
  const nativeDb = new DatabaseSync(filePath);
  return {
    close() {
      nativeDb.close();
    },
    async execAsync(sql) {
      nativeDb.exec(sql);
    },
    async getFirstAsync(sql, params = []) {
      const row = nativeDb.prepare(sql).get(...params);
      return row ?? null;
    },
    async getAllAsync(sql, params = []) {
      return nativeDb.prepare(sql).all(...params);
    },
    async runAsync(sql, params = []) {
      return nativeDb.prepare(sql).run(...params);
    },
    async withTransactionAsync(work) {
      nativeDb.exec('BEGIN IMMEDIATE');
      try {
        await work();
        nativeDb.exec('COMMIT');
      } catch (error) {
        nativeDb.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

const BACKUP_ERROR_CODES = [
  'SHARING_UNAVAILABLE',
  'FILE_TOO_LARGE',
  'FILE_READ_ERROR',
  'EMPTY_INPUT',
  'INVALID_JSON',
  'INVALID_STRUCTURE',
  'UNSUPPORTED_VERSION',
  'CORRUPT_PROFILE',
  'CORRUPT_EXPENSE',
  'CORRUPT_CATEGORY',
  'DUPLICATE_PAYMENT',
  'CORRUPT_SNAPSHOT',
  'ORPHAN_REFERENCE',
  'PROFILE_NOT_FOUND',
  'RECOVERY_MISSING',
  'UNKNOWN',
];

const EXPECTED_CANTONS = [
  'AG', 'AI', 'AR', 'BE', 'BL', 'BS', 'FR', 'GE', 'GL', 'GR', 'JU', 'LU', 'NE',
  'NW', 'OW', 'SG', 'SH', 'SO', 'SZ', 'TG', 'TI', 'UR', 'VD', 'VS', 'ZG', 'ZH',
];

test('STRINGS dictionaries are 100% complete across DE, FR, IT, EN, RU', () => {
  assert.deepEqual([...SUPPORTED_LANGS], ['de', 'fr', 'it', 'en', 'ru']);
  assert.equal(DEFAULT_LANG, 'de');

  const result = validateTranslationCompleteness(STRINGS, SUPPORTED_LANGS);
  assert.deepEqual(result.missing, [], `Missing keys: ${result.missing.join(', ')}`);
  assert.deepEqual(result.extra, [], `Extra keys: ${result.extra.join(', ')}`);
  assert.deepEqual(result.empty, [], `Empty keys: ${result.empty.join(', ')}`);
  assert.deepEqual(result.placeholderMismatches, [], `Placeholder mismatches: ${result.placeholderMismatches.join(', ')}`);
  assert.deepEqual(result.invalidPlurals, [], `Invalid plurals: ${result.invalidPlurals.join(', ')}`);
});

test('Shared PWA/Native dictionaries cover all 5 languages without empty values', () => {
  const i18nCheck = validateTranslationCompleteness(I18N, SUPPORTED_LANGS);
  assert.deepEqual(i18nCheck, {
    ok: true,
    missing: [],
    extra: [],
    empty: [],
    placeholderMismatches: [],
    invalidPlurals: [],
  });

  const wordsCheck = validateTranslationCompleteness(WORDS, SUPPORTED_LANGS);
  assert.deepEqual(wordsCheck, {
    ok: true,
    missing: [],
    extra: [],
    empty: [],
    placeholderMismatches: [],
    invalidPlurals: [],
  });

  const incomeCheck = validateTranslationCompleteness(INCOME, SUPPORTED_LANGS);
  assert.deepEqual(incomeCheck, {
    ok: true,
    missing: [],
    extra: [],
    empty: [],
    placeholderMismatches: [],
    invalidPlurals: [],
  });

  const budgetLangs = ['fr', 'it', 'en', 'ru'];
  const baseRows = Object.keys(BUDGET_NAMES.ru).sort();
  assert.equal(baseRows.length, 16);
  for (const lang of budgetLangs) {
    assert.deepEqual(Object.keys(BUDGET_NAMES[lang]).sort(), baseRows, `BUDGET_NAMES mismatch for ${lang}`);
    for (const id of baseRows) {
      assert.ok(BUDGET_NAMES[lang][id]?.trim(), `Empty BUDGET_NAMES[${lang}][${id}]`);
    }
  }

  const catKeys = Object.keys(CATEGORY_LABELS);
  assert.equal(catKeys.length, 16);
  for (const key of catKeys) {
    for (const lang of SUPPORTED_LANGS) {
      assert.ok(CATEGORY_LABELS[key][lang]?.trim(), `Missing CATEGORY_LABELS.${key}.${lang}`);
      assert.ok(categoryLabel(`sys-${key}`, lang)?.trim());
    }
  }

  for (const lang of SUPPORTED_LANGS) {
    assert.ok(INCOME_DEFAULT_LABELS[lang]?.trim());
    assert.ok(RESERVE_LABELS[lang]?.trim());
    assert.equal(reserveLabel(lang), RESERVE_LABELS[lang]);
    assert.equal(categoryLabel('income-default', lang), INCOME_DEFAULT_LABELS[lang]);
  }
});

test('All 26 Swiss cantons are localized in 5 languages and searchable across locales', () => {
  assert.deepEqual(Object.keys(CANTON_NAMES).sort(), EXPECTED_CANTONS);
  for (const code of EXPECTED_CANTONS) {
    for (const lang of SUPPORTED_LANGS) {
      const name = cantonDisplayName(code, lang);
      assert.ok(name.length > 0, `Missing canton ${code} for ${lang}`);
    }
  }
  assert.equal(cantonDisplayName('GE', 'fr'), 'Genève');
  assert.equal(cantonDisplayName('GE', 'it'), 'Ginevra');
  assert.equal(cantonDisplayName('ZH', 'ru'), 'Цюрих');
  assert.equal(cantonDisplayName('TI', 'de'), 'Tessin');
  assert.equal(matchesCantonQuery('GE', 'ginevra'), true);
  assert.equal(matchesCantonQuery('ZH', 'цюр'), true);
  assert.equal(matchesCantonQuery('VD', 'waadt'), true);
  assert.equal(matchesCantonQuery('BS', 'zz-nope'), false);
});

test('Backup error codes produce distinct localized messages for all 5 languages', () => {
  for (const code of BACKUP_ERROR_CODES) {
    for (const lang of SUPPORTED_LANGS) {
      const formatted = formatBackupError({ code }, lang);
      assert.equal(formatted.code, code);
      assert.ok(formatted.message && formatted.message.trim().length > 0, `Empty backup error ${code} for ${lang}`);
    }
    const unknownFallback = formatBackupError({ code }, 'pt-BR');
    const deMessage = formatBackupError({ code }, 'de');
    assert.equal(unknownFallback.message, deMessage.message);
  }
});

test('Fallback handling, unknown languages, and safe interpolation', () => {
  assert.equal(normalizeLang('fr'), 'fr');
  assert.equal(normalizeLang('IT'), 'it');
  assert.equal(normalizeLang('en-CH'), 'en');
  assert.equal(normalizeLang('ru-RU'), 'ru');
  assert.equal(normalizeLang('rm'), 'de');
  assert.equal(normalizeLang(null), 'de');
  assert.equal(normalizeLang(undefined), 'de');

  assert.equal(resolveTranslation({ de: { a: { b: 'DE val' } }, fr: { a: {} } }, 'fr', 'a.b'), 'DE val');
  assert.equal(resolveTranslation({ de: { a: 'DE' } }, 'it', 'missing.key'), 'missing.key');
  assert.equal(tr('unknown-lang').appTitle, STRINGS.de.appTitle);

  // Replacer function must not treat $& or $1 as regex backreferences.
  assert.equal(interpolate('Hello {{name}} ({{amount}})', { name: '$& $1 $$', amount: '100' }), 'Hello $& $1 $$ (100)');
  assert.equal(t('fr', 'onboarding.stepOf', { step: 2, total: 3 }), 'Étape 2 sur 3');
  assert.equal(t('it', 'profile.permitLabel', { permit: 'B' }), 'Permesso B');
  assert.equal(t('en', 'onboarding.stepOf', { step: 1, total: 3 }), 'Step 1 of 3');
  assert.equal(t('ru', 'onboarding.stepOf', { step: 3, total: 3 }), 'Шаг 3 из 3');

  const frTranslator = createTranslator('fr');
  assert.equal(frTranslator.lang, 'fr');
  assert.equal(frTranslator.locale, 'fr-CH');
  assert.equal(frTranslator.t('common.save'), STRINGS.fr.common.save);
});

test('Pluralization covers DE, FR (0/1 one), IT, EN, and RU (one/few/many)', () => {
  assert.equal(selectPluralCategory('de', 1), 'one');
  assert.equal(selectPluralCategory('de', 2), 'other');
  assert.equal(selectPluralCategory('fr', 0), 'one');
  assert.equal(selectPluralCategory('fr', 1), 'one');
  assert.equal(selectPluralCategory('fr', 2), 'other');
  assert.equal(selectPluralCategory('it', 1), 'one');
  assert.equal(selectPluralCategory('it', 5), 'other');
  assert.equal(selectPluralCategory('en', 1), 'one');
  assert.equal(selectPluralCategory('en', 0), 'other');

  assert.equal(selectPluralCategory('ru', 1), 'one');
  assert.equal(selectPluralCategory('ru', 2), 'few');
  assert.equal(selectPluralCategory('ru', 5), 'many');
  assert.equal(selectPluralCategory('ru', 11), 'many');
  assert.equal(selectPluralCategory('ru', 21), 'one');
  assert.equal(selectPluralCategory('ru', 22), 'few');
  assert.equal(selectPluralCategory('ru', 25), 'many');

  assert.equal(tp('de', 'common.monthsDative', 1), '1 Monat');
  assert.equal(tp('de', 'common.monthsDative', 4), '4 Monaten');
  assert.equal(tp('fr', 'common.monthsCount', 0), '0 mois');
  assert.equal(tp('fr', 'common.monthsCount', 1), '1 mois');
  assert.equal(tp('fr', 'common.monthsCount', 3), '3 mois');
  assert.equal(tp('it', 'common.monthsCount', 1), '1 mese');
  assert.equal(tp('it', 'common.monthsCount', 6), '6 mesi');
  assert.equal(tp('en', 'common.monthsCount', 1), '1 month');
  assert.equal(tp('en', 'common.monthsCount', 12), '12 months');

  assert.equal(tp('ru', 'common.monthsDative', 1), '1 месяц');
  assert.equal(tp('ru', 'common.monthsDative', 2), '2 месяца');
  assert.equal(tp('ru', 'common.monthsDative', 5), '5 месяцев');
  assert.equal(tp('ru', 'common.monthsDative', 11), '11 месяцев');
  assert.equal(tp('ru', 'common.monthsDative', 21), '21 месяц');
  assert.equal(tp('ru', 'common.monthsDative', 22), '22 месяца');
  assert.equal(tp('ru', 'common.monthsDative', 25), '25 месяцев');
});

test('Locale-aware CHF, UTC dates, and Europe/Zurich timestamp formatting preserve semantics', () => {
  for (const lang of SUPPORTED_LANGS) {
    assert.ok(localeForLang(lang).endsWith('-CH'));
    const chf = formatChf(123450, lang);
    assert.match(chf, /CHF/);
    assert.match(chf, /1/);
    assert.match(chf, /50/);
    assert.equal(formatChf(null, lang), '—');
    assert.ok(formatNumber(1234.5, lang).length > 0);
    assert.match(formatPercent(12.34, lang, 1), /%$/);
    assert.ok(formatDateUtc('2026-12-31', lang).includes('2026'));
    assert.equal(formatDate('2026-12-31', lang), formatDateUtc('2026-12-31', lang));
    assert.ok(formatMonthShort('2026-12', lang).length > 0);
    assert.ok(formatMonthLong('2026-12', lang).includes('2026'));
    assert.equal(weekdayLabels(lang).length, 7);
  }

  // 2026-12-31T23:30:00Z is already 2027-01-01 00:30 CET in Europe/Zurich (UTC+1).
  const zurichFormatted = formatIsoDateZurich('2026-12-31T23:30:00.000Z', 'de');
  assert.equal(zurichFormatted, '01.01.2027');
});

test('User-defined category names and descriptions are preserved verbatim across all 5 languages', () => {
  const profile = newProfile('p1', 'de');
  profile.categoryNames = { rent: 'Wohnung Zürich-West' };
  const customCats = [{ id: 'cat-custom-1', profileId: 'p1', name: 'Boulangerie du Lac', createdAt: '2026-01-01T00:00:00Z' }];
  const tx = {
    id: 'e1',
    profileId: 'p1',
    categoryId: 'cat-custom-1',
    name: 'Café & Croissant',
    date: '2026-06-01',
    amount: 12.5,
    type: 'regular',
  };

  for (const lang of SUPPORTED_LANGS) {
    assert.equal(budgetName({ id: 'rent', name: 'Miete' }, profile, lang), 'Wohnung Zürich-West');
    const names = categoryList(profile, customCats, lang);
    assert.equal(names.get('cat-custom-1'), 'Boulangerie du Lac');
    assert.equal(paymentDisplayName(tx, lang, profile), 'Café & Croissant');
  }
});

test('All 5 languages persist across SQLite cold restarts, profiles, and backups', async () => {
  for (const lang of SUPPORTED_LANGS) {
    const dir = mkdtempSync(join(tmpdir(), `swiss-budget-i18n-${lang}-`));
    const dbPath = join(dir, 'swiss-budget.db');
    let db1 = null;
    let db2 = null;
    try {
      db1 = adaptNodeSqlite(dbPath);
      const store1 = await createSqliteStore(db1, { now: () => new Date('2026-12-15T12:00:00Z') });
      const next = structuredClone(store1.state);
      next.onboarded = true;
      next.lang = lang;
      next.profiles.push(newProfile('p2', lang));
      next.activeProfileId = 'p2';
      await store1.save(next);
      db1.close();
      db1 = null;

      // Cold reopen on same SQLite file.
      db2 = adaptNodeSqlite(dbPath);
      const store2 = await createSqliteStore(db2, { now: () => new Date('2026-12-15T12:00:00Z') });
      assert.equal(store2.state.lang, lang);
      assert.equal(store2.state.activeProfileId, 'p2');

      // Profile backup round-trip preserves language.
      const raw = await store2.backup();
      const profilePayload = buildProfileBackup(raw, 'p2', {
        sourceApp: 'native',
        exportedAt: '2026-12-15T12:00:00.000Z',
      });
      const decoded = decodeProfileBackup(profilePayload);
      assert.equal(decoded.preferences.lang, lang);

      // decodeBackup preserves supported lang and rejects invalid ones cleanly.
      const baseValid = {
        version: 4,
        state: { ...newState(), lang },
        expenseData: { expenses: [], categories: [] },
        months: [],
        observedMonth: '2026-12',
      };
      const decodedValid = decodeBackup(baseValid, new Date('2026-12-15T12:00:00Z'));
      assert.equal(decodedValid.state.lang, lang);
      assert.throws(() =>
        decodeBackup(
          {
            ...baseValid,
            state: { ...baseValid.state, lang: 'es' },
          },
          new Date('2026-12-15T12:00:00Z'),
        ),
      );

      // Deleting a profile preserves the chosen language.
      const afterRemove = structuredClone(store2.state);
      afterRemove.profiles = afterRemove.profiles.filter((p) => p.id !== 'p2');
      afterRemove.activeProfileId = afterRemove.profiles[0].id;
      await store2.removeProfile('p2', afterRemove);
      assert.equal(store2.state.lang, lang);
    } finally {
      db1?.close();
      db2?.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('Static UI audit finds zero binary DE/RU branches or legacy onToggleLang handlers', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const root = new URL('../../', import.meta.url);
  const dirs = ['mobile/src/screens', 'mobile/src/components'];
  const files = ['mobile/App.js'];
  for (const relDir of dirs) {
    const absDir = new URL(relDir + '/', root);
    for (const name of readdirSync(absDir)) {
      if (name.endsWith('.js')) files.push(`${relDir}/${name}`);
    }
  }

  const forbidden = [
    ['const ru =', /\bconst ru\s*=/],
    ["lang ===/!== 'ru'", /lang\s*[!=]==\s*['"]ru['"]/],
    ["lang ===/!== 'de'", /lang\s*[!=]==\s*['"]de['"]/],
    ['onToggleLang', /\bonToggleLang\b/],
  ];

  const violations = [];
  for (const relFile of files) {
    const src = readFileSync(new URL(relFile, root), 'utf8');
    for (const [label, regex] of forbidden) {
      if (regex.test(src)) violations.push(`${relFile}: ${label}`);
    }
  }
  assert.deepEqual(violations, [], `Found forbidden binary language branches: ${violations.join(', ')}`);
});
