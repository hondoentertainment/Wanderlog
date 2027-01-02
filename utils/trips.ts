import type { Sighting } from '../services/travelHistory';
import { LocationType, type TravelLocation } from '../types';
import { lookupCoordinates } from './places';

/** One row of data/cities.json: thousands of people, and the state for US cities. */
export type CityRow = readonly [name: string, lat: number, lng: number, country: number, thousands: number, state?: string];
export interface CityData {
  countries: string[];
  cities: CityRow[];
}

export interface Town {
  key: string;
  name: string;
  region: string;
  country: string;
  state?: string;
  lat: number;
  lng: number;
}

export interface City extends Town {
  /** Far from any town in the list, so the name only says what it is near */
  remote: boolean;
  /** A town in another country is about as close, so the country needs checking */
  border: boolean;
  /** Other towns it could have been */
  nearby: Town[];
}

export interface Stay {
  id: string;
  city: City;
  first: string;
  last: string;
  /** Days with at least one photo or visit */
  days: number;
  sightings: number;
}

export interface TravelHistory {
  stays: Stay[];
  /** Places seen so often that they look like home */
  homes: City[];
}

const DAY = 86_400_000;
/** A quiet day or two in the middle does not end a stay. */
const MAX_GAP_DAYS = 3;
const HOME_DAYS = 25;
const HOME_SPAN_DAYS = 120;
const HOME_RADIUS_KM = 40;
const REMOTE_KM = 80;
const BORDER_KM = 15;

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * rad) / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Nearest town, or the big city next door when the nearest is one of its suburbs. */
export function createCityFinder({ countries, cities }: CityData) {
  const describe = (row: CityRow): Town => ({
    key: `${row[0]}|${row[1]}|${row[2]}`,
    name: row[0],
    region: row[5] ? `${row[5]}, ${countries[row[3]]}` : countries[row[3]],
    country: countries[row[3]],
    ...(row[5] ? { state: row[5] } : {}),
    lat: row[1],
    lng: row[2],
  });
  const cache = new Map<string, City>();
  return (lat: number, lng: number): City => {
    const cell = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    const cached = cache.get(cell);
    if (cached) return cached;
    const near: [CityRow, number][] = [];
    for (const row of cities) {
      if (Math.abs(row[1] - lat) > 15) continue;
      near.push([row, distanceKm(lat, lng, row[1], row[2])]);
    }
    near.sort((a, b) => a[1] - b[1]);
    if (near.length === 0) near.push([cities[0], Infinity]);
    const [nearest, km] = near[0];
    const close = near.filter(([, d]) => d < 25);
    const metro = close.find(([row]) => row[3] === nearest[3] && row[4] >= Math.max(nearest[4] * 8, 500))?.[0];
    const best = metro ?? nearest;
    const remote = km > REMOTE_KM;
    const city: City = {
      ...describe(best),
      ...(remote ? { name: `Near ${best[0]}`, lat, lng } : {}),
      remote,
      border: near.slice(0, 8).some(([row, d]) => row[3] !== best[3] && d < km + BORDER_KM),
      nearby: near.slice(0, 6).map(([row]) => describe(row)).filter((c) => c.key !== describe(best).key),
    };
    cache.set(cell, city);
    return city;
  };
}

const dayNumber = (day: string) => Math.round(Date.parse(day) / DAY);

export function findHomes(sightings: Sighting[], cityAt: (lat: number, lng: number) => City): City[] {
  const byCity = new Map<string, { city: City; days: Set<number> }>();
  for (const s of sightings) {
    const city = cityAt(s.lat, s.lng);
    if (!byCity.has(city.key)) byCity.set(city.key, { city, days: new Set() });
    byCity.get(city.key)!.days.add(dayNumber(s.date));
  }
  return [...byCity.values()]
    .filter(({ days }) => days.size >= HOME_DAYS && Math.max(...days) - Math.min(...days) >= HOME_SPAN_DAYS)
    .sort((a, b) => b.days.size - a.days.size)
    .map(({ city }) => city);
}

