import { LocationType, type TravelLocation } from '../types';
import { lookupCoordinates } from '../utils/places';

type Coordinates = NonNullable<TravelLocation['coordinates']>;

const ZOOM: Record<LocationType, number> = {
  [LocationType.COUNTRY]: 4,
  [LocationType.STATE]: 6,
  [LocationType.CITY]: 10,
  [LocationType.LANDMARK]: 14,
};

/**
 * Finds where a place is: from the built-in list for countries and states, otherwise from
 * OpenStreetMap's Nominatim. Called once per place someone logs, within its usage policy.
 */
export async function findCoordinates(name: string, type: LocationType): Promise<Coordinates | null> {
  const known = lookupCoordinates(name, type);
  if (known) return known;
  try {
    const query = new URLSearchParams({ q: name, format: 'jsonv2', limit: '1' });
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${query}`);
    if (!response.ok) return null;
    const [match] = (await response.json()) as { lat: string; lon: string }[];
    if (!match) return null;
    const lat = Number(match.lat);
    const lng = Number(match.lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng, zoom: ZOOM[type] } : null;
  } catch {
    return null;
  }
}
