# Wanderlog

A travel journal: log the countries, states, cities and landmarks you have been to, see them on a map, and plan the next trip with friends.

Live at https://wanderlog-travel-tracker.vercel.app

## What it does

| | |
|---|---|
| **Log places** | Rating, dates, highs, lows, notes and who came along. Type `go Lisbon` in the search box to start. Edit any time; deleting has an undo. |
| **Fill it from photos** | Pick photos, a folder, or a Google Maps Timeline export. Wanderlog reads where and when from the files, groups them into stays, leaves out home, and adds the ones you tick with their countries and states. The files are read in the browser and never uploaded. |
| **See them** | A map of every place, a timeline, a count out of 50 states and 197 countries, badges, and a card to download. |
| **Plan** | A bucket list, and squad trips with a shared activity list, costs split to the cent, and chat. |
| **Share** | One trip by link, public or friends only. Comparing places with friends is off until you turn it on. |
| **Ask Jules** | An AI travel helper (Gemini) for questions, suggestions, three-day itineraries, and reading a place from a photo. When it is not available the app says so. |

No account is needed: places are kept in the browser, and a backup file can be downloaded and restored from the profile page. Signing in moves them to the account and adds photos, sharing, friends and squad chat. The app installs on a phone and works offline.

## Run it

```bash
npm install
cp .env.example .env.local   # optional, see below
npm run dev                  # http://localhost:3000
```

Without Firebase settings the app runs in guest mode. Without a Gemini key everything but Jules works.

| Variable | For |
|---|---|
| `VITE_FIREBASE_*` | Accounts and sync |
| `GEMINI_API_KEY` | Jules. Server only: the browser calls `/api/gemini`, which holds the key, checks the origin and limits use |
| `VITE_ENABLE_DEMOS=true` | Shows the simulated concept screens (AR, mesh, creator and agency portals, autopilot). They are mock-ups with invented data, so they are off by default |

`.env.example` lists the rest.

## Test it

```bash
npm run verify          # types, unit tests, build, browser tests (desktop and phone)
npm run test:emulator   # security rules and signed-in journeys on local Firebase emulators; needs Java 25
```

The browser tests use sample places and never call OpenStreetMap, Gemini or a real Firebase project.

## How it is built

React 19, TypeScript, Vite and Tailwind, with Firebase for accounts, data and photos, Leaflet for the map, and Vercel for hosting and the two server functions.

```
App.tsx               Journal shell: which view is open, and what each action does
hooks/useTravelData   Loads and saves the travel record, for guests and accounts
components/           Views
services/             Firebase, AI, geocoding, backups
utils/                Dates, search, expense splitting, place lookup
data/places.ts        Positions of countries and states
data/cities.json      7,342 towns, for naming places found in photos
api/                  Gemini proxy and push notifications
firestore.rules       Who can read and write what
```

`useTravelData` never saves until the record has loaded. A failed load shows a retry screen, so it cannot be mistaken for an empty account and written over the real one.

## Deploy

Vercel builds the site. **Firestore rules deploy separately**, by hand: see [docs/DEPLOY.md](docs/DEPLOY.md).

Country, state and town positions come from Natural Earth and the US Census Bureau (public domain). City lookups use [OpenStreetMap](https://www.openstreetmap.org/copyright).
