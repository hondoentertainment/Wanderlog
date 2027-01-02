import { describe, expect, it } from 'vitest';
import data from '../../data/cities.json';
import type { Sighting } from '../../services/travelHistory';
import { LocationType, type TravelLocation } from '../../types';
import { US_STATE_POINTS } from '../../data/places';
import { lookupCoordinates } from '../places';
import { alreadyLogged, buildHistory, createCityFinder, renameStay, toLocations, type CityData } from '../trips';

const cities = data as unknown as CityData;
const cityAt = createCityFinder(cities);
const at = (lat: number, lng: number, ...dates: string[]): Sighting[] => dates.map((date) => ({ lat, lng, date }));
const LISBON = [38.71, -9.14] as const;
const day = (n: number) => new Date(Date.UTC(2024, 0, 1 + n)).toISOString().slice(0, 10);

describe('naming a place', () => {
  it.each([
    [40.758, -73.9855, 'New York', 'New York, United States'],
    [33.4942, -111.9261, 'Phoenix', 'Arizona, United States'],
    [48.8584, 2.2945, 'Paris', 'France'],
    [35.0116, 135.7681, 'Kyoto', 'Japan'],
    [51.5007, -0.1246, 'London', 'United Kingdom'],
    [-33.8568, 151.2153, 'Sydney', 'Australia'],
  ])('%s, %s is %s', (lat, lng, name, region) => {
    expect(cityAt(lat, lng)).toMatchObject({ name, region, remote: false });
  });

  it('asks when a border is close, and offers the town across it', () => {
    const downtownDetroit = cityAt(42.3314, -83.0458);
    expect(downtownDetroit.border).toBe(true);
    const [stay] = buildHistory(at(42.3314, -83.0458, '2025-05-03'), cityAt).stays;
    const detroit = downtownDetroit.nearby.find((t) => t.name === 'Detroit')!;
    expect(toLocations([renameStay(stay, detroit.key)], []).map((l) => l.name)).toEqual(['Detroit', 'United States', 'Michigan']);
    expect(renameStay(stay, undefined)).toBe(stay);
    expect(cityAt(...LISBON).border).toBe(false);
  });

  it('says "near" a long way from any town', () => {
    expect(cityAt(-27, 126)).toMatchObject({ remote: true, country: 'Australia', lat: -27 });
  });

  it('only uses states the journal counts', () => {
    const states = new Set(US_STATE_POINTS.map(([name]) => name));
    for (const row of cities.cities) if (row[5]) expect(states.has(row[5])).toBe(true);
    expect(lookupCoordinates(cities.countries[cityAt(...LISBON) ? cities.cities.find((c) => c[0] === 'Lisbon')![3] : 0], LocationType.COUNTRY)).not.toBeNull();
  });
});

describe('finding trips', () => {
  it('joins days into a stay and splits separate visits', () => {
    const { stays } = buildHistory(at(...LISBON, '2025-05-03', '2025-05-03', '2025-05-05', '2026-02-01'), cityAt);
    expect(stays.map((s) => [s.city.name, s.first, s.last, s.days, s.sightings])).toEqual([
      ['Lisbon', '2026-02-01', '2026-02-01', 1, 1],
      ['Lisbon', '2025-05-03', '2025-05-05', 2, 3],
    ]);
  });

  it('leaves home out until told it is not home', () => {
    const home = Array.from({ length: 40 }, (_, i) => day(i * 5)).flatMap((d) => at(47.61, -122.33, d));
    const sightings = [...home, ...at(...LISBON, day(12))];
    const found = buildHistory(sightings, cityAt);
    expect(found.homes.map((h) => h.name)).toEqual(['Seattle']);
    expect(found.stays.map((s) => s.city.name)).toEqual(['Lisbon']);
    expect(buildHistory(sightings, cityAt, new Set([found.homes[0].key])).stays.length).toBeGreaterThan(1);
  });

  it('does not take a long holiday for home', () => {
    const month = Array.from({ length: 30 }, (_, i) => day(i)).flatMap((d) => at(...LISBON, d));
    expect(buildHistory(month, cityAt).homes).toEqual([]);
  });
});

describe('adding to the journal', () => {
  const place = (name: string, dateVisited: string, type = LocationType.CITY): TravelLocation => ({
    id: name, name, type, rating: 4, likes: [], dislikes: [], dateVisited, isVisited: true,
  });
  const [stay] = buildHistory(at(...LISBON, '2025-05-03', '2025-05-05'), cityAt).stays;

  it('knows a stay that is already there', () => {
    expect(alreadyLogged(stay, [place('lisbon', '2025-05-04')])).toBe(true);
    expect(alreadyLogged(stay, [place('Lisbon', '2023-05-04')])).toBe(false);
    expect(alreadyLogged(stay, [{ ...place('Lisbon', '2025-05-04'), isVisited: false }])).toBe(false);
  });

  it('adds each new country and state once', () => {
    const { stays } = buildHistory([...at(...LISBON, '2025-05-03'), ...at(41.15, -8.61, '2025-05-08'), ...at(47.61, -122.33, '2025-01-01')], cityAt);
    const added = toLocations(stays, [place('United States', '2020-01-01', LocationType.COUNTRY)]);
    expect(added.map((l) => `${l.type} ${l.name}`).sort()).toEqual([
      'city Lisbon', 'city Porto', 'city Seattle', 'country Portugal', 'state Washington',
    ]);
    expect(added.find((l) => l.name === 'Portugal')?.dateVisited).toBe('2025-05-03');
    expect(added.every((l) => l.coordinates && l.rating === 0)).toBe(true);
  });
});
