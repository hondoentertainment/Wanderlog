import { COUNTRY_POINTS, US_STATE_POINTS } from './data/places';

export const STORAGE_KEY = 'wanderlog_data';

export const US_STATES = US_STATE_POINTS.map(([name]) => name);

export const COUNTRIES = COUNTRY_POINTS.map(([name]) => name);
