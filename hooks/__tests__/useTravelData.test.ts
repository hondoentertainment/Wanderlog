import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocationType, type StorageData, type TravelLocation } from '../../types';
import { loadLocalData, saveLocalData } from '../../services/localData';
import { DEFAULT_PROFILE } from '../../services/storageNormalize';
import { useTravelData } from '../useTravelData';

const cloud = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }));
vi.mock('../../services/storageService', async () => ({
  ...(await vi.importActual<object>('../../services/storageNormalize')),
  loadAppData: cloud.load,
  saveToCloud: cloud.save,
}));
vi.mock('../../services/squadTripService', () => ({
  mergeSquadTrips: (a: unknown[]) => a,
  squadTripService: { fetchCloudSquadTrips: () => Promise.resolve([]) },
}));
vi.mock('../../services/cloudMigrations', () => ({ runPostLoginMigrations: () => Promise.resolve() }));

const place = (id: string): TravelLocation => ({
  id, name: id, type: LocationType.CITY, rating: 4, likes: [], dislikes: [], dateVisited: '2024-05-01', isVisited: true,
});
const record = (...ids: string[]): StorageData => ({
  locations: ids.map(place), profile: { ...DEFAULT_PROFILE }, savedRecommendations: [], squadTrips: [],
});
const names = (data: StorageData) => data.locations.map((l) => l.name);

beforeEach(() => {
  localStorage.clear();
  cloud.load.mockReset();
  cloud.save.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('useTravelData', () => {
  it('keeps a guest\'s places in this browser', async () => {
    const { result } = renderHook(() => useTravelData({ userId: null, authLoading: false }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => result.current.setData(record('Lisbon')));
    expect(names(loadLocalData()!)).toEqual(['Lisbon']);
    expect(cloud.save).not.toHaveBeenCalled();
  });

  it('never saves over the account when loading it failed, and can try again', async () => {
    cloud.load.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(record('Lisbon'));
    const { result } = renderHook(() => useTravelData({ userId: 'ana', authLoading: false }));
    await waitFor(() => expect(result.current.status).toBe('error'));
    act(() => result.current.setData(record()));
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(cloud.save).not.toHaveBeenCalled();

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(names(result.current.data)).toEqual(['Lisbon']);
  });

  it('adds what was logged before signing in to the account', async () => {
    saveLocalData(record('Rome'));
    cloud.load.mockResolvedValue(record('Lisbon'));
    const onJoined = vi.fn();
    const { result } = renderHook(() => useTravelData({ userId: 'ana', authLoading: false, onJoined }));
    await waitFor(() => expect(onJoined).toHaveBeenCalledWith(1));
    expect(names(result.current.data)).toEqual(['Lisbon', 'Rome']);
    expect(names(cloud.save.mock.calls[0][1])).toEqual(['Lisbon', 'Rome']);
    expect(loadLocalData()).toBeNull();
  });

  it('keeps the browser copy when moving it to the account fails', async () => {
    saveLocalData(record('Rome'));
    cloud.load.mockResolvedValue(record());
    cloud.save.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useTravelData({ userId: 'ana', authLoading: false }));
    await waitFor(() => expect(cloud.save).toHaveBeenCalled());
    expect(names(result.current.data)).toEqual(['Rome']);
    expect(names(loadLocalData()!)).toEqual(['Rome']);
  });

  it('says when a change could not be saved', async () => {
    cloud.load.mockResolvedValue(record());
    cloud.save.mockRejectedValue(new Error('offline'));
    const onSaveFailed = vi.fn();
    const { result } = renderHook(() => useTravelData({ userId: 'ana', authLoading: false, onSaveFailed }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => result.current.setData(record('Lisbon')));
    await waitFor(() => expect(onSaveFailed).toHaveBeenCalled(), { timeout: 2500 });
  });
});
