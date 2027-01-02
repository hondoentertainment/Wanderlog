import React, { useMemo, useRef, useState } from 'react';
import { readTravelFiles, type ReadResult } from '../services/travelHistory';
import type { TravelLocation } from '../types';
import { formatVisitDate } from '../utils/dates';
import { alreadyLogged, buildHistory, createCityFinder, renameStay, toLocations, type CityData, type Stay } from '../utils/trips';
import { Button } from './Button';

interface ImportTravelsProps {
  locations: TravelLocation[];
  onImport: (places: TravelLocation[]) => void;
  onCancel: () => void;
}

const PANEL = 'bg-[#1b2228] border border-[#2c3440] rounded-2xl p-6';
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

function when({ first, last }: Stay): string {
  return first === last ? formatVisitDate(first) : `${formatVisitDate(first)} to ${formatVisitDate(last)}`;
}

export const ImportTravels: React.FC<ImportTravelsProps> = ({ locations, onImport, onCancel }) => {
  const photosInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ReadResult | null>(null);
  const [cities, setCities] = useState<CityData | null>(null);
  const [failed, setFailed] = useState(false);
  const [notHome, setNotHome] = useState<ReadonlySet<string>>(new Set());
  const [renamed, setRenamed] = useState<Readonly<Record<string, string>>>({});
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());

  const history = useMemo(() => {
    if (!result || !cities) return null;
    const { stays, homes } = buildHistory(result.sightings, createCityFinder(cities), notHome);
    const fresh = stays.filter((s) => !alreadyLogged(s, locations));
    return { homes, fresh, known: stays.length - fresh.length };
  }, [result, cities, notHome, locations]);

  const read = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.length === 0) return;
    setFailed(false);
    setProgress({ done: 0, total: files.length });
    try {
      const [data, found] = await Promise.all([
        import('../data/cities.json').then((m) => m.default as unknown as CityData),
        readTravelFiles(files, (done) => {
          if (done % 25 === 0 || done === files.length) setProgress({ done, total: files.length });
        }),
      ]);
      setCities(data);
      setSkipped(new Set());
      setRenamed({});
      setResult(found);
    } catch {
      setFailed(true);
    } finally {
      setProgress(null);
    }
  };

  const chosen = history?.fresh.filter((s) => !skipped.has(s.id)) ?? [];
  const toggle = (id: string) => {
    const next = new Set(skipped);
    if (!next.delete(id)) next.add(id);
    setSkipped(next);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-3xl font-black text-white tracking-tight">Fill your journal from your photos</h2>
        <p className="text-[#9ab] mt-2">
          Photos remember where and when they were taken. Pick as many as you like and Wanderlog works out your trips. The
          files are read on this device. Nothing is uploaded.
        </p>
      </div>

      <div className={`${PANEL} space-y-4`}>
        <div className="flex flex-wrap gap-3">
          <Button className="px-5 h-11" isLoading={Boolean(progress)} onClick={() => photosInput.current?.click()}>
            Choose files
          </Button>
          <Button variant="secondary" className="px-5 h-11 hidden md:flex" disabled={Boolean(progress)} onClick={() => folderInput.current?.click()}>
            Choose a folder
          </Button>
          <Button variant="ghost" className="px-5 h-11" onClick={onCancel}>Cancel</Button>
        </div>
        <input
          ref={photosInput}
          type="file"
          multiple
          hidden
          data-testid="travel-files"
          // Extensions, not image/*: Android hides the location from photos picked as images.
          accept=".jpg,.jpeg,.heic,.heif,.png,.webp,.json"
          onChange={(e) => {
            void read(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={folderInput}
          type="file"
          multiple
          hidden
          {...{ webkitdirectory: '' }}
          onChange={(e) => {
            void read(e.target.files);
            e.target.value = '';
          }}
        />
        <p role="status" className="text-sm text-[#9ab]">
          {progress && `Reading ${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}`}
          {failed && 'Those files could not be read. Check your connection and try again.'}
        </p>
        <details className="text-sm text-[#9ab]">
          <summary className="cursor-pointer text-[#def]">Nothing found, or want years at once?</summary>
          <ul className="list-disc pl-5 mt-3 space-y-2">
            <li>On an iPhone, tap Options in the photo picker and turn Location on.</li>
            <li>A phone may hide the location from websites. Choosing the same photos on a computer works best.</li>
            <li>Photos saved from chat apps and social media usually have the place removed.</li>
            <li>
              Google Maps Timeline works too. In your phone's settings, find Location, then Timeline, and export it. Then
              choose that file here.
            </li>
          </ul>
        </details>
      </div>

      {history && result && (
        <section className="space-y-5" aria-label="What was found">
          <div>
            <h3 className="text-2xl font-black text-white">
              {history.fresh.length > 0 ? `${plural(history.fresh.length, 'stay')} found` : 'No new trips found'}
            </h3>
            <p className="text-sm text-[#9ab] mt-1">
              {[
                result.photos > 0 && `${plural(result.photos, 'photo')} read`,
                result.unplaced > 0 && `${result.unplaced.toLocaleString()} without a place or date`,
                history.known > 0 && `${plural(history.known, 'stay')} already in your journal`,
                result.ignored > 0 && `${plural(result.ignored, 'other file')} skipped`,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          </div>

          {history.homes.map((home) => (
            <div key={home.key} className={`${PANEL} flex flex-wrap items-center justify-between gap-3 !py-4`}>
              <p className="text-[#def]">
                {home.name} looks like home, so it is left out.
              </p>
              <Button variant="secondary" size="sm" onClick={() => setNotHome(new Set([...notHome, home.key]))}>
                {home.name} isn't home
              </Button>
            </div>
          ))}

          {history.fresh.length > 0 && (
            <>
              <ul className="divide-y divide-[#2c3440] border border-[#2c3440] rounded-2xl bg-[#1b2228]">
                {history.fresh.map((stay) => (
                  <li key={stay.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                    <label className="flex flex-1 basis-60 items-center gap-4 cursor-pointer">
                      <input
                        type="checkbox"
                        className="w-5 h-5 shrink-0 accent-[#00e054]"
                        checked={!skipped.has(stay.id)}
                        onChange={() => toggle(stay.id)}
                      />
                      <span className="min-w-0">
                        <span className="block text-white font-bold break-words">
                          {stay.city.name} <span className="text-[#9ab] font-normal">{stay.city.region}</span>
                        </span>
                        <span className="block text-sm text-[#9ab]">{when(stay)}</span>
                        {stay.city.border && <span className="block text-sm text-[#ffb454]">Close to a border. Check the country.</span>}
                      </span>
                    </label>
                    <select
                      aria-label={`Town for ${stay.city.name}, ${when(stay)}`}
                      value={renamed[stay.id] ?? ''}
                      onChange={(e) => setRenamed({ ...renamed, [stay.id]: e.target.value })}
                      className="h-10 w-44 rounded-lg bg-[#14181c] border border-[#2c3440] px-3 text-sm text-[#def]"
                    >
                      <option value="">{stay.city.name}</option>
                      {stay.city.nearby.map((town) => (
                        <option key={town.key} value={town.key}>{town.name}, {town.region}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-[#9ab]">
                Towns are the nearest of about 7,300, so pick another where it guessed wrong. New countries and states are added too. You can
                rate and edit each place later.
              </p>
              <Button
                className="px-6 h-12 rounded-xl"
                disabled={chosen.length === 0}
                onClick={() => onImport(toLocations(chosen.map((s) => renameStay(s, renamed[s.id])), locations))}
              >
                Add {plural(chosen.length, 'stay')}
              </Button>
            </>
          )}
        </section>
      )}
    </div>
  );
};
