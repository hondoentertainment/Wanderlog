import { describe, expect, it } from 'vitest';
import { LocationType, type TravelLocation } from '../../types';
import { matchesLocation, parseSearch } from '../search';

const place = (patch: Partial<TravelLocation>): TravelLocation => ({
  id: '1', name: 'Lisbon', type: LocationType.CITY, rating: 4, likes: ['Pastel de nata'], dislikes: [],
  dateVisited: '2024-05-01', isVisited: true, ...patch,
});

describe('search', () => {
  it('reads ratings and kinds of place out of a phrase', () => {
    expect(parseSearch('5 star cities')).toEqual({ text: '', type: LocationType.CITY, minRating: 5 });
    expect(parseSearch('countries beach')).toEqual({ text: 'beach', type: LocationType.COUNTRY, minRating: 0 });
  });

  it('leaves place names alone', () => {
    expect(parseSearch('Mexico City')).toEqual({ text: 'Mexico City', type: 'all', minRating: 0 });
  });

  it('looks in names, notes, highs and lows', () => {
    const find = (query: string, patch = {}) => matchesLocation(place(patch), parseSearch(query));
    expect(find('lisb')).toBe(true);
    expect(find('pastel')).toBe(true);
    expect(find('tram', { notes: 'Rode the tram' })).toBe(true);
    expect(find('5 stars')).toBe(false);
    expect(find('countries')).toBe(false);
  });
});