/** Groups what was seen into stays, newest first, leaving out home and its surroundings. */
export function buildHistory(
  sightings: Sighting[],
  cityAt: (lat: number, lng: number) => City,
  notHome: ReadonlySet<string> = new Set(),
): TravelHistory {
  const homes = findHomes(sightings, cityAt).filter((h) => !notHome.has(h.key));
  const away = sightings.filter((s) => !homes.some((h) => distanceKm(s.lat, s.lng, h.lat, h.lng) < HOME_RADIUS_KM));
  const byCity = new Map<string, { city: City; counts: Map<string, number> }>();
  for (const s of away) {
    const city = cityAt(s.lat, s.lng);
    if (!byCity.has(city.key)) byCity.set(city.key, { city, counts: new Map() });
    const { counts } = byCity.get(city.key)!;
    counts.set(s.date, (counts.get(s.date) ?? 0) + 1);
  }
  const stays: Stay[] = [];
  for (const [key, { city, counts }] of byCity) {
    let current: Stay | null = null;
    for (const day of [...counts.keys()].sort()) {
      if (!current || dayNumber(day) - dayNumber(current.last) > MAX_GAP_DAYS) {
        current = { id: `${key}|${day}`, city, first: day, last: day, days: 0, sightings: 0 };
        stays.push(current);
      }
      current.last = day;
      current.days++;
      current.sightings += counts.get(day)!;
    }
  }
  return { homes, stays: stays.sort((a, b) => b.first.localeCompare(a.first)) };
}

/** True when the journal already has this city at about the same time. */
export function alreadyLogged(stay: Stay, locations: TravelLocation[]): boolean {
  return locations.some((l) => {
    if (!l.isVisited || l.name.trim().toLowerCase() !== stay.city.name.toLowerCase()) return false;
    const first = dayNumber(l.dateVisited.slice(0, 10));
    const last = l.dateEndVisited ? dayNumber(l.dateEndVisited.slice(0, 10)) : first;
    return first <= dayNumber(stay.last) + MAX_GAP_DAYS && last >= dayNumber(stay.first) - MAX_GAP_DAYS;
  });
}

const entry = (name: string, type: LocationType, first: string, last: string): TravelLocation => ({
  id: crypto.randomUUID(),
  name,
  type,
  rating: 0,
  likes: [],
  dislikes: [],
  dateVisited: first,
  ...(last > first ? { dateEndVisited: last } : {}),
  isVisited: true,
});

/** The stay, named after another of the nearby towns. */
export function renameStay(stay: Stay, key: string | undefined): Stay {
  const town = stay.city.nearby.find((t) => t.key === key);
  return town ? { ...stay, city: { ...stay.city, ...town, remote: false } } : stay;
}

/** Journal entries for the chosen stays, plus each new country and state, dated by its first visit. */
export function toLocations(stays: Stay[], existing: TravelLocation[]): TravelLocation[] {
  const added = stays.map((stay) => ({
    ...entry(stay.city.name, LocationType.CITY, stay.first, stay.last),
    coordinates: { lat: stay.city.lat, lng: stay.city.lng, zoom: 10 },
    notes: stay.city.region,
  }));
  const have = new Set(existing.filter((l) => l.isVisited).map((l) => `${l.type}|${l.name.toLowerCase()}`));
  for (const stay of [...stays].sort((a, b) => a.first.localeCompare(b.first))) {
    for (const [name, type] of [
      [stay.city.country, LocationType.COUNTRY],
      [stay.city.state, LocationType.STATE],
    ] as const) {
      const at = name && lookupCoordinates(name, type);
      if (!name || !at || have.has(`${type}|${name.toLowerCase()}`)) continue;
      have.add(`${type}|${name.toLowerCase()}`);
      added.push({ ...entry(name, type, stay.first, stay.last), coordinates: at, notes: '' });
    }
  }
  return added;
}
