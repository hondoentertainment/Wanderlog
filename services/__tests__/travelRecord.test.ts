import { afterEach, describe, expect, it } from 'vitest';
import { LocationType, type StorageData, type TravelLocation } from '../../types';
import { fromBackup, toBackup } from '../backup';
import { clearLocalData, loadLocalData, saveLocalData } from '../localData';
import { mergeTravelData } from '../mergeData';
import { DEFAULT_PROFILE } from '../storageNormalize';
import { clearUnsentSaves, readUnsentSaves } from '../unsentSaves';

const place = (id: string, name: string): TravelLocation => ({
  id, name, type: LocationType.CITY, rating: 4, likes: [], dislikes: [], dateVisited: '2024-05-01', isVisited: true,
});
const record = (locations: TravelLocation[], profile = {}): StorageData => ({
  locations, profile: { ...DEFAULT_PROFILE, ...profile }, savedRecommendations: [], squadTrips: [],
});

afterEach(() => localStorage.clear());

describe('the record kept in this browser', () => {
  it('comes back as saved, and can be cleared', () => {
    expect(loadLocalData()).toBeNull();
    expect(saveLocalData(record([place('1', 'Lisbon')]))).toBe(true);
    expect(loadLocalData()?.locations.map((l) => l.name)).toEqual(['Lisbon']);
    clearLocalData();
    expect(loadLocalData()).toBeNull();
  });
});

describe('mergeTravelData', () => {
  it('adds what is missing and never replaces what is there', () => {
    const account = record([place('1', 'Lisbon')], { name: 'Ana', bucketList: ['Peru'] });
    const guest = record([place('1', 'Changed'), place('2', 'Rome')], { name: 'Other', bucketList: ['Peru', 'Chad'] });
    const merged = mergeTravelData(account, guest);
    expect(merged.locations.map((l) => l.name)).toEqual(['Lisbon', 'Rome']);
    expect(merged.profile.name).toBe('Ana');
    expect(merged.profile.bucketList).toEqual(['Peru', 'Chad']);
  });
});

describe('backups', () => {
  it('restore what they were made from', () => {
    expect(fromBackup(toBackup(record([place('1', 'Lisbon')])))?.locations[0].name).toBe('Lisbon');
  });

  it('refuse other files', () => {
    expect(fromBackup('not json')).toBeNull();
    expect(fromBackup('{"locations":[]}')).toBeNull();
    expect(fromBackup('null')).toBeNull();
  });
});

describe('saves an earlier version failed to send', () => {
  const park = (id: string, userId: string, data: StorageData, timestamp: number) =>
    new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('wanderlog_offline_db', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('sync_queue', { keyPath: 'id' });
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('sync_queue', 'readwrite');
        tx.objectStore('sync_queue').put({ id, userId, data, timestamp });
        tx.oncomplete = () => {
          open.result.close();
          resolve();
        };
      };
    });

  it('are found for their owner, newest first, and then cleared', async () => {
    expect(await readUnsentSaves('ana')).toEqual([]);
    await park('a', 'ana', record([place('1', 'Old')]), 1);
    await park('b', 'ana', record([place('2', 'New')]), 2);
    await park('c', 'ben', record([place('3', 'Bens')]), 3);

    expect((await readUnsentSaves('ana')).map((d) => d.locations[0].name)).toEqual(['New', 'Old']);
    await clearUnsentSaves('ana');
    expect(await readUnsentSaves('ana')).toEqual([]);
    expect(await readUnsentSaves('ben')).toHaveLength(1);
  });
});
