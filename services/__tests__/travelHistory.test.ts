// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readTravelFiles, sightingFromPhoto, sightingsFromTimeline } from '../travelHistory';

const fixture = (name: string) => {
  const file = readFileSync(`test/fixtures/${name}.jpg`);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};

describe('reading a photo', () => {
  it('finds where and when, in every hemisphere', () => {
    const lisbon = sightingFromPhoto(fixture('lisbon-1'))!;
    expect(lisbon.date).toBe('2025-05-03');
    expect(lisbon.lat).toBeCloseTo(38.7139, 3);
    expect(lisbon.lng).toBeCloseTo(-9.1394, 3);
    const sydney = sightingFromPhoto(fixture('sydney'))!;
    expect(sydney.lat).toBeCloseTo(-33.8568, 3);
    expect(sydney.lng).toBeCloseTo(151.2153, 3);
  });

  it('returns null for photos with no place, and for damaged files', () => {
    expect(sightingFromPhoto(fixture('no-place'))).toBeNull();
    expect(sightingFromPhoto(new ArrayBuffer(0))).toBeNull();
    const whole = fixture('lisbon-1');
    for (let end = 0; end < whole.byteLength; end += 7) expect(() => sightingFromPhoto(whole.slice(0, end))).not.toThrow();
  });
});

describe('reading files', () => {
  it('looks at the end of a large HEIC and counts what it could not use', async () => {
    const files = [
      new File([new Uint8Array(400_000), fixture('sydney')], 'IMG_1.HEIC'),
      new File([fixture('no-place')], 'b.jpg'),
      new File(['hello'], 'notes.txt'),
      new File(['{'], 'broken.json'),
    ];
    const result = await readTravelFiles(files, () => undefined);
    expect(result.sightings.map((s) => s.date)).toEqual(['2024-11-20']);
    expect([result.photos, result.unplaced, result.ignored]).toEqual([2, 1, 2]);
  });
});

describe('Google Timeline exports', () => {
  it('reads the Android, iPhone and older formats', () => {
    const android = { semanticSegments: [
      { startTime: '2025-05-03T22:00:00.000+01:00', endTime: '2025-05-05T09:00:00.000+01:00', visit: { topCandidate: { placeLocation: { latLng: '38.7139°, -9.1394°' } } } },
      { startTime: '2025-05-05T09:00:00.000+01:00', activity: {} },
    ] };
    const iphone = [{ startTime: '2025-05-03T22:00:00Z', endTime: '2025-05-03T23:00:00Z', visit: { topCandidate: { placeLocation: 'geo:38.713900,-9.139400' } } }];
    const older = { timelineObjects: [{ placeVisit: { location: { latitudeE7: 387139000, longitudeE7: -91394000 }, duration: { startTimestamp: '2025-05-03T22:00:00Z', endTimestamp: '2025-05-03T23:00:00Z' } } }] };
    expect(sightingsFromTimeline(JSON.stringify(android)).map((s) => s.date)).toEqual(['2025-05-03', '2025-05-04', '2025-05-05']);
    for (const file of [iphone, older]) expect(sightingsFromTimeline(JSON.stringify(file))).toEqual([{ lat: 38.7139, lng: -9.1394, date: '2025-05-03' }]);
    expect(sightingsFromTimeline('{"other":1}')).toEqual([]);
  });
});
