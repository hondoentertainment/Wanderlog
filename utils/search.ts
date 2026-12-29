import { LocationType, type SquadTrip, type TravelLocation } from '../types';

export interface PlaceFilter {
  text: string;
  type: 'all' | LocationType;
  minRating: number;
}

export const NO_FILTER: PlaceFilter = { text: '', type: 'all', minRating: 0 };

const TYPE_WORDS: [RegExp, LocationType][] = [
  [/\b(cities|city)\b/i, LocationType.CITY],
  [/\b(countries|country)\b/i, LocationType.COUNTRY],
  [/\b(states|state)\b/i, LocationType.STATE],
  [/\b(landmarks|landmark)\b/i, LocationType.LANDMARK],
];

/** Reads "5 star cities" as cities rated 5 and up. What is left is matched as text. */
export function parseSearch(query: string): PlaceFilter {
  let text = query;
  let type: PlaceFilter['type'] = 'all';
  let minRating = 0;

  const rating = /\b([1-5])\s*\+?\s*stars?\b/i.exec(text);
  if (rating) {
    minRating = Number(rating[1]);
    text = text.replace(rating[0], ' ');
  }
  // A real name can hold one of these words ("Mexico City"), so only a query that is
  // about a kind of place counts: the word leads, or it is all that remains.
  for (const [pattern, kind] of TYPE_WORDS) {
    const rest = text.replace(pattern, ' ').trim();
    const leads = new RegExp(`^\\s*${pattern.source}`, 'i').test(text);
    if (pattern.test(text) && (rest === '' || leads)) {
      type = kind;
      text = rest;
      break;
    }
  }
  return { text: text.replace(/\s+/g, ' ').trim(), type, minRating };
}

const has = (value: string | undefined, wanted: string) => Boolean(value?.toLowerCase().includes(wanted));

export function matchesLocation(location: TravelLocation, filter: PlaceFilter): boolean {
  if (filter.type !== 'all' && location.type !== filter.type) return false;
  if (location.rating < filter.minRating) return false;
  const wanted = filter.text.toLowerCase();
  if (!wanted) return true;
  return [location.name, location.notes, ...location.likes, ...location.dislikes].some((v) => has(v, wanted));
}

export function matchesSquad(trip: SquadTrip, filter: PlaceFilter): boolean {
  if (filter.type !== 'all' || filter.minRating > 0) return false;
  const wanted = filter.text.toLowerCase();
  if (!wanted) return true;
  return [trip.name, trip.destination, ...trip.items].some((v) => has(v, wanted));
}
