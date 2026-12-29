import type { StorageData } from '../types';
import { normalizeParsedStorage } from './storageNormalize';

/**
 * Earlier versions parked failed saves in this IndexedDB queue. Any place logged without an
 * end date failed to save, and its retry failed the same way, so the queue can hold places
 * that never reached the account. They are read back once at sign-in, then cleared.
 */
const DB_NAME = 'wanderlog_offline_db';
const STORE_NAME = 'sync_queue';

interface UnsentSave {
  id: string;
  userId: string;
  data: StorageData;
  timestamp: number;
}

function openQueue(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const request = indexedDB.open(DB_NAME);
    let isNew = false;
    request.onupgradeneeded = () => {
      isNew = true;
    };
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const db = request.result;
      if (!isNew && db.objectStoreNames.contains(STORE_NAME)) return resolve(db);
      db.close();
      if (isNew) indexedDB.deleteDatabase(DB_NAME);
      resolve(null);
    };
  });
}

/** Unsent saves for this user, newest first. */
export async function readUnsentSaves(userId: string): Promise<StorageData[]> {
  const db = await openQueue();
  if (!db) return [];
  try {
    const all = await new Promise<UnsentSave[]>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result as UnsentSave[]);
      request.onerror = () => reject(request.error);
    });
    return all
      .filter((save) => save.userId === userId)
      .sort((a, b) => b.timestamp - a.timestamp)
      .map((save) => normalizeParsedStorage(save.data));
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export async function clearUnsentSaves(userId: string): Promise<void> {
  const db = await openQueue();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const cursor = tx.objectStore(STORE_NAME).openCursor();
    cursor.onsuccess = () => {
      const entry = cursor.result;
      if (!entry) return;
      if ((entry.value as UnsentSave).userId === userId) entry.delete();
      entry.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
  db.close();
}
