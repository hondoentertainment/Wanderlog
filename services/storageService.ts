import { doc, getDoc, getDocs, setDoc, collection } from 'firebase/firestore';
import { db, storage } from './firebaseConfig';
import { ref, uploadBytes, getDownloadURL, deleteObject, listAll } from 'firebase/storage';
import { TravelLocation, StorageData } from '../types';
import { STORAGE_KEY } from '../constants';
import { syncUserDirectory } from './userDirectory';

import { DEFAULT_PROFILE } from './storageNormalize';
export { DEFAULT_PROFILE };

/** Firestore documents have a hard 1 MiB limit; warn well before that. */
const META_DOC_WARNING_BYTES = 900_000;

/** Rough byte size of a metadata payload, used only to emit a size warning. */
function estimateMetaPayloadBytes(meta: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(meta)).length;
  } catch {
    return 0;
  }
}

// --- Storage Logic ---

/** Writes the whole travel record. Offline, Firestore holds the write and sends it on reconnect. */
export const saveToCloud = async (userId: string, data: StorageData): Promise<void> => {
  const { locations: _locations, ...meta } = data;
  const metaBytes = estimateMetaPayloadBytes(meta);
  if (metaBytes > META_DOC_WARNING_BYTES) {
    console.warn('[Wanderlog] User metadata payload is very large', metaBytes);
  }

  const payload: StorageData = {
    ...data,
    profile: {
      ...data.profile,
      searchName: data.profile.name?.trim().toLowerCase() ?? data.profile.searchName,
    },
  };
  await setDoc(doc(db, 'users', userId), { ...payload, hasAllLocations: true }, { merge: true });
  await syncUserDirectory(userId, payload.profile);
};

/**
 * Reads the signed-in user's record. Throws when it cannot be read: returning an empty
 * record instead would look like a new account, and the next autosave would wipe the real one.
 */
export const loadAppData = async (userId?: string): Promise<StorageData> => {
  if (!userId) {
    return { locations: [], profile: DEFAULT_PROFILE, savedRecommendations: [], squadTrips: [] };
  }

  const [userSnap, locSnap] = await Promise.all([
    getDoc(doc(db, 'users', userId)),
    getDocs(collection(db, 'users', userId, 'locations')),
  ]);

  // An earlier version kept places in a subcollection, and records written since then may
  // be missing some of them. Saving folds both together and sets `hasAllLocations`.
  const olderLocations = locSnap.docs.map((d) => d.data() as TravelLocation);

  if (!userSnap.exists()) {
    return { locations: olderLocations, profile: DEFAULT_PROFILE, savedRecommendations: [], squadTrips: [] };
  }

  const data = userSnap.data() as Partial<StorageData> & { hasAllLocations?: boolean };
  const locations = data.locations ?? [];
  const known = new Set(locations.map((l) => l.id));
  return {
    locations: data.hasAllLocations
      ? locations
      : [...locations, ...olderLocations.filter((l) => !known.has(l.id))],
    profile: data.profile || DEFAULT_PROFILE,
    savedRecommendations: data.savedRecommendations || [],
    squadTrips: data.squadTrips || [],
  };
};

export const deleteUserData = async (userId: string): Promise<void> => {
  try {
    const userRef = doc(db, 'users', userId);
    await setDoc(userRef, {
      locations: [],
      profile: DEFAULT_PROFILE,
      savedRecommendations: [],
      squadTrips: []
    });
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("Error deleting user data:", error);
    throw error;
  }
};

export const uploadPhoto = async (userId: string, file: File): Promise<string> => {
  const fileId = crypto.randomUUID();
  const storageRef = ref(storage, `users/${userId}/photos/${fileId}`);
  const snapshot = await uploadBytes(storageRef, file);
  return getDownloadURL(snapshot.ref);
};

function refFromDownloadUrl(downloadUrl: string) {
  const marker = '/o/';
  const i = downloadUrl.indexOf(marker);
  if (i === -1) throw new Error('Invalid storage download URL');
  const after = downloadUrl.slice(i + marker.length);
  const pathPart = after.split('?')[0];
  const objectPath = decodeURIComponent(pathPart);
  return ref(storage, objectPath);
}

export const deletePhoto = async (photoUrl: string): Promise<void> => {
  try {
    await deleteObject(refFromDownloadUrl(photoUrl));
  } catch (error) {
    console.error("Error deleting photo:", error);
  }
};

async function deleteStoragePrefix(dirRef: ReturnType<typeof ref>): Promise<void> {
  const list = await listAll(dirRef);
  await Promise.all(list.items.map((item) => deleteObject(item).catch(() => undefined)));
  await Promise.all(list.prefixes.map((p) => deleteStoragePrefix(p)));
}

export const deleteAllUserStorage = async (userId: string): Promise<void> => {
  try {
    await deleteStoragePrefix(ref(storage, `users/${userId}`));
  } catch {
    /* bucket path may not exist */
  }
};
