import type { StorageData } from '../types';
import { DEFAULT_PROFILE } from './storageNormalize';

function unionById<T extends { id: string }>(base: T[], extra: T[]): T[] {
  const byId = new Map(base.map((item) => [item.id, item]));
  for (const item of extra) if (!byId.has(item.id)) byId.set(item.id, item);
  return [...byId.values()];
}

const union = (a: string[] = [], b: string[] = []) => [...new Set([...a, ...b])];

/**
 * Adds everything in `extra` that `base` lacks and changes nothing `base` already has.
 * Used when places logged before signing in, or restored from a backup, join an account.
 */
export function mergeTravelData(base: StorageData, extra: StorageData): StorageData {
  const baseIsNew = base.profile.name === DEFAULT_PROFILE.name && base.profile.bio === DEFAULT_PROFILE.bio;
  const profile = baseIsNew ? { ...base.profile, ...extra.profile } : base.profile;
  return {
    locations: unionById(base.locations, extra.locations),
    savedRecommendations: unionById(base.savedRecommendations, extra.savedRecommendations),
    squadTrips: unionById(base.squadTrips, extra.squadTrips),
    profile: { ...profile, bucketList: union(base.profile.bucketList, extra.profile.bucketList) },
  };
}
