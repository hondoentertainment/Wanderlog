import { COUNTRY_POINTS, US_STATE_POINTS, type PlacePoint } from '../data/places';
import { LocationType } from '../types';

const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'United States',
  us: 'United States',
  america: 'United States',
  uk: 'United Kingdom',
  england: 'United Kingdom',
  scotland: 'United Kingdom',
  wales: 'United Kingdom',
  holland: 'Netherlands',
  'czech republic': 'Czechia',
  swaziland: 'Eswatini',
  burma: 'Myanmar',
  'ivory coast': "Côte d'Ivoire",
  uae: 'United Arab Emirates',
  türkiye: 'Turkey',
};

const COUNTRY_ZOOM = 4;
const STATE_ZOOM = 6;

function find(points: readonly PlacePoint[], name: string): PlacePoint | undefined {
  const wanted = name.trim().toLowerCase();
  return points.find(([candidate]) => candidate.toLowerCase() === wanted);
}

/** Where a country or US state sits, without asking a geocoder. Cities and landmarks return null. */
export function lookupCoordinates(
  name: string,
  type: LocationType,
): { lat: number; lng: number; zoom: number } | null {
  if (type === LocationType.COUNTRY) {
    const point = find(COUNTRY_POINTS, COUNTRY_ALIASES[name.trim().toLowerCase()] ?? name);
    return point ? { lat: point[1], lng: point[2], zoom: COUNTRY_ZOOM } : null;
  }
  if (type === LocationType.STATE) {
    const point = find(US_STATE_POINTS, name);
    return point ? { lat: point[1], lng: point[2], zoom: STATE_ZOOM } : null;
  }
  return null;
}

/** Best guess at what kind of place a typed name is. */
export function guessLocationType(name: string): LocationType {
  // Georgia is both; the country list wins because a state can be picked by hand.
  if (lookupCoordinates(name, LocationType.COUNTRY)) return LocationType.COUNTRY;
  if (lookupCoordinates(name, LocationType.STATE)) return LocationType.STATE;
  return LocationType.CITY;
}
