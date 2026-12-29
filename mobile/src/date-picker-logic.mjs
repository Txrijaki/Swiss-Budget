import { validMonth } from '../../js/core/index.mjs';
import { localeForLang, normalizeLang } from './i18n/engine.mjs';

function parseUtcDate(str) {
  return new Date(str + 'T00:00:00Z');
}

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function shiftMonth(month, delta) {
  if (!validMonth(month)) return month;
  const date = parseUtcDate(month + '-01');
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

export function shiftDate(dateStr, deltaDays) {
  const date = parseUtcDate(dateStr);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return toIsoDate(date);
}

// Returns Monday-first calendar grid cells (multiples of 7) for a YYYY-MM month.
// Each cell is either null (leading/trailing spacer) or a YYYY-MM-DD UTC string.
export function monthCalendarDays(month) {
  if (!validMonth(month)) return [];
  const first = parseUtcDate(month + '-01');
  const year = first.getUTCFullYear();
  const monthIdx = first.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const startOffset = (first.getUTCDay() + 6) % 7; // Monday = 0, Sunday = 6
  const cells = [];
  for (let i = 0; i < startOffset; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${month}-${String(day).padStart(2, '0')}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const WEEKDAY_LABELS = Object.freeze({
  de: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  fr: ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'],
  it: ['Lu', 'Ma', 'Me', 'Gi', 'Ve', 'Sa', 'Do'],
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
});

export function weekdayLabels(lang = 'de') {
  return WEEKDAY_LABELS[normalizeLang(lang)] ?? WEEKDAY_LABELS.de;
}

export function recentMonths(currentMonth, count = 18) {
  const list = [];
  for (let i = 0; i < count; i += 1) {
    list.push(shiftMonth(currentMonth, -i));
  }
  return list;
}

const monthFmtCache = new Map();

function getMonthFormatter(lang, style) {
  const locale = localeForLang(lang);
  const key = `${locale}:${style}`;
  let fmt = monthFmtCache.get(key);
  if (!fmt) {
    const opts = style === 'shortName'
      ? { timeZone: 'UTC', month: 'short' }
      : { timeZone: 'UTC', year: 'numeric', month: style };
    fmt = new Intl.DateTimeFormat(locale, opts);
    monthFmtCache.set(key, fmt);
  }
  return fmt;
}

export function formatMonthShort(month, lang = 'de') {
  if (!validMonth(month)) return String(month ?? '');
  try {
    return getMonthFormatter(lang, 'short').format(parseUtcDate(month + '-01'));
  } catch {
    return month;
  }
}

export function formatMonthLong(month, lang = 'de') {
  if (!validMonth(month)) return String(month ?? '');
  try {
    return getMonthFormatter(lang, 'long').format(parseUtcDate(month + '-01'));
  } catch {
    return month;
  }
}

export function formatMonthNameOnly(monthIndex, lang = 'de') {
  const m = String(monthIndex + 1).padStart(2, '0');
  try {
    return getMonthFormatter(lang, 'shortName').format(parseUtcDate(`2026-${m}-01`));
  } catch {
    return m;
  }
}

export function isValidPeriodRange(start, end) {
  if (!validMonth(start)) return false;
  if (!end) return true;
  return validMonth(end) && end >= start;
}
