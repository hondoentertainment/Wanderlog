import React, { useMemo } from 'react';
import { LocationType, type AIRecommendation, type CompanionType, type SquadTrip, type TravelLocation, type UserProfile } from '../types';
import { formatVisitDate } from '../utils/dates';
import { matchesLocation, matchesSquad, NO_FILTER, type PlaceFilter } from '../utils/search';
import { Button } from './Button';
import { CompanionFilterChips } from './CompanionFilterChips';
import { Dashboard } from './Dashboard';
import { HighlightText } from './HighlightText';
import { StarRating } from './StarRating';
import { Timeline } from './Timeline';

const ICONS: Record<LocationType, string> = {
  [LocationType.COUNTRY]: '🌍',
  [LocationType.STATE]: '📍',
  [LocationType.CITY]: '🏙️',
  [LocationType.LANDMARK]: '🏛️',
};

export type SortOrder = 'date' | 'rating' | 'name';

const SORTS: Record<SortOrder, (a: TravelLocation, b: TravelLocation) => number> = {
  date: (a, b) => b.dateVisited.localeCompare(a.dateVisited),
  rating: (a, b) => b.rating - a.rating || b.dateVisited.localeCompare(a.dateVisited),
  name: (a, b) => a.name.localeCompare(b.name),
};

interface WorldViewProps {
  /** Places after the companion filter */
  locations: TravelLocation[];
  totalVisited: number;
  squadTrips: SquadTrip[];
  profile: UserProfile;
  filter: PlaceFilter;
  onFilterChange: (filter: PlaceFilter) => void;
  sortOrder: SortOrder;
  onSortChange: (order: SortOrder) => void;
  /** Places the AI search matched by meaning, or null when it has not run */
  semanticIds: string[] | null;
  suggestions: AIRecommendation[];
  companionFilter: CompanionType | null;
  onCompanionFilterChange: (companion: CompanionType | null) => void;
  onRefreshDNA: () => void;
  isLoadingDNA: boolean;
  onAdd: () => void;
  onImport: () => void;
  onOpen: (id: string) => void;
  onMap: (location: TravelLocation | null) => void;
  onLogWish: (location: TravelLocation) => void;
  onSaveSuggestion: (rec: AIRecommendation) => void;
  onOpenSquads: () => void;
}

const CARD = 'bg-[#1b2228] border border-[#2c3440] rounded-2xl p-6 flex flex-col gap-4 min-w-0';
const FIELD = 'bg-[#1b2228] border border-[#2c3440] rounded-full px-4 h-11 text-sm text-[#def]';

