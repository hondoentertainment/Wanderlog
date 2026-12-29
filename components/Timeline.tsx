import React from 'react';
import type { TravelLocation } from '../types';
import { formatVisitDate, visitYear } from '../utils/dates';

interface TimelineProps {
  locations: TravelLocation[];
  onOpen: (location: TravelLocation) => void;
}

/** Visits left to right, oldest first, with the year shown where it changes. */
export const Timeline: React.FC<TimelineProps> = ({ locations, onOpen }) => {
  const sorted = [...locations].sort((a, b) => a.dateVisited.localeCompare(b.dateVisited));
  return (
    <ol className="flex overflow-x-auto pb-4" tabIndex={0} aria-label="Visits, oldest first">
      {sorted.map((loc, i) => {
        const year = visitYear(loc.dateVisited);
        const isNewYear = i === 0 || visitYear(sorted[i - 1].dateVisited) !== year;
        return (
          <li key={loc.id} className="shrink-0 min-w-28 max-w-40 pr-6">
            <p className="h-6 text-sm font-bold text-[#00e054]">{isNewYear ? year : ''}</p>
            <div className="relative h-4 -mr-6 flex items-center" aria-hidden="true">
              <span className="absolute inset-x-0 h-px bg-[#456]" />
              <span className="relative w-3 h-3 rounded-full bg-[#00e054]" />
            </div>
            <button type="button" onClick={() => onOpen(loc)} className="mt-2 text-left group w-full">
              <span className="block text-sm font-bold text-white group-hover:text-[#00e054] break-words">{loc.name}</span>
              <span className="block text-xs text-[#9ab]">
                {formatVisitDate(loc.dateVisited, { month: 'short', day: 'numeric' })}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
};
