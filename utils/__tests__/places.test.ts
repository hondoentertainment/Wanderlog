import { describe, expect, it } from 'vitest';
import { COUNTRIES, US_STATES } from '../../constants';
import { LocationType } from '../../types';
import { guessLocationType, lookupCoordinates } from '../places';

describe('places', () => {
  it('lists every country and state once, each with a point on the globe', () => {
    expect(new Set(COUNTRIES).size).toBe(COUNTRIES.length);
    expect(US_STATES).toHaveLength(50);
    for (const [names, type] of [[COUNTRIES, LocationType.COUNTRY], [US_STATES, LocationType.STATE]] as const) {
      for (const name of names) {
        const point = lookupCoordinates(name, type);
        expect(point, name).not.toBeNull();
        expect(Math.abs(point!.lat), name).toBeLessThanOrEqual(90);
        expect(Math.abs(point!.lng), name).toBeLessThanOrEqual(180);
      }
    }
  });

  it('knows everyday names for countries', () => {
    expect(lookupCoordinates('usa', LocationType.COUNTRY)).toEqual(lookupCoordinates('United States', LocationType.COUNTRY));
    expect(lookupCoordinates('Lisbon', LocationType.CITY)).toBeNull();
  });

  it('guesses the kind of place', () => {
    expect(guessLocationType('Japan')).toBe(LocationType.COUNTRY);
    expect(guessLocationType('oregon')).toBe(LocationType.STATE);
    expect(guessLocationType('Lisbon')).toBe(LocationType.CITY);
  });
});
