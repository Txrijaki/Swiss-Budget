export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;

const UMLAUT_MAP = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  ß: 'ss',
  é: 'e',
  è: 'e',
  ê: 'e',
  à: 'a',
  â: 'a',
  î: 'i',
  ï: 'i',
  ô: 'o',
  ù: 'u',
  û: 'u',
  ç: 'c',
};

export function sanitizeFilenamePart(raw, fallback = 'profile') {
  const input = String(raw ?? '').trim().toLowerCase();
  if (!input) return fallback;
  let normalized = '';
  for (const ch of input) {
    normalized += UMLAUT_MAP[ch] ?? ch;
  }
  const slug = normalized
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return slug || fallback;
}

export function makeBackupFilename({ kind = 'full', profileName = '', date = '2026-01-01' } = {}) {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date ?? '')) ? date : 'backup';
  if (kind === 'profile') {
    const slug = sanitizeFilenamePart(profileName, 'profile');
    return `swiss-budget-profile-${slug}-${safeDate}.json`;
  }
  return `swiss-budget-backup-${safeDate}.json`;
}

export function stripBom(text) {
  if (typeof text !== 'string') return '';
  const withoutBom = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  return withoutBom.trim();
}

export function byteLengthUtf8(text) {
  if (typeof text !== 'string') return 0;
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

const ERROR_MESSAGES = {
  de: {
    SHARING_UNAVAILABLE: 'Teilen ist auf diesem Gerät nicht verfügbar.',
    FILE_TOO_LARGE: 'Die ausgewählte Datei ist zu gross (max. 25 MB).',
    FILE_READ_ERROR: 'Die Datei konnte nicht gelesen werden.',
    EMPTY_INPUT: 'Die Backup-Datei oder Eingabe ist leer.',
    INVALID_JSON: 'Die Datei enthält kein gültiges JSON (z. B. abgeschnitten oder falsche Anführungszeichen).',
    INVALID_STRUCTURE: 'Die Backup-Struktur entspricht nicht dem Swiss-Budget-Format.',
    UNSUPPORTED_VERSION: 'Diese Backup-Version wird von dieser App-Version nicht unterstützt.',
    CORRUPT_PROFILE: 'Die Profildaten in der Datei sind unvollständig oder beschädigt.',
    CORRUPT_EXPENSE: 'Mindestens eine Buchung in der Datei ist ungültig.',
    CORRUPT_CATEGORY: 'Mindestens eine Kategorie in der Datei ist ungültig.',
    DUPLICATE_PAYMENT: 'Die Datei enthält doppelte Zahlungsbestätigungen.',
    CORRUPT_SNAPSHOT: 'Mindestens ein historischer Monatssnapshot ist beschädigt.',
    ORPHAN_REFERENCE: 'Die Datei enthält Einträge ohne zugehöriges Profil.',
    PROFILE_NOT_FOUND: 'Das ausgewählte Profil wurde nicht gefunden.',
    RECOVERY_MISSING: 'Es ist kein Wiederherstellungspunkt vorhanden.',
    UNKNOWN: 'Der Vorgang konnte nicht abgeschlossen werden.',
  },
  ru: {
    SHARING_UNAVAILABLE: 'Системное меню «Поделиться» недоступно на этом устройстве.',
    FILE_TOO_LARGE: 'Выбранный файл слишком большой (макс. 25 МБ).',
    FILE_READ_ERROR: 'Не удалось прочитать выбранный файл.',
    EMPTY_INPUT: 'Файл копии или вставленный текст пуст.',
    INVALID_JSON: 'Файл содержит некорректный JSON (например, обрезан или повреждены кавычки).',
    INVALID_STRUCTURE: 'Структура файла не соответствует формату Swiss Budget.',
    UNSUPPORTED_VERSION: 'Эта версия резервной копии не поддерживается текущей версией приложения.',
    CORRUPT_PROFILE: 'Данные профиля в файле неполны или повреждены.',
    CORRUPT_EXPENSE: 'В файле обнаружена некорректная операция.',
    CORRUPT_CATEGORY: 'В файле обнаружена некорректная категория.',
    DUPLICATE_PAYMENT: 'В файле обнаружены дублирующиеся подтверждения платежей.',
    CORRUPT_SNAPSHOT: 'В файле повреждён исторический снимок месяца.',
    ORPHAN_REFERENCE: 'В файле есть записи, не относящиеся к указанному профилю.',
    PROFILE_NOT_FOUND: 'Выбранный профиль не найден.',
    RECOVERY_MISSING: 'Точка восстановления отсутствует.',
    UNKNOWN: 'Не удалось выполнить операцию.',
  },
};

export function formatBackupError(error, lang = 'de') {
  const dict = ERROR_MESSAGES[lang === 'ru' ? 'ru' : 'de'];
  const code = typeof error?.code === 'string' && Object.hasOwn(dict, error.code)
    ? error.code
    : 'UNKNOWN';
  let message = dict[code];
  if (code === 'UNSUPPORTED_VERSION' && error?.meta?.foundVersion !== undefined) {
    message += ` (${String(error.meta.foundVersion)})`;
  }
  return {
    code: typeof error?.code === 'string' ? error.code : code,
    message,
    detail: error?.message && error.message !== message ? String(error.message) : '',
  };
}
