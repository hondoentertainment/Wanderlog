import { useCallback, useEffect, useRef, useState } from 'react';
import type { StorageData } from '../types';
import { DEFAULT_PROFILE, loadAppData, saveToCloud } from '../services/storageService';
import { clearLocalData, loadLocalData, saveLocalData } from '../services/localData';
import { clearUnsentSaves, readUnsentSaves } from '../services/unsentSaves';
import { mergeTravelData } from '../services/mergeData';
import { mergeSquadTrips, squadTripService } from '../services/squadTripService';
import { runPostLoginMigrations } from '../services/cloudMigrations';
import { E2E_MOCK_LOCATIONS } from '../utils/e2eFixtures';

const CLOUD_SAVE_DELAY_MS = 1000;

export type LoadStatus = 'loading' | 'ready' | 'error';

interface Options {
  /** Signed-in user's id, or null for someone using the app without an account. */
  userId: string | null;
  authLoading: boolean;
  onJoined?: (placesAdded: number) => void;
  onSaveFailed?: () => void;
}

function emptyData(): StorageData {
  const fixtures = import.meta.env.VITE_E2E_FIXTURES === 'true';
  return {
    locations: fixtures ? E2E_MOCK_LOCATIONS : [],
    profile: { ...DEFAULT_PROFILE },
    savedRecommendations: [],
    squadTrips: [],
  };
}

/**
 * The person's travel record: read from their account, or from this browser when signed out,
 * and written back on every change. Nothing is written until the current record has loaded,
 * so a failed read can never overwrite the saved copy.
 */
export function useTravelData({ userId, authLoading, onJoined, onSaveFailed }: Options) {
  const [data, setData] = useState<StorageData>(emptyData);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  /** The record as last loaded or saved, and whose it is. */
  const saved = useRef<{ owner: string | null; data: StorageData } | null>(null);
  const callbacks = useRef({ onJoined, onSaveFailed });
  callbacks.current = { onJoined, onSaveFailed };

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    saved.current = null;
    setStatus('loading');

    const show = (loaded: StorageData) => {
      saved.current = { owner: userId, data: loaded };
      setData(loaded);
      setStatus('ready');
    };

    if (!userId) {
      show(loadLocalData() ?? emptyData());
      return;
    }

    void (async () => {
      try {
        const [cloud, squads, unsent] = await Promise.all([
          loadAppData(userId),
          squadTripService.fetchCloudSquadTrips(userId).catch(() => []),
          readUnsentSaves(userId),
        ]);
        const local = loadLocalData();
        let merged = cloud;
        for (const extra of unsent) merged = mergeTravelData(merged, extra);
        if (local) merged = mergeTravelData(merged, local);
        merged = {
          ...merged,
          locations: merged.locations.map((l) => ({ ...l, isVisited: l.isVisited ?? true })),
          squadTrips: mergeSquadTrips(merged.squadTrips, squads),
        };
        if (cancelled) return;
        show(merged);

        if (local || unsent.length > 0) {
          await saveToCloud(userId, merged);
          clearLocalData();
          await clearUnsentSaves(userId);
          const added = merged.locations.length - cloud.locations.length;
          if (added > 0 && !cancelled) callbacks.current.onJoined?.(added);
        }
        await runPostLoginMigrations(userId, merged.profile, merged.squadTrips);
      } catch (error) {
        console.error('Could not load travel data', error);
        if (!cancelled && !saved.current) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, authLoading, attempt]);

  useEffect(() => {
    if (status !== 'ready' || !saved.current) return;
    if (saved.current.owner !== userId || saved.current.data === data) return;

    const save = () => {
      if (saved.current?.data === data) return;
      saved.current = { owner: userId, data };
      if (!userId) {
        if (!saveLocalData(data)) callbacks.current.onSaveFailed?.();
        return;
      }
      saveToCloud(userId, data).catch((error) => {
        console.error('Could not save travel data', error);
        callbacks.current.onSaveFailed?.();
      });
    };

    if (!userId) {
      save();
      return;
    }

    const timer = setTimeout(save, CLOUD_SAVE_DELAY_MS);
    // Closing or switching away from the app must not drop the last second of changes.
    const saveOnHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', saveOnHide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', saveOnHide);
    };
  }, [data, status, userId]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { data, setData, status, retry };
}
