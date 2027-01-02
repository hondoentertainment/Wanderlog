/** Reads where and when from files the person picks. Everything happens in the browser. */

export interface Sighting {
  lat: number;
  lng: number;
  /** Local day, YYYY-MM-DD */
  date: string;
}

const PHOTO_HEAD_BYTES = 256 * 1024;

const validPoint = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);

const validDay = (day: string) =>
  /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(day);

interface Tag {
  type: number;
  count: number;
  /** Where the value starts, already resolved for long values */
  at: number;
}

/** Position and day from a block of EXIF (TIFF) data, or null when either is missing. */
function readExif(view: DataView, start: number): Sighting | null {
  const order = view.getUint16(start);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const little = order === 0x4949;
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  if (u16(start + 2) !== 42) return null;

  const SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const readDirectory = (offset: number): Map<number, Tag> => {
    const tags = new Map<number, Tag>();
    const base = start + offset;
    const entries = u16(base);
    for (let i = 0; i < entries; i++) {
      const entry = base + 2 + i * 12;
      const type = u16(entry + 2);
      const count = u32(entry + 4);
      const long = (SIZES[type] ?? 1) * count > 4;
      tags.set(u16(entry), { type, count, at: long ? start + u32(entry + 8) : entry + 8 });
    }
    return tags;
  };
  const ascii = (tag?: Tag) => {
    if (!tag) return '';
    let out = '';
    for (let i = 0; i < Math.min(tag.count, 40); i++) {
      const code = view.getUint8(tag.at + i);
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
    return out;
  };
  const degrees = (tag?: Tag) => {
    if (!tag || tag.type !== 5 || tag.count < 2) return NaN;
    let total = 0;
    for (let i = 0; i < Math.min(tag.count, 3); i++) {
      const bottom = u32(tag.at + i * 8 + 4);
      if (bottom) total += u32(tag.at + i * 8) / bottom / 60 ** i;
      else if (i === 0) return NaN;
    }
    return total;
  };

  const main = readDirectory(u32(start + 4));
  const exifAt = main.get(0x8769);
  const gpsAt = main.get(0x8825);
  if (!gpsAt) return null;
  const gps = readDirectory(u32(gpsAt.at));
  const exif = exifAt ? readDirectory(u32(exifAt.at)) : undefined;

  const lat = degrees(gps.get(2)) * (ascii(gps.get(1)) === 'S' ? -1 : 1);
  const lng = degrees(gps.get(4)) * (ascii(gps.get(3)) === 'W' ? -1 : 1);
  const taken = ascii(exif?.get(0x9003)) || ascii(exif?.get(0x9004)) || ascii(main.get(0x0132));
  const date = taken.slice(0, 10).replaceAll(':', '-');
  return validPoint(lat, lng) && validDay(date) ? { lat, lng, date } : null;
}

/** Finds the EXIF block in a JPEG, HEIC, PNG or WebP file and reads it. */
export function sightingFromPhoto(bytes: ArrayBuffer): Sighting | null {
  const view = new DataView(bytes);
  for (let at = 0; at + 14 < view.byteLength; at++) {
    // A TIFF header: II*\0 or MM\0*, which every EXIF block starts with.
    const head = view.getUint32(at);
    if (head !== 0x49492a00 && head !== 0x4d4d002a) continue;
    try {
      const found = readExif(view, at);
      if (found) return found;
    } catch (error) {
      // Those four bytes can also turn up by chance, so keep looking.
      if (!(error instanceof RangeError)) throw error;
    }
  }
  return null;
}

/** "48.85°, 2.35°", "geo:48.85,2.35" or degrees times ten million. */
function readPoint(value: unknown): [number, number] | null {
  if (typeof value === 'string') {
    const numbers = value.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    return numbers.length >= 2 ? [numbers[0], numbers[1]] : null;
  }
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (typeof v.latitudeE7 === 'number' && typeof v.longitudeE7 === 'number') return [v.latitudeE7 / 1e7, v.longitudeE7 / 1e7];
    if (v.latLng) return readPoint(v.latLng);
  }
  return null;
}

function daysBetween(first: string, last: string): string[] {
  const days: string[] = [];
  const end = Date.parse(last);
  for (let t = Date.parse(first); t <= end && days.length < 60; t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

/** Google Maps Timeline exports: Android, iPhone, and the older Takeout files. */
export function sightingsFromTimeline(json: string): Sighting[] {
  const root = JSON.parse(json) as Record<string, unknown> | unknown[];
  const entries = Array.isArray(root) ? root : ((root.semanticSegments ?? root.timelineObjects) as unknown);
  if (!Array.isArray(entries)) return [];
  const found: Sighting[] = [];
  for (const raw of entries) {
    const entry = raw as Record<string, Record<string, unknown> | string | undefined> | null;
    const visit = (entry?.visit ?? entry?.placeVisit) as Record<string, unknown> | undefined;
    if (!entry || !visit) continue;
    const candidate = visit.topCandidate as Record<string, unknown> | undefined;
    const point = readPoint(candidate?.placeLocation ?? visit.location);
    const duration = visit.duration as Record<string, unknown> | undefined;
    const first = String(entry.startTime ?? duration?.startTimestamp ?? '').slice(0, 10);
    const last = String(entry.endTime ?? duration?.endTimestamp ?? '').slice(0, 10);
    if (!point || !validPoint(point[0], point[1]) || !validDay(first)) continue;
    for (const date of validDay(last) && last > first ? daysBetween(first, last) : [first]) {
      found.push({ lat: point[0], lng: point[1], date });
    }
  }
  return found;
}

export interface ReadResult {
  sightings: Sighting[];
  /** Photos read */
  photos: number;
  /** Photos that did not say where or when */
  unplaced: number;
  /** Files that were not photos or a Timeline export */
  ignored: number;
}

async function readPhotoFile(file: File): Promise<Sighting | null> {
  const head = sightingFromPhoto(await file.slice(0, PHOTO_HEAD_BYTES).arrayBuffer());
  // iPhones may store the details at the end of a HEIC file.
  if (head || file.size <= PHOTO_HEAD_BYTES || !/\.(heic|heif|png|webp)$/i.test(file.name)) return head;
  return sightingFromPhoto(await file.arrayBuffer());
}

export async function readTravelFiles(files: File[], onProgress: (done: number) => void): Promise<ReadResult> {
  const result: ReadResult = { sightings: [], photos: 0, unplaced: 0, ignored: 0 };
  let next = 0;
  let done = 0;
  const work = async () => {
    while (next < files.length) {
      const file = files[next++];
      try {
        if (/\.json$/i.test(file.name)) {
          const found = sightingsFromTimeline(await file.text());
          if (found.length) result.sightings.push(...found);
          else result.ignored++;
        } else if (/\.(jpe?g|heic|heif|png|webp)$/i.test(file.name) || file.type.startsWith('image/')) {
          result.photos++;
          const found = await readPhotoFile(file);
          if (found) result.sightings.push(found);
          else result.unplaced++;
        } else result.ignored++;
      } catch {
        result.ignored++;
      }
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  return result;
}
