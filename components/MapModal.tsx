import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { TravelLocation } from '../types';
import { findCoordinates } from '../services/geocode';
import { lookupCoordinates } from '../utils/places';
import { useToast } from './Toast';

type Coordinates = NonNullable<TravelLocation['coordinates']>;

interface MapModalProps {
  /** The place to centre on, or null to fit every place that has a position. */
  location: TravelLocation | null;
  allLocations: TravelLocation[];
  onClose: () => void;
  onLocated: (id: string, coordinates: Coordinates) => void;
}

const VISITED = '#00e054';
const WISHLIST = '#40bcf4';

export function positionOf(location: TravelLocation): Coordinates | null {
  return location.coordinates ?? lookupCoordinates(location.name, location.type);
}

export const MapModal: React.FC<MapModalProps> = ({ location, allLocations, onClose, onLocated }) => {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const { showToast } = useToast();
  const [placing, setPlacing] = useState(false);
  const [finding, setFinding] = useState(false);
  const position = location ? positionOf(location) : null;
  const missing = Boolean(location && !position);
  const unplaced = location ? [] : allLocations.filter((place) => !positionOf(place));
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, { worldCopyJump: true }).setView([20, 0], 2);
    map.current = instance;
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 19,
    }).addTo(instance);
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const layer = L.layerGroup().addTo(instance);
    const points: L.LatLngTuple[] = [];
    for (const place of allLocations) {
      const at = positionOf(place);
      if (!at) continue;
      points.push([at.lat, at.lng]);
      const selected = place.id === location?.id;
      const label = document.createElement('span');
      label.textContent = place.name;
      const marker = L.circleMarker([at.lat, at.lng], {
        radius: selected ? 11 : 7,
        color: '#14181c',
        weight: 2,
        fillColor: place.isVisited ? VISITED : WISHLIST,
        fillOpacity: 1,
      })
        .bindTooltip(label)
        .addTo(layer);
      if (selected) marker.openTooltip();
    }
    if (position) instance.setView([position.lat, position.lng], position.zoom ?? 9);
    else if (!location && points.length > 0) instance.fitBounds(points, { padding: [40, 40], maxZoom: 6 });
    return () => {
      layer.remove();
    };
  }, [allLocations, location, position?.lat, position?.lng, position?.zoom]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !placing || !location) return;
    const place = (event: L.LeafletMouseEvent) => {
      const { lat, lng } = event.latlng.wrap();
      onLocated(location.id, { lat, lng, zoom: Math.max(instance.getZoom(), 9) });
      setPlacing(false);
    };
    instance.on('click', place);
    return () => {
      instance.off('click', place);
    };
  }, [placing, location, onLocated]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const findPlace = async () => {
    if (!location) return;
    setFinding(true);
    const found = await findCoordinates(location.name, location.type);
    setFinding(false);
    if (found) {
      onLocated(location.id, found);
    } else {
      showToast(`Could not find ${location.name}. Tap its spot on the map instead.`, 'info');
      setPlacing(true);
    }
  };

  const findAll = async () => {
    setFinding(true);
    const notFound: string[] = [];
    for (const [index, place] of unplaced.entries()) {
      // OpenStreetMap allows one lookup a second.
      if (index > 0) await new Promise((resolve) => setTimeout(resolve, 1100));
      if (closed.current) return;
      const found = await findCoordinates(place.name, place.type);
      if (found) onLocated(place.id, found);
      else notFound.push(place.name);
    }
    setFinding(false);
    if (notFound.length > 0) showToast(`Could not find ${notFound.join(', ')}. Open each one's map to place it.`, 'info');
  };

  const title = location ? location.name : 'Your places';

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6 bg-black/80">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Map: ${title}`}
        className="bg-[#14181c] w-full max-w-4xl h-[80dvh] rounded-xl border border-[#2c3440] overflow-hidden flex flex-col"
      >
        <div className="p-4 flex justify-between items-center gap-4 bg-[#1b2228] border-b border-[#2c3440]">
          <h2 className="text-lg font-black text-white truncate">{title}</h2>
          <div className="flex items-center gap-2 shrink-0">
            {location && !missing && !placing && (
              <button
                type="button"
                onClick={() => setPlacing(true)}
                className="px-3 py-2 text-xs font-bold text-[#9ab] hover:text-white"
              >
                Move pin
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close map"
              className="w-10 h-10 rounded bg-[#2c3440] text-[#9ab] hover:text-white"
            >
              <i className="fas fa-times" aria-hidden="true" />
            </button>
          </div>
        </div>

        {(missing || placing) && (
          <div className="px-4 py-3 bg-[#1b2228] border-b border-[#2c3440] flex flex-wrap items-center justify-between gap-3 text-sm text-[#def]">
            <span>
              {placing
                ? `Tap the map where ${title} is.`
                : `${title} does not have a spot on the map yet.`}
            </span>
            <span className="flex gap-2">
              {placing ? (
                <button type="button" onClick={() => setPlacing(false)} className="px-3 py-2 text-xs font-bold text-[#9ab]">
                  Cancel
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={findPlace}
                    disabled={finding}
                    className="px-3 py-2 text-xs font-bold rounded bg-[#00e054] text-[#14181c] disabled:opacity-60"
                  >
                    {finding ? 'Looking…' : 'Find it for me'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlacing(true)}
                    className="px-3 py-2 text-xs font-bold rounded bg-[#2c3440] text-white"
                  >
                    Place it myself
                  </button>
                </>
              )}
            </span>
          </div>
        )}

        {unplaced.length > 0 && (
          <div className="px-4 py-3 bg-[#1b2228] border-b border-[#2c3440] flex flex-wrap items-center justify-between gap-3 text-sm text-[#def]">
            <span>
              {unplaced.length} {unplaced.length === 1 ? 'place is' : 'places are'} not on the map yet.
            </span>
            <button
              type="button"
              onClick={findAll}
              disabled={finding}
              className="px-3 py-2 text-xs font-bold rounded bg-[#00e054] text-[#14181c] disabled:opacity-60"
            >
              {finding ? 'Looking…' : unplaced.length === 1 ? 'Find it' : 'Find them'}
            </button>
          </div>
        )}

        <div ref={container} data-testid="map" className="flex-1 bg-[#0a0a0a]" />
      </div>
    </div>
  );
};
