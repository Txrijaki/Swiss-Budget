import { normalizeLang } from '../../js/core/state.mjs';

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
  fr: {
    SHARING_UNAVAILABLE: 'Le partage système n’est pas disponible sur cet appareil.',
    FILE_TOO_LARGE: 'Le fichier sélectionné est trop volumineux (max. 25 Mo).',
    FILE_READ_ERROR: 'Impossible de lire le fichier sélectionné.',
    EMPTY_INPUT: 'Le fichier de sauvegarde ou le texte saisi est vide.',
    INVALID_JSON: 'Le fichier ne contient pas de JSON valide (ex. tronqué ou guillemets modifiés).',
    INVALID_STRUCTURE: 'La structure du fichier ne correspond pas au format Swiss Budget.',
    UNSUPPORTED_VERSION: 'Cette version de sauvegarde n’est pas prise en charge par cette version de l’app.',
    CORRUPT_PROFILE: 'Les données de profil dans le fichier sont incomplètes ou corrompues.',
    CORRUPT_EXPENSE: 'Au moins une opération dans le fichier est invalide.',
    CORRUPT_CATEGORY: 'Au moins une catégorie dans le fichier est invalide.',
    DUPLICATE_PAYMENT: 'Le fichier contient des confirmations de paiement en double.',
    CORRUPT_SNAPSHOT: 'Au moins un snapshot mensuel historique est corrompu.',
    ORPHAN_REFERENCE: 'Le fichier contient des entrées sans profil associé.',
    PROFILE_NOT_FOUND: 'Le profil sélectionné est introuvable.',
    RECOVERY_MISSING: 'Aucun point de restauration n’est disponible.',
    UNKNOWN: 'L’opération n’a pas pu être effectuée.',
  },
  it: {
    SHARING_UNAVAILABLE: 'La condivisione di sistema non è disponibile su questo dispositivo.',
    FILE_TOO_LARGE: 'Il file selezionato è troppo grande (max. 25 MB).',
    FILE_READ_ERROR: 'Impossibile leggere il file selezionato.',
    EMPTY_INPUT: 'Il file di backup o il testo inserito è vuoto.',
    INVALID_JSON: 'Il file non contiene un JSON valido (es. troncato o virgolette errate).',
    INVALID_STRUCTURE: 'La struttura del file non corrisponde al formato Swiss Budget.',
    UNSUPPORTED_VERSION: 'Questa versione di backup non è supportata da questa versione dell’app.',
    CORRUPT_PROFILE: 'I dati del profilo nel file sono incompleti o danneggiati.',
    CORRUPT_EXPENSE: 'Almeno una registrazione nel file non è valida.',
    CORRUPT_CATEGORY: 'Almeno una categoria nel file non è valida.',
    DUPLICATE_PAYMENT: 'Il file contiene conferme di pagamento duplicate.',
    CORRUPT_SNAPSHOT: 'Almeno uno snapshot mensile storico è danneggiato.',
    ORPHAN_REFERENCE: 'Il file contiene voci senza un profilo associato.',
    PROFILE_NOT_FOUND: 'Il profilo selezionato non è stato trovato.',
    RECOVERY_MISSING: 'Nessun punto di ripristino disponibile.',
    UNKNOWN: 'Impossibile completare l’operazione.',
  },
  en: {
    SHARING_UNAVAILABLE: 'System sharing is unavailable on this device.',
    FILE_TOO_LARGE: 'The selected file is too large (max. 25 MB).',
    FILE_READ_ERROR: 'The selected file could not be read.',
    EMPTY_INPUT: 'The backup file or pasted input is empty.',
    INVALID_JSON: 'The file does not contain valid JSON (e.g. truncated or smart quotes).',
    INVALID_STRUCTURE: 'The file structure does not match the Swiss Budget format.',
    UNSUPPORTED_VERSION: 'This backup version is not supported by this app version.',
    CORRUPT_PROFILE: 'Profile data in the file is incomplete or corrupted.',
    CORRUPT_EXPENSE: 'At least one transaction in the file is invalid.',
    CORRUPT_CATEGORY: 'At least one category in the file is invalid.',
    DUPLICATE_PAYMENT: 'The file contains duplicate payment confirmations.',
    CORRUPT_SNAPSHOT: 'At least one historical monthly snapshot is corrupted.',
    ORPHAN_REFERENCE: 'The file contains records referencing a missing profile.',
    PROFILE_NOT_FOUND: 'The selected profile could not be found.',
    RECOVERY_MISSING: 'No recovery point is available.',
    UNKNOWN: 'The operation could not be completed.',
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

export function isTemporaryBackupFilename(name) {
  return /^swiss-budget-(?:backup|profile-[a-z0-9-]+)-[a-z0-9-]+\.json$/i.test(String(name ?? ''));
}

export function sanitizeErrorDetail(raw) {
  const input = String(raw ?? '').trim();
  if (!input) return '';
  if (input.includes('{') || input.includes('"')) return '[redacted]';
  const stripped = input
    .replace(/file:\/\/[^\s)]+/gi, '[path]')
    .replace(/(?:\/(?:var|private|data|storage|Users|home|tmp)[^\s,;:)]*)/g, '[path]')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.slice(0, 160);
}

export function formatBackupError(error, lang = 'de') {
  const dict = ERROR_MESSAGES[normalizeLang(lang)] ?? ERROR_MESSAGES.de;
  const code = typeof error?.code === 'string' && Object.hasOwn(dict, error.code)
    ? error.code
    : 'UNKNOWN';
  let message = dict[code];
  if (code === 'UNSUPPORTED_VERSION' && error?.meta?.foundVersion !== undefined) {
    message += ` (${String(error.meta.foundVersion)})`;
  }
  const detail = error?.message && error.message !== message
    ? sanitizeErrorDetail(error.message)
    : '';
  return {
    code: typeof error?.code === 'string' ? error.code : code,
    message,
    detail,
  };
}
