import type { StorageData } from '../types';
import { todayISO } from '../utils/dates';
import { normalizeParsedStorage } from './storageNormalize';

const FORMAT = 'wanderlog-backup';

export function toBackup(data: StorageData): string {
  return JSON.stringify({ format: FORMAT, version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
}

/** Reads a backup file, or returns null when it is not one. */
export function fromBackup(text: string): StorageData | null {
  try {
    const parsed = JSON.parse(text) as { format?: string; data?: unknown };
    return parsed.format === FORMAT ? normalizeParsedStorage(parsed.data) : null;
  } catch {
    return null;
  }
}

export function downloadBackup(data: StorageData): void {
  const url = URL.createObjectURL(new Blob([toBackup(data)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `wanderlog-${todayISO()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
