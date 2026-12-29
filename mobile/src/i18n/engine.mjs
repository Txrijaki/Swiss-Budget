import {
  DEFAULT_LANG,
  SUPPORTED_LANGS,
  normalizeLang,
} from '../../../js/core/state.mjs';

export { DEFAULT_LANG, SUPPORTED_LANGS, normalizeLang };

export const LANGUAGE_META = Object.freeze({
  de: Object.freeze({ code: 'de', short: 'DE', nativeName: 'Deutsch', locale: 'de-CH' }),
  fr: Object.freeze({ code: 'fr', short: 'FR', nativeName: 'Français', locale: 'fr-CH' }),
  it: Object.freeze({ code: 'it', short: 'IT', nativeName: 'Italiano', locale: 'it-CH' }),
  en: Object.freeze({ code: 'en', short: 'EN', nativeName: 'English', locale: 'en-CH' }),
  ru: Object.freeze({ code: 'ru', short: 'RU', nativeName: 'Русский', locale: 'ru-CH' }),
});

export function localeForLang(lang) {
  return LANGUAGE_META[normalizeLang(lang)].locale;
}

const PLURAL_KEYS = Object.freeze(['zero', 'one', 'two', 'few', 'many', 'other']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isPluralObject(value) {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((k) => PLURAL_KEYS.includes(k) && typeof value[k] === 'string');
}

function getByPath(obj, dotPath) {
  if (!isPlainObject(obj) || typeof dotPath !== 'string' || !dotPath) return undefined;
  const parts = dotPath.split('.');
  let cur = obj;
  for (const part of parts) {
    if (!isPlainObject(cur) || !Object.hasOwn(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

export function resolveTranslation(dictionaries, lang, key) {
  const safeLang = normalizeLang(lang);
  const localized = getByPath(dictionaries?.[safeLang], key);
  if (localized !== undefined) return localized;
  if (safeLang !== DEFAULT_LANG) {
    const fallback = getByPath(dictionaries?.[DEFAULT_LANG], key);
    if (fallback !== undefined) return fallback;
  }
  return key;
}

export function interpolate(template, params = {}) {
  if (typeof template !== 'string') return String(template ?? '');
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, name) => {
    if (Object.hasOwn(params, name) && params[name] !== undefined && params[name] !== null) {
      return String(params[name]);
    }
    return match;
  });
}

const pluralRulesCache = new Map();

function fallbackPluralCategory(lang, count) {
  const n = Math.abs(Number(count));
  const safeLang = normalizeLang(lang);
  if (safeLang === 'ru') {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (!Number.isInteger(n)) return 'other';
    if (mod10 === 1 && mod100 !== 11) return 'one';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
    return 'many';
  }
  if (safeLang === 'fr') {
    return n >= 0 && n < 2 ? 'one' : 'other';
  }
  return n === 1 ? 'one' : 'other';
}

export function selectPluralCategory(lang, count) {
  const safeLang = normalizeLang(lang);
  const n = Number(count);
  if (!Number.isFinite(n)) return 'other';
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.PluralRules === 'function') {
      const locale = localeForLang(safeLang);
      let rules = pluralRulesCache.get(locale);
      if (!rules) {
        rules = new Intl.PluralRules(locale);
        pluralRulesCache.set(locale, rules);
      }
      return rules.select(n);
    }
  } catch {
    // Fall back to deterministic rules when Intl.PluralRules is unavailable.
  }
  return fallbackPluralCategory(safeLang, n);
}

export function formatPlural(pluralObj, count, lang = DEFAULT_LANG, params = {}) {
  const safeLang = normalizeLang(lang);
  if (!isPluralObject(pluralObj)) {
    return typeof pluralObj === 'string' ? interpolate(pluralObj, { count, ...params }) : String(pluralObj ?? '');
  }
  const cat = selectPluralCategory(safeLang, count);
  const template = pluralObj[cat] ?? pluralObj.other ?? pluralObj.one ?? Object.values(pluralObj)[0] ?? '';
  return interpolate(template, { count, ...params });
}

const chfFmtCache = new Map();
const numFmtCache = new Map();
const dateUtcFmtCache = new Map();
const dateZurichFmtCache = new Map();

export function formatChf(rappen, lang = DEFAULT_LANG) {
  if (rappen == null || !Number.isFinite(rappen)) return '—';
  const chf = rappen / 100;
  try {
    const locale = localeForLang(lang);
    let fmt = chfFmtCache.get(locale);
    if (!fmt) {
      fmt = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: 'CHF',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      chfFmtCache.set(locale, fmt);
    }
    return fmt.format(chf);
  } catch {
    return `CHF ${chf.toFixed(2)}`;
  }
}

export function formatNumber(value, lang = DEFAULT_LANG, options = {}) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  const locale = localeForLang(lang);
  const key = `${locale}:${JSON.stringify(options)}`;
  try {
    let fmt = numFmtCache.get(key);
    if (!fmt) {
      fmt = new Intl.NumberFormat(locale, options);
      numFmtCache.set(key, fmt);
    }
    return fmt.format(Number(value));
  } catch {
    return String(value);
  }
}

