import * as SQLite from 'expo-sqlite';
import { createSqliteStore } from './sqlite-store.mjs';

const DB_NAME = 'swiss-budget-expenses.db';

export async function openSqliteStore(options) {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  return createSqliteStore(db, options);
}
