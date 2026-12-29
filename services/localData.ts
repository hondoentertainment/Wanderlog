import type { StorageData } from '../types';
import { STORAGE_KEY } from '../constants';
import { normalizeParsedStorage } from './storageNormalize';

/** The travel record of someone who has not signed in, kept in this browser only. */
export function loadLocalData(): StorageData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeParsedStorage(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses (private mode, storage full), so the caller can say so. */
export function saveLocalData(data: StorageData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalData(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing stored */
  }
}
