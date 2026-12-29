import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  MAX_BACKUP_BYTES,
  byteLengthUtf8,
  stripBom,
} from './backup-helpers.mjs';

function makeIoError(code, message, cause) {
  const err = new Error(message || code);
  err.code = code;
  if (cause) err.cause = cause;
  return err;
}

export async function shareBackupJson({ filename, payload, dialogTitle }) {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw makeIoError('SHARING_UNAVAILABLE', 'System sharing is unavailable on this device.');
  }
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
  if (typeof asset.size === 'number' && asset.size > MAX_BACKUP_BYTES) {
    throw makeIoError('FILE_TOO_LARGE', `Selected file exceeds ${MAX_BACKUP_BYTES} bytes.`);
  }
  let rawText;
  try {
    const file = new File(asset.uri);
    if (file.exists && typeof file.size === 'number' && file.size > MAX_BACKUP_BYTES) {
      throw makeIoError('FILE_TOO_LARGE', `Selected file exceeds ${MAX_BACKUP_BYTES} bytes.`);
    }
    rawText = await file.text();
  } catch (error) {
    if (error?.code === 'FILE_TOO_LARGE') throw error;
    throw makeIoError('FILE_READ_ERROR', error?.message || 'Unable to read selected file.', error);
  }
  if (byteLengthUtf8(rawText) > MAX_BACKUP_BYTES) {
    throw makeIoError('FILE_TOO_LARGE', `Selected file exceeds ${MAX_BACKUP_BYTES} bytes.`);
  }
  return {
    canceled: false,
    name: asset.name ?? 'backup.json',
    size: asset.size ?? byteLengthUtf8(rawText),
    text: stripBom(rawText),
  };
}
