import {
  CATEGORY_LABELS,
  INCOME_DEFAULT_LABELS,
} from '../../../js/modules/expense-labels.mjs';
import {
  DEFAULT_LANG,
  LANGUAGE_META,
  SUPPORTED_LANGS,
  formatChf,
  formatDateUtc,
  formatIsoDateZurich,
  formatNumber,
  formatPercent,
  formatPlural,
  interpolate,
  localeForLang,
  normalizeLang,
  resolveTranslation,
  selectPluralCategory,
  validateTranslationCompleteness,
} from './engine.mjs';
import de from './locales/de.mjs';
import fr from './locales/fr.mjs';
import it from './locales/it.mjs';
import en from './locales/en.mjs';
import ru from './locales/ru.mjs';

export const STRINGS = Object.freeze({ de, fr, it, en, ru });

export const CATEGORIES = Object.freeze(
  Object.entries(CATEGORY_LABELS).map(([key, labels]) => ({
    id: `sys-${key}`,
    ...labels,
  })),
);

export function tr(lang = DEFAULT_LANG) {
  return STRINGS[normalizeLang(lang)] ?? STRINGS.de;
}

export function t(lang, key, params) {
  const value = resolveTranslation(STRINGS, lang, key);
  if (typeof value === 'string') return params ? interpolate(value, params) : value;
  return String(value ?? key);
}

export function tp(lang, key, count, params) {
  const value = resolveTranslation(STRINGS, lang, key);
  return formatPlural(value, count, lang, params);
}

export function createTranslator(lang = DEFAULT_LANG) {
  const safeLang = normalizeLang(lang);
  return {
    lang: safeLang,
    locale: localeForLang(safeLang),
    strings: tr(safeLang),
    t: (key, params) => t(safeLang, key, params),
    tp: (key, count, params) => tp(safeLang, key, count, params),
  };
}

export function categoryLabel(id, lang = DEFAULT_LANG) {
  const safeLang = normalizeLang(lang);
  if (id === 'income-default') return INCOME_DEFAULT_LABELS[safeLang] ?? INCOME_DEFAULT_LABELS.de;
  const bare = typeof id === 'string' ? id.replace(/^sys-/, '') : '';
  if (bare && Object.hasOwn(CATEGORY_LABELS, bare)) {
    return CATEGORY_LABELS[bare][safeLang] ?? CATEGORY_LABELS[bare].de;
  }
  return id?.replace(/^(sys-|budget-)/, '') || '—';
}

export {
  DEFAULT_LANG,
  LANGUAGE_META,
  SUPPORTED_LANGS,
  formatChf,
  formatDateUtc,
  formatIsoDateZurich,
  formatNumber,
  formatPercent,
  formatPlural,
  interpolate,
  localeForLang,
  normalizeLang,
  resolveTranslation,
  selectPluralCategory,
  validateTranslationCompleteness,
};
