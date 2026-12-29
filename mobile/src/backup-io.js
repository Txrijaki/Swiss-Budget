import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  MAX_BACKUP_BYTES,
  byteLengthUtf8,
  isTemporaryBackupFilename,
  stripBom,
} from './backup-helpers.mjs';

function makeIoError(code, message, cause) {
  const err = new Error(message || code);
  err.code = code;
  if (cause) err.cause = cause;
  return err;
}

export async function cleanupTemporaryBackupFiles() {
  try {
    const cacheDir = new Directory(Paths.cache);
    if (!cacheDir.exists) return 0;
    const entries = cacheDir.list?.() ?? [];
    let removed = 0;
    for (const entry of entries) {
      if (isTemporaryBackupFilename(entry?.name)) {
        try {
          entry.delete?.();
          removed += 1;
        } catch {
          // Best-effort cleanup only.
        }
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

export async function shareBackupJson({ filename, payload, dialogTitle }) {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw makeIoError('SHARING_UNAVAILABLE', 'System sharing is unavailable on this device.');
  }
  await cleanupTemporaryBackupFiles();
  const serialized = JSON.stringify(payload, null, 2);
  const bytes = byteLengthUtf8(serialized);
  if (bytes > MAX_BACKUP_BYTES) {
    throw makeIoError('FILE_TOO_LARGE', `Backup exceeds ${MAX_BACKUP_BYTES} bytes.`);
  }
  const file = new File(Paths.cache, filename);
  try {
    file.create({ overwrite: true });
    await file.write(serialized, { encoding: 'utf8' });
  } catch (error) {
    throw makeIoError('FILE_READ_ERROR', error?.message || 'Unable to write temporary backup file.', error);
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle,
  });
  return { shared: true, filename, bytes, uri: file.uri };
}

export async function pickBackupJsonFile() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) {
    return { canceled: true };
  }
  const asset = result.assets[0];
  let pickedFile = null;
  let rawText;
  try {
    if (typeof asset.size === 'number' && asset.size > MAX_BACKUP_BYTES) {
      throw makeIoError('FILE_TOO_LARGE', `Selected file exceeds ${MAX_BACKUP_BYTES} bytes.`);
    }
    pickedFile = new File(asset.uri);
    if (pickedFile.exists && typeof pickedFile.size === 'number' && pickedFile.size > MAX_BACKUP_BYTES) {
      throw makeIoError('FILE_TOO_LARGE', `Selected file exceeds ${MAX_BACKUP_BYTES} bytes.`);
    }
    rawText = await pickedFile.text();
    if (byteLengthUtf8(rawText) > MAX_BACKUP_BYTES) {
      throw makeIoError('FILE_TOO_LARGE', `Selected file exceeds ${MAX_BACKUP_BYTES} bytes.`);
    }
    return {
      canceled: false,
      name: asset.name ?? 'backup.json',
      size: asset.size ?? byteLengthUtf8(rawText),
      text: stripBom(rawText),
    };
  } catch (error) {
    if (error?.code === 'FILE_TOO_LARGE') throw error;
    throw makeIoError('FILE_READ_ERROR', error?.message || 'Unable to read selected file.', error);
  } finally {
    try {
      if (pickedFile?.exists && String(asset.uri ?? '').startsWith('file://')) {
        pickedFile.delete?.();
      }
    } catch {
      // Best-effort cleanup of the temporary document picker cache copy.
    }
  }
}
