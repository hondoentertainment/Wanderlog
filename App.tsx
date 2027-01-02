import React, { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import type { AIRecommendation, CompanionType, SquadTrip, StorageData, TravelLocation, TravelMuseInsight, UserProfile } from './types';
import { useAuth } from './contexts/AuthContext';
import { useTravelData } from './hooks/useTravelData';
import { recordSocialActivity } from './services/activityFeedService';
import { findCoordinates } from './services/geocode';
import { analyzeLogImage, analyzeVoiceCommand, generateTravelDNA, getAIRecommendations, getTravelMuseInsights, performSemanticSearch } from './services/geminiService';
import { publishLocation, shouldPublishToDiscoveryFeed, unpublishLocation } from './services/publicLocationService';
import { squadTripService } from './services/squadTripService';
import { getCachedTravelDNA, setCachedTravelDNA } from './utils/dnaCache';
import { demosEnabled } from './utils/features';
import { filterLocationsByCompanion } from './utils/filterByCompanion';
import { guessLocationType } from './utils/places';
import { NO_FILTER, parseSearch, type PlaceFilter } from './utils/search';
import { parseSquadJoinCode } from './utils/squadJoinCode';
import { Button } from './components/Button';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import type { AppView } from './components/navigation';
import { DashboardShimmer } from './components/Shimmer';
import { useToast } from './components/Toast';
import { WorldView, type SortOrder } from './components/WorldView';

const AchievementStats = lazy(() => import('./components/StatsView').then((m) => ({ default: m.StatsView })));
const AgencyPortal = lazy(() => import('./components/AgencyPortal').then((m) => ({ default: m.AgencyPortal })));
const AskJules = lazy(() => import('./components/AskJules').then((m) => ({ default: m.AskJules })));
const BucketList = lazy(() => import('./components/BucketList').then((m) => ({ default: m.BucketList })));
const CollaborativeList = lazy(() => import('./components/CollaborativeList').then((m) => ({ default: m.CollaborativeList })));
const CollaborativeListsOverview = lazy(() => import('./components/CollaborativeList').then((m) => ({ default: m.CollaborativeListsOverview })));
const CreatorDashboard = lazy(() => import('./components/CreatorDashboard').then((m) => ({ default: m.CreatorDashboard })));
const DemoTools = lazy(() => import('./components/DemoTools').then((m) => ({ default: m.DemoTools })));
const DiscoveryFeed = lazy(() => import('./components/DiscoveryFeed').then((m) => ({ default: m.DiscoveryFeed })));
const DiscoveryIntelligence = lazy(() => import('./components/DiscoveryIntelligence').then((m) => ({ default: m.DiscoveryIntelligence })));
const FriendsHub = lazy(() => import('./components/FriendsHub').then((m) => ({ default: m.FriendsHub })));
const ImportTravels = lazy(() => import('./components/ImportTravels').then((m) => ({ default: m.ImportTravels })));
const LocationForm = lazy(() => import('./components/LocationForm').then((m) => ({ default: m.LocationForm })));
const Login = lazy(() => import('./components/Login').then((m) => ({ default: m.Login })));
const MapModal = lazy(() => import('./components/MapModal').then((m) => ({ default: m.MapModal })));
const MemoryDetail = lazy(() => import('./components/MemoryDetail').then((m) => ({ default: m.MemoryDetail })));
const Profile = lazy(() => import('./components/Profile').then((m) => ({ default: m.Profile })));
const PwaPrompt = lazy(() => import('./components/PwaPrompt').then((m) => ({ default: m.PwaPrompt })));
const Recommendations = lazy(() => import('./components/Recommendations').then((m) => ({ default: m.Recommendations })));
const ShareModal = lazy(() => import('./components/ShareModal').then((m) => ({ default: m.ShareModal })));
const SharedTripView = lazy(() => import('./components/SharedTripView').then((m) => ({ default: m.SharedTripView })));
const SquadHub = lazy(() => import('./components/SquadHub').then((m) => ({ default: m.SquadHub })));
const TravelMuse = lazy(() => import('./components/TravelMuse').then((m) => ({ default: m.TravelMuse })));

type Coordinates = NonNullable<TravelLocation['coordinates']>;

/** What the place form is for: a new place, one with details filled in, or an edit. */
type FormMode =
  | { kind: 'new'; prefill: Partial<TravelLocation> | null; fromWishId?: string }
  | { kind: 'edit'; id: string };

const NEW_PLACE: FormMode = { kind: 'new', prefill: null };

function sharedTripIdFromPath(): string | null {
  return /^\/shared\/([^/]+)/.exec(window.location.pathname)?.[1] ?? null;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const FullPage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-dvh bg-[#14181c] flex flex-col items-center justify-center gap-6 p-6 text-center text-[#9ab]">
    {children}
  </div>
);

const Journal: React.FC = () => {
  const { showToast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.uid ?? null;

  const { data, setData, status, retry } = useTravelData({
    userId,
    authLoading,
    onJoined: (count) => showToast(`${count} ${count === 1 ? 'place' : 'places'} added to your account`, 'success'),
    onSaveFailed: () => showToast('Your last change could not be saved. Keep this page open and try again.', 'error'),
  });
  const { locations, profile, savedRecommendations, squadTrips } = data;

  const [currentView, setCurrentView] = useState<AppView>('history');
  const [formMode, setFormMode] = useState<FormMode>(NEW_PLACE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapTarget, setMapTarget] = useState<{ id: string | null } | null>(null);
  const [shareTrip, setShareTrip] = useState<TravelLocation | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [sharedListId, setSharedListId] = useState<string | null>(null);

  const [filter, setFilter] = useState<PlaceFilter>(NO_FILTER);
  const [sortOrder, setSortOrder] = useState<SortOrder>('date');
  const [companionFilter, setCompanionFilter] = useState<CompanionType | null>(null);
  const [semanticIds, setSemanticIds] = useState<string[] | null>(null);
  const [suggestions, setSuggestions] = useState<AIRecommendation[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [isLoadingDNA, setIsLoadingDNA] = useState(false);
  const [insights, setInsights] = useState<TravelMuseInsight[]>([]);
  const [isLoadingInsights, setIsLoadingInsights] = useState(false);
  const [julesQuestion, setJulesQuestion] = useState<string | null>(null);

  const visibleLocations = useMemo(
    () => filterLocationsByCompanion(locations, companionFilter),
    [locations, companionFilter],
  );
  const visited = useMemo(() => locations.filter((l) => l.isVisited), [locations]);
  const selected = locations.find((l) => l.id === selectedId) ?? null;

  const update = useCallback(
    (change: (current: StorageData) => Partial<StorageData>) => setData((current) => ({ ...current, ...change(current) })),
    [setData],
  );
  const setProfile = (next: UserProfile) => update(() => ({ profile: { ...next, searchName: next.name.trim().toLowerCase() } }));
  const patchLocation = useCallback(
    (id: string, patch: Partial<TravelLocation>) =>
      update((d) => ({ locations: d.locations.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
    [update],
  );
  const setCoordinates = useCallback((id: string, coordinates: Coordinates) => patchLocation(id, { coordinates }), [patchLocation]);

  const goTo = (view: AppView) => {
    if (view === 'friends' || view === 'discovery' || view === 'sharedlists') {
      if (!user) {
        setSignInOpen(true);
        return;
      }
    }
    setCurrentView(view);
    window.scrollTo({ top: 0 });
  };

  const openForm = (mode: FormMode = NEW_PLACE) => {
    setFormMode(mode);
    goTo('add');
  };

  const openPlace = (id: string) => {
    setSelectedId(id);
    goTo('memory');
  };

  // --- Places ---

  const publish = (location: TravelLocation) => {
    if (!user || !shouldPublishToDiscoveryFeed(location, profile)) return;
    publishLocation(user.uid, location, profile)
      .then(() =>
        recordSocialActivity({
          actorId: user.uid,
          actorName: profile.name || user.displayName || 'Traveler',
          type: 'trip_logged',
          summary: `Logged ${location.name} with photos`,
        }).catch(() => undefined),
      )
      .catch(() => showToast('Saved, but it did not reach the public feed.', 'info'));
  };

  const handleSubmitPlace = (place: Omit<TravelLocation, 'id'>) => {
    const existing = formMode.kind === 'edit' ? locations.find((l) => l.id === formMode.id) : undefined;
    const moved = !existing || existing.name !== place.name || existing.type !== place.type;
    const location: TravelLocation = {
      ...existing,
      ...place,
      id: existing?.id ?? crypto.randomUUID(),
      coordinates: moved ? undefined : existing.coordinates,
    };
    const wishId = formMode.kind === 'new' ? formMode.fromWishId : undefined;

    update((d) => ({
      locations: existing
        ? d.locations.map((l) => (l.id === location.id ? location : l))
        : [location, ...d.locations.filter((l) => l.id !== wishId)],
      profile: {
        ...d.profile,
        bucketList: d.profile.bucketList.filter((item) => item.toLowerCase() !== location.name.toLowerCase()),
      },
    }));
    setFormMode(NEW_PLACE);
    showToast(existing ? `${location.name} updated` : `${location.name} added`, 'success');
    if (existing) openPlace(location.id);
    else goTo('history');

    if (moved) {
      void findCoordinates(location.name, location.type).then((found) => found && setCoordinates(location.id, found));
    }
    publish(location);
  };

  const handleImport = (places: TravelLocation[]) => {
    const ids = new Set(places.map((p) => p.id));
    update((d) => ({ locations: [...places, ...d.locations] }));
    goTo('history');
    showToast(`${places.length} ${places.length === 1 ? 'place' : 'places'} added`, 'success', {
      label: 'Undo',
      onClick: () => update((d) => ({ locations: d.locations.filter((l) => !ids.has(l.id)) })),
    });
  };

  const handleDeletePlace = (location: TravelLocation) => {
    const index = locations.findIndex((l) => l.id === location.id);
    update((d) => ({ locations: d.locations.filter((l) => l.id !== location.id) }));
    setSelectedId(null);
    goTo('history');
    if (user) unpublishLocation(location.id, user.uid).catch(() => undefined);
    showToast(`${location.name} deleted`, 'info', {
      label: 'Undo',
      onClick: () => {
        update((d) => ({ locations: [...d.locations.slice(0, index), location, ...d.locations.slice(index)] }));
        publish(location);
      },
    });
  };

  const handleSaveRecommendation = (rec: AIRecommendation) => {
    if (locations.some((l) => l.name === rec.name)) {
      showToast(`${rec.name} is already on your list`, 'info');
      return;
    }
    const wish: TravelLocation = {
      id: crypto.randomUUID(),
      name: rec.name,
      type: rec.type,
      rating: 0,
      likes: [],
      dislikes: [],
      dateVisited: new Date().toISOString(),
      isVisited: false,
      wishlistData: { discoveryRationale: rec.reason },
    };
    update((d) => ({ locations: [wish, ...d.locations] }));
    showToast(`${rec.name} saved for later`, 'success');
  };

  const handleShare = (location: TravelLocation) => {
    if (user) setShareTrip(location);
    else setSignInOpen(true);
  };

  const logWish = (wish: TravelLocation) =>
    openForm({ kind: 'new', prefill: { name: wish.name, type: wish.type }, fromWishId: wish.id });

  // --- Squads ---

  const syncSquad = (trip: SquadTrip) => {
    if (!user) return;
    squadTripService
      .syncSquadTrip(user.uid, trip)
      .catch(() => showToast('Saved for you, but the squad did not get this change.', 'info'));
  };

  const handleCreateSquad = (trip: SquadTrip) => {
    const withMembers = user ? { ...trip, memberIds: [...new Set([user.uid, ...(trip.memberIds ?? [])])] } : trip;
    update((d) => ({ squadTrips: [...d.squadTrips, withMembers] }));
    syncSquad(withMembers);
  };

  const handleUpdateSquad = (trip: SquadTrip) => {
    update((d) => ({ squadTrips: d.squadTrips.map((t) => (t.id === trip.id ? trip : t)) }));
    syncSquad(trip);
  };

  const handleDeleteSquad = (id: string) => {
    update((d) => ({ squadTrips: d.squadTrips.filter((t) => t.id !== id) }));
    if (user) squadTripService.deleteSquadTrip(id, user.uid).catch(() => undefined);
  };

  const handleJoinSquad = async (code: string) => {
    if (!user) {
      setSignInOpen(true);
      return;
    }
    const parsed = parseSquadJoinCode(code);
    if (!parsed) {
      showToast('That is not a squad code. Ask for it again.', 'error');
      return;
    }
    try {
      const tripId = parsed.squadId || (await squadTripService.resolveTripIdFromJoinCode(code));
      const joined = tripId ? await squadTripService.joinSquadTrip(tripId, user.uid) : null;
      if (!joined) {
        showToast('That squad no longer exists, or was made without an account.', 'error');
        return;
      }
      update((d) => ({ squadTrips: [...d.squadTrips.filter((t) => t.id !== joined.id), joined] }));
      showToast(`You joined ${joined.name}`, 'success');
    } catch {
      showToast('Could not join that squad. Try again.', 'error');
    }
  };

  // --- Jules ---

  const handleRefreshDNA = async () => {
    if (visited.length === 0) return;
    setIsLoadingDNA(true);
    try {
      const cached = profile.dna ? null : getCachedTravelDNA();
      const dna = cached ?? (await generateTravelDNA(visited, profile));
      setCachedTravelDNA(dna);
      update((d) => ({ profile: { ...d.profile, dna } }));
    } catch {
      showToast('Jules could not work out your travel DNA right now.', 'error');
    } finally {
      setIsLoadingDNA(false);
    }
  };

  const handleRefreshInsights = async () => {
    if (visited.length === 0) {
      showToast('Log a place first, so Jules has something to go on.', 'info');
      return;
    }
    setIsLoadingInsights(true);
    try {
      setInsights(await getTravelMuseInsights(visited, profile));
    } finally {
      setIsLoadingInsights(false);
    }
  };

  const changeFilter = (next: PlaceFilter) => {
    setFilter(next);
    setSemanticIds(null);
    setSuggestions([]);
  };

  const handleSearch = async (query: string) => {
    const next = parseSearch(query);
    changeFilter(next);
    goTo('history');
    if (next.text.length <= 3 || locations.length === 0) return;
    setIsThinking(true);
    try {
      const ids = await performSemanticSearch(next.text, locations, squadTrips);
      setSemanticIds(ids);
      if (ids.length === 0) setSuggestions(await getAIRecommendations(visited, profile));
    } catch {
      // The plain text filter above still stands.
    } finally {
      setIsThinking(false);
    }
  };

  const prefillFrom = async (read: () => Promise<Partial<TravelLocation>>, source: string) => {
    setIsThinking(true);
    try {
      const found = await read();
      if (found.name) {
        openForm({ kind: 'new', prefill: { type: guessLocationType(found.name), ...found } });
        showToast('Check the details, then save', 'success');
      } else {
        openForm();
        showToast(`Jules could not read a place from ${source}. Fill it in here instead.`, 'info');
      }
    } catch {
      openForm();
      showToast(`Jules could not read ${source}. Fill it in here instead.`, 'info');
    } finally {
      setIsThinking(false);
    }
  };

  if (authLoading || status === 'loading') return <FullPage>Loading your places…</FullPage>;

  if (status === 'error') {
    return (
      <FullPage>
        <h1 className="text-2xl font-black text-white">Your places could not be loaded</h1>
        <p className="max-w-md">Nothing has been changed or lost. Check your connection, then try again.</p>
        <Button className="px-6 py-3" onClick={retry}>Try again</Button>
      </FullPage>
    );
  }

  const mapLocation = mapTarget?.id ? (locations.find((l) => l.id === mapTarget.id) ?? null) : null;

  return (
    <div className="min-h-dvh bg-[#14181c] selection:bg-[#00e054]/50">
      <Header
        currentView={currentView}
        onViewChange={goTo}
        onAdd={() => openForm()}
        onSignIn={() => setSignInOpen(true)}
        onOmniLog={(name) => openForm({ kind: 'new', prefill: { name, type: guessLocationType(name) } })}
        onOmniSearch={handleSearch}
        onOmniAsk={(question) => {
          setJulesQuestion(question);
          goTo('jules');
        }}
        onOmniImageUpload={(file) => void prefillFrom(async () => analyzeLogImage(await readAsBase64(file)), 'that photo')}
        onOmniVoiceTranscription={(text) => void prefillFrom(() => analyzeVoiceCommand(text), 'that recording')}
        isOmniLoading={isThinking}
      />

      <main className="max-w-7xl mx-auto px-4 md:px-6 pt-4 pb-32">
        <Suspense fallback={<DashboardShimmer />}>
          {demosEnabled && (
            <DemoTools profile={profile} locations={visited} onProfileChange={setProfile} onViewChange={goTo} />
          )}

          {currentView === 'history' && (
            <WorldView
              locations={visibleLocations}
              totalVisited={visited.length}
              squadTrips={squadTrips}
              profile={profile}
              filter={filter}
              onFilterChange={changeFilter}
              sortOrder={sortOrder}
              onSortChange={setSortOrder}
              semanticIds={semanticIds}
              suggestions={suggestions}
              companionFilter={companionFilter}
              onCompanionFilterChange={setCompanionFilter}
              onRefreshDNA={handleRefreshDNA}
              isLoadingDNA={isLoadingDNA}
              onAdd={() => openForm()}
              onImport={() => goTo('import')}
              onOpen={openPlace}
              onMap={(location) => setMapTarget({ id: location?.id ?? null })}
              onLogWish={logWish}
              onSaveSuggestion={handleSaveRecommendation}
              onOpenSquads={() => goTo('squad')}
            />
          )}

          {currentView === 'memory' && selected && (
            selected.isVisited ? (
              <MemoryDetail
                location={selected}
                onBack={() => goTo('history')}
                onMap={() => setMapTarget({ id: selected.id })}
                onEdit={() => openForm({ kind: 'edit', id: selected.id })}
                onShare={() => handleShare(selected)}
                onDelete={() => handleDeletePlace(selected)}
              />
            ) : (
              <DiscoveryIntelligence
                key={selected.id}
                location={selected}
                visitedLocations={visited}
                onBack={() => goTo('history')}
                onLogVisit={logWish}
                onRemove={handleDeletePlace}
              />
            )
          )}

          {currentView === 'add' && (
            <LocationForm
              key={formMode.kind === 'edit' ? formMode.id : (formMode.prefill?.name ?? 'new')}
              onAdd={handleSubmitPlace}
              editing={formMode.kind === 'edit' ? locations.find((l) => l.id === formMode.id) : null}
              prefilledData={formMode.kind === 'new' ? formMode.prefill : null}
              onSignIn={() => setSignInOpen(true)}
              onCancel={() => goTo(formMode.kind === 'edit' ? 'memory' : 'history')}
            />
          )}

          {currentView === 'import' && (
            <ImportTravels locations={locations} onImport={handleImport} onCancel={() => goTo('history')} />
          )}

          {currentView === 'stats' && <AchievementStats locations={visited} profile={profile} />}

          {currentView === 'bucketlist' && (
            <BucketList
              items={profile.bucketList}
              onAdd={(item) => update((d) => ({ profile: { ...d.profile, bucketList: [...d.profile.bucketList, item] } }))}
              onRemove={(item) =>
                update((d) => ({ profile: { ...d.profile, bucketList: d.profile.bucketList.filter((x) => x !== item) } }))
              }
              onVisited={(name) => openForm({ kind: 'new', prefill: { name, type: guessLocationType(name) } })}
              onOpenShared={() => goTo('sharedlists')}
            />
          )}

          {currentView === 'sharedlists' && user && (
            sharedListId ? (
              <CollaborativeList
                listId={sharedListId}
                userId={user.uid}
                userName={user.displayName || profile.name}
                onBack={() => setSharedListId(null)}
              />
            ) : (
              <CollaborativeListsOverview userId={user.uid} onSelectList={setSharedListId} />
            )
          )}

          {currentView === 'squad' && (
            <SquadHub
              trips={squadTrips}
              userId={user?.uid}
              userName={user?.displayName || profile.name}
              userAvatar={user?.photoURL}
              onCreate={handleCreateSquad}
              onJoin={handleJoinSquad}
              onUpdate={handleUpdateSquad}
              onDelete={handleDeleteSquad}
            />
          )}

          {currentView === 'jules' && (
            <div className="space-y-12">
              <AskJules
                locations={visited}
                profile={profile}
                initialQuestion={julesQuestion}
                onInitialQuestionSent={() => setJulesQuestion(null)}
              />
              <Recommendations
                visitedLocations={visited}
                profile={profile}
                onSave={handleSaveRecommendation}
                savedNames={[...savedRecommendations, ...locations].map((s) => s.name)}
              />
              <TravelMuse insights={insights} isLoading={isLoadingInsights} onRefresh={handleRefreshInsights} />
            </div>
          )}

          {currentView === 'discovery' && <DiscoveryFeed />}
          {currentView === 'friends' && <FriendsHub />}
          {currentView === 'profile' && (
            <Profile
              profile={profile}
              locations={visited}
              data={data}
              onUpdate={setProfile}
              onRestore={setData}
              onSignIn={() => setSignInOpen(true)}
              companionFilter={companionFilter}
              onCompanionFilterChange={setCompanionFilter}
            />
          )}
          {demosEnabled && currentView === 'creator' && <CreatorDashboard onBack={() => goTo('history')} />}
          {demosEnabled && currentView === 'agency' && <AgencyPortal onBack={() => goTo('history')} />}
        </Suspense>
      </main>

      <MobileNav currentView={currentView} onViewChange={goTo} onAdd={() => openForm()} />

      <Suspense fallback={null}>
        {mapTarget && (
          <MapModal
            location={mapLocation}
            allLocations={locations}
            onClose={() => setMapTarget(null)}
            onLocated={setCoordinates}
          />
        )}
        {signInOpen && <Login onClose={() => setSignInOpen(false)} />}
        {shareTrip && user && (
          <ShareModal
            isOpen
            onClose={() => setShareTrip(null)}
            resource="trip"
            trip={shareTrip}
            userId={user.uid}
            userName={user.displayName || profile.name}
            userAvatar={user.photoURL}
            stats={{
              countries: new Set(visited.filter((l) => l.type === 'country').map((l) => l.name)).size,
              states: new Set(visited.filter((l) => l.type === 'state').map((l) => l.name)).size,
            }}
          />
        )}
        <PwaPrompt />
      </Suspense>
    </div>
  );
};

const App: React.FC = () => {
  const [sharedTripId, setSharedTripId] = useState(sharedTripIdFromPath);

  if (!sharedTripId) return <Journal />;

  const leave = () => {
    setSharedTripId(null);
    window.history.pushState({}, '', '/');
  };
  return (
    <Suspense fallback={<FullPage>Loading trip…</FullPage>}>
      <SharedTripView tripId={sharedTripId} onJoin={leave} onHome={leave} />
    </Suspense>
  );
};

export default App;