export const WorldView: React.FC<WorldViewProps> = ({
  locations,
  totalVisited,
  squadTrips,
  profile,
  filter,
  onFilterChange,
  sortOrder,
  onSortChange,
  semanticIds,
  suggestions,
  companionFilter,
  onCompanionFilterChange,
  onRefreshDNA,
  isLoadingDNA,
  onAdd,
  onImport,
  onOpen,
  onMap,
  onLogWish,
  onSaveSuggestion,
  onOpenSquads,
}) => {
  const visited = useMemo(() => locations.filter((l) => l.isVisited), [locations]);
  const isFiltered = filter.text !== '' || filter.type !== 'all' || filter.minRating > 0;

  const shown = useMemo(
    () =>
      locations
        .filter((l) => matchesLocation(l, filter) || Boolean(semanticIds?.includes(l.id)))
        .sort(SORTS[sortOrder]),
    [locations, filter, semanticIds, sortOrder],
  );
  const shownSquads = squadTrips.filter((t) => matchesSquad(t, filter) || Boolean(semanticIds?.includes(t.id)));
  const byMeaning = shown.filter((l) => !matchesLocation(l, filter)).length;

  if (locations.length === 0 && squadTrips.length === 0 && !companionFilter) {
    return (
      <div className="py-20 px-6 text-center border-2 border-dashed border-[#2c3440] rounded-3xl">
        <h2 className="text-3xl font-black text-white tracking-tight mb-3">Where have you been?</h2>
        <p className="text-[#9ab] mb-8 max-w-md mx-auto">
          Log a country, state, city or landmark. Each one goes on your map and into your stats. No account needed.
        </p>
        <Button className="mx-auto px-8 py-4 text-base rounded-xl bg-[#00e054] !text-[#14181c]" onClick={onAdd}>
          <i className="fas fa-plus" aria-hidden="true" /> Log your first place
        </Button>
        <Button variant="secondary" className="mx-auto mt-4 px-8 py-4 text-base rounded-xl" onClick={onImport}>
          <i className="fas fa-images" aria-hidden="true" /> Fill it from my photos
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <Dashboard locations={visited} dna={profile.dna} onRefreshDNA={onRefreshDNA} isLoadingDNA={isLoadingDNA} />

      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black text-white tracking-tight">Your world</h2>
            <p data-testid="memories-count" className="text-[#9ab] text-sm mt-1">
              {visited.length} {visited.length === 1 ? 'memory' : 'memories'}
              {companionFilter ? ` (${companionFilter})` : ''}
              {companionFilter && totalVisited !== visited.length ? `, ${totalVisited} total` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" className="h-11 rounded-full px-5" onClick={onImport}>
              <i className="fas fa-images" aria-hidden="true" /> Add from photos
            </Button>
            <Button variant="secondary" className="h-11 rounded-full px-5" onClick={() => onMap(null)}>
              <i className="fas fa-map" aria-hidden="true" /> Open map
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="search"
            aria-label="Filter your places"
            placeholder="Filter by name, note or high"
            value={filter.text}
            onChange={(e) => onFilterChange({ ...filter, text: e.target.value })}
            className={`${FIELD} flex-1 min-w-52`}
          />
          <select
            aria-label="Kind of place"
            value={filter.type}
            onChange={(e) => onFilterChange({ ...filter, type: e.target.value as PlaceFilter['type'] })}
            className={FIELD}
          >
            <option value="all">All kinds</option>
            <option value={LocationType.COUNTRY}>Countries</option>
            <option value={LocationType.STATE}>States</option>
            <option value={LocationType.CITY}>Cities</option>
            <option value={LocationType.LANDMARK}>Landmarks</option>
          </select>
          <select
            aria-label="Sort by"
            value={sortOrder}
            onChange={(e) => onSortChange(e.target.value as SortOrder)}
            className={FIELD}
          >
            <option value="date">Newest first</option>
            <option value="rating">Highest rated</option>
            <option value="name">A to Z</option>
          </select>
        </div>
        <CompanionFilterChips selected={companionFilter} onChange={onCompanionFilterChange} />
        {isFiltered && (
          <p className="text-sm text-[#9ab]">
            {shown.length + shownSquads.length} found
            {filter.minRating > 0 ? `, rated ${filter.minRating} or more` : ''}
            {byMeaning > 0 ? `, ${byMeaning} of them matched by Jules` : ''}.{' '}
            <button type="button" className="text-[#40bcf4] underline" onClick={() => onFilterChange(NO_FILTER)}>
              Clear
            </button>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {shown.map((item) => (
          <article key={item.id} data-testid="place-card" className={`${CARD} ${item.isVisited ? '' : 'border-[#40bcf4]/40'}`}>
            <div className="flex justify-between items-start gap-4">
              <div className="min-w-0">
                <p className={`text-xs font-bold capitalize mb-1 ${item.isVisited ? 'text-[#00e054]' : 'text-[#40bcf4]'}`}>
                  {item.isVisited ? item.type : `Wishlist ${item.type}`}
                </p>
                <h3 className="text-2xl font-black text-white tracking-tight break-words">
                  <HighlightText text={item.name} highlight={filter.text} />
                </h3>
              </div>
              {item.photoUrls?.[0] ? (
                <img src={item.photoUrls[0]} alt="" loading="lazy" className="w-14 h-14 rounded-xl object-cover shrink-0" />
              ) : (
                <span aria-hidden="true" className="text-2xl shrink-0">{ICONS[item.type]}</span>
              )}
            </div>
            {item.isVisited ? (
              <div className="flex items-center gap-4 text-sm text-[#9ab]">
                <StarRating rating={item.rating} size="sm" />
                {formatVisitDate(item.dateVisited, { month: 'short', year: 'numeric' })}
              </div>
            ) : (
              <p className="text-sm text-[#9ab] line-clamp-3">{item.wishlistData?.discoveryRationale ?? 'Saved for later.'}</p>
            )}
            <div className="flex gap-2 mt-auto">
              <Button variant="secondary" size="sm" onClick={() => onOpen(item.id)}>Open</Button>
              <Button variant="ghost" size="sm" onClick={() => onMap(item)}>Map</Button>
              {!item.isVisited && (
                <Button variant="ghost" size="sm" onClick={() => onLogWish(item)}>I went here</Button>
              )}
            </div>
          </article>
        ))}

        {shownSquads.map((trip) => (
          <article key={trip.id} className={`${CARD} border-[#40bcf4]/40`}>
            <div>
              <p className="text-xs font-bold text-[#40bcf4] mb-1">Squad trip to {trip.destination}</p>
              <h3 className="text-2xl font-black text-white tracking-tight break-words">
                <HighlightText text={trip.name} highlight={filter.text} />
              </h3>
            </div>
            <p className="text-sm text-[#9ab]">
              {trip.members.length > 0 ? trip.members.map((m) => m.name).join(', ') : 'Nobody added yet'}
            </p>
            <div className="mt-auto">
              <Button variant="secondary" size="sm" onClick={onOpenSquads}>Open squads</Button>
            </div>
          </article>
        ))}
      </div>

      {shown.length + shownSquads.length === 0 && (
        <p className="text-center text-[#9ab] py-8">Nothing here matches. Try fewer words or clear the filter.</p>
      )}

      {suggestions.length > 0 && (
        <section className="space-y-5">
          <h3 className="text-xl font-black text-white">Places Jules thinks you would like</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {suggestions.map((rec) => (
              <article key={rec.name} className={CARD}>
                <h4 className="text-xl font-black text-white">{rec.name}</h4>
                <p className="text-sm text-[#9ab]">{rec.reason}</p>
                <Button variant="secondary" size="sm" className="mt-auto" onClick={() => onSaveSuggestion(rec)}>
                  Save for later
                </Button>
              </article>
            ))}
          </div>
        </section>
      )}

      {visited.length > 1 && (
        <section>
          <h3 className="text-xl font-black text-white mb-4">Timeline</h3>
          <Timeline locations={visited} onOpen={(loc) => onOpen(loc.id)} />
        </section>
      )}
    </div>
  );
};
