import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_BACKUP_BYTES,
  byteLengthUtf8,
  formatBackupError,
  makeBackupFilename,
  sanitizeFilenamePart,
  stripBom,
} from '../../mobile/src/backup-helpers.mjs';
import { STRINGS } from '../../mobile/src/i18n.js';

test('4.8C backup helpers: filename sanitization, BOM stripping, UTF-8 byte sizing', () => {
  assert.equal(sanitizeFilenamePart('Zürich Persönlich!'), 'zuerich-persoenlich');
  assert.equal(sanitizeFilenamePart('  ///  '), 'profile');
  assert.equal(sanitizeFilenamePart('Мой профиль'), 'profile');
  assert.equal(
    makeBackupFilename({ kind: 'full', date: '2026-12-29' }),
    'swiss-budget-backup-2026-12-29.json',
  );
  assert.equal(
    makeBackupFilename({ kind: 'profile', profileName: 'Max Müller', date: '2026-12-29' }),
    'swiss-budget-profile-max-mueller-2026-12-29.json',
  );
  assert.equal(
    makeBackupFilename({ kind: 'full', date: 'invalid' }),
    'swiss-budget-backup-backup.json',
  );

  assert.equal(stripBom('\uFEFF  {"version":4}  \n'), '{"version":4}');
  assert.equal(stripBom(null), '');

  assert.equal(byteLengthUtf8('CHF'), 3);
  assert.equal(byteLengthUtf8('ü'), 2);
  assert.equal(byteLengthUtf8('П'), 2);
  assert.equal(byteLengthUtf8('€'), 3);
  assert.equal(byteLengthUtf8('😀'), 4);
  assert.equal(MAX_BACKUP_BYTES, 25 * 1024 * 1024);
});

test('4.8C backup helpers: error formatting and DE/RU dictionary parity', () => {
  const errCodes = [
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
  ];
  for (const code of errCodes) {
    const de = formatBackupError({ code, message: 'raw detail' }, 'de');
    const ru = formatBackupError({ code, message: 'raw detail' }, 'ru');
    assert.equal(de.code, code);
    assert.equal(ru.code, code);
    assert.ok(de.message.length > 5 && de.message !== 'raw detail');
    assert.ok(ru.message.length > 5 && ru.message !== 'raw detail');
    assert.notEqual(de.message, ru.message);
  }
  const unsupported = formatBackupError({ code: 'UNSUPPORTED_VERSION', meta: { foundVersion: 99 } }, 'ru');
  assert.ok(unsupported.message.includes('99'));

  // DE/RU backup key parity
  const deKeys = Object.keys(STRINGS.de.backup).sort();
  const ruKeys = Object.keys(STRINGS.ru.backup).sort();
  assert.deepEqual(deKeys, ruKeys);
});