export function formatPercent(value, lang = DEFAULT_LANG, digits = 1) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return `${formatNumber(Number(value), lang, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export function formatDateUtc(dateStr, lang = DEFAULT_LANG) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const locale = localeForLang(lang);
  try {
    let fmt = dateUtcFmtCache.get(locale);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
      dateUtcFmtCache.set(locale, fmt);
    }
    return fmt.format(new Date(dateStr + 'T00:00:00Z'));
  } catch {
    return dateStr;
  }
}

export function formatIsoDateZurich(iso, lang = DEFAULT_LANG) {
  if (!iso || typeof iso !== 'string') return '';
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return iso.slice(0, 10);
  const locale = localeForLang(lang);
  try {
    let fmt = dateZurichFmtCache.get(locale);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'Europe/Zurich',
      });
      dateZurichFmtCache.set(locale, fmt);
    }
    return fmt.format(dt);
  } catch {
    return iso.slice(0, 10);
  }
}

export function extractPlaceholders(str) {
  if (typeof str !== 'string') return [];
  const names = new Set();
  for (const match of str.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) {
    names.add(match[1]);
  }
  return [...names].sort();
}

function collectLeaves(obj, prefix = '', out = new Map()) {
  if (!isPlainObject(obj)) return out;
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      out.set(full, { kind: 'string', value });
    } else if (Array.isArray(value)) {
      value.forEach((item, idx) => {
        out.set(`${full}[${idx}]`, { kind: 'string', value: item });
      });
    } else if (isPluralObject(value)) {
      out.set(full, { kind: 'plural', value });
    } else if (isPlainObject(value)) {
      collectLeaves(value, full, out);
    } else {
      out.set(full, { kind: 'invalid', value });
    }
  }
  return out;
}

export function validateTranslationCompleteness(dictionaries, requiredLangs = SUPPORTED_LANGS) {
  const baseDict = dictionaries?.[DEFAULT_LANG];
  const baseLeaves = collectLeaves(baseDict);
  const missing = [];
  const extra = [];
  const empty = [];
  const placeholderMismatches = [];
  const invalidPlurals = [];

  for (const lang of requiredLangs) {
    const dict = dictionaries?.[lang];
    if (!isPlainObject(dict)) {
      missing.push(`${lang}:<root>`);
      continue;
    }
    const leaves = collectLeaves(dict);

    for (const [key, baseEntry] of baseLeaves) {
      if (!leaves.has(key)) {
        missing.push(`${lang}:${key}`);
        continue;
      }
      const entry = leaves.get(key);
      if (entry.kind !== baseEntry.kind) {
        invalidPlurals.push(`${lang}:${key} (expected ${baseEntry.kind}, got ${entry.kind})`);
        continue;
      }
      if (entry.kind === 'string') {
        if (typeof entry.value !== 'string' || !entry.value.trim()) {
          empty.push(`${lang}:${key}`);
          continue;
        }
        const basePh = extractPlaceholders(baseEntry.value);
        const targetPh = extractPlaceholders(entry.value);
        if (basePh.join(',') !== targetPh.join(',')) {
          placeholderMismatches.push(`${lang}:${key} ([${basePh}] vs [${targetPh}])`);
        }
      } else if (entry.kind === 'plural') {
        const requiredForms = lang === 'ru' ? ['one', 'few', 'many', 'other'] : ['one', 'other'];
        for (const form of requiredForms) {
          if (typeof entry.value[form] !== 'string' || !entry.value[form].trim()) {
            invalidPlurals.push(`${lang}:${key}.${form} missing/empty`);
          }
        }
        const basePh = extractPlaceholders(baseEntry.value.other ?? '');
        for (const [form, text] of Object.entries(entry.value)) {
          if (!text.trim()) {
            empty.push(`${lang}:${key}.${form}`);
          }
          const formPh = extractPlaceholders(text);
          // Singular forms ("1 month") may omit {{count}} when written explicitly.
          const baseSet = new Set(basePh);
          const formSet = new Set(formPh);
          const unexpected = formPh.filter((p) => !baseSet.has(p));
          const missingReq = basePh.filter((p) => p !== 'count' && !formSet.has(p));
          if (unexpected.length || missingReq.length) {
            placeholderMismatches.push(`${lang}:${key}.${form} ([${basePh}] vs [${formPh}])`);
          }
        }
      }
    }

    for (const key of leaves.keys()) {
      if (!baseLeaves.has(key)) {
        extra.push(`${lang}:${key}`);
      }
    }
  }

  return {
    ok:
      missing.length === 0 &&
      extra.length === 0 &&
      empty.length === 0 &&
      placeholderMismatches.length === 0 &&
      invalidPlurals.length === 0,
    missing,
    extra,
    empty,
    placeholderMismatches,
    invalidPlurals,
  };
}
