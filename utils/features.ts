/**
 * Pitch demos that only simulate a feature: agency portal, AR lens, "auto-exec" bookings,
 * watch HUD, hotel shares, flight prices, mesh sync, Instagram sync and Wanderlog Pro.
 * Nothing behind this flag talks to a real service, so it is off unless a demo build asks for it.
 */
export const demosEnabled = import.meta.env.VITE_ENABLE_DEMOS === 'true';
