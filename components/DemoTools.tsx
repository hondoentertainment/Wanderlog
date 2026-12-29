import React, { Suspense, lazy, useState } from 'react';
import type { TravelDNA, TravelLocation, UserProfile } from '../types';
import type { AppView } from './navigation';
import { useToast } from './Toast';

const ARViewfinder = lazy(() => import('./ARViewfinder').then((m) => ({ default: m.ARViewfinder })));
const AutoExecutor = lazy(() => import('./AutoExecutor').then((m) => ({ default: m.AutoExecutor })));
const RwaHotelInvest = lazy(() => import('./RwaHotelInvest').then((m) => ({ default: m.RwaHotelInvest })));
const FlightTracker = lazy(() => import('./FlightTracker').then((m) => ({ default: m.FlightTracker })));

const ALERTS: Record<keyof TravelDNA, string> = {
  food: "You're 2 blocks from a Michelin-star omakase. Want a 7 PM reservation?",
  nature: "Tomorrow morning is perfect for the waterfall trail you've been eyeing.",
  culture: 'The Louvre has a rare exhibit opening in 30 minutes. Get tickets?',
  adventure: 'A last-minute heli-skiing slot opened up for tomorrow. Book it?',
  relaxation: "You've walked 12 miles today. There's an onsen 5 minutes away.",
  urban: 'The speakeasy on your bucket list has a secret password tonight.',
};

interface DemoToolsProps {
  profile: UserProfile;
  locations: TravelLocation[];
  onProfileChange: (profile: UserProfile) => void;
  onViewChange: (view: AppView) => void;
}

/** Pitch-only simulations. Rendered only when `demosEnabled`; none of them reach a real service. */
export const DemoTools: React.FC<DemoToolsProps> = ({ profile, locations, onProfileChange, onViewChange }) => {
  const { showToast } = useToast();
  const [open, setOpen] = useState<'ar' | 'autoexec' | 'watch' | 'invest' | 'flights' | null>(null);
  const close = () => setOpen(null);
  const hotel = locations.find((l) => l.rating >= 4);

  const alert = () => {
    const strongest = Object.entries(profile.dna ?? { culture: 1 }).sort(([, a], [, b]) => b - a)[0][0];
    showToast(`Demo alert: ${ALERTS[strongest as keyof TravelDNA]}`, 'info');
  };

  const tools = [
    { label: 'Alert', run: alert },
    { label: 'Agency portal', run: () => onViewChange('agency') },
    { label: 'Wanderlog Pro', run: () => onViewChange('creator') },
    { label: 'AR lens', run: () => setOpen('ar') },
    { label: 'Auto-exec', run: () => setOpen('autoexec') },
    { label: 'Watch', run: () => setOpen('watch') },
    { label: 'Flight prices', run: () => setOpen('flights') },
    ...(hotel ? [{ label: 'Hotel shares', run: () => setOpen('invest') }] : []),
  ];

  return (
    <aside aria-label="Demo tools" className="max-w-7xl mx-auto px-6 mb-8 flex flex-wrap items-center gap-2 text-xs">
      <span className="font-bold text-[#ff8000]">Demos, simulated:</span>
      {tools.map((tool) => (
        <button key={tool.label} type="button" onClick={tool.run} className="px-3 py-1.5 rounded-full bg-[#2c3440] text-[#def]">
          {tool.label}
        </button>
      ))}
      <Suspense fallback={null}>
        {open === 'ar' && <ARViewfinder onClose={close} />}
        {open === 'autoexec' && <AutoExecutor onClose={close} />}
        {open === 'flights' && <FlightTracker destination={profile.bucketList[0]} />}
        {open === 'invest' && hotel && (
          <RwaHotelInvest
            location={hotel}
            userCredits={profile.wanderlogCredits ?? 50000}
            onPurchaseComplete={(cost, asset) =>
              onProfileChange({
                ...profile,
                wanderlogCredits: (profile.wanderlogCredits ?? 50000) - cost,
                vault: [...(profile.vault ?? []), asset],
              })
            }
            onClose={close}
          />
        )}
        {open === 'watch' && (
          <button
            type="button"
            onClick={close}
            className="fixed bottom-24 right-4 z-[99] bg-[#0a0a0b] border-[6px] border-[#1b2228] rounded-[32px] w-40 h-48 text-white"
          >
            <i className="fas fa-map-marker-alt text-[#00e054] text-4xl mb-3 block" aria-hidden="true" />
            Turn left
            <span className="block text-[#9ab]">Speakeasy in 40 ft</span>
          </button>
        )}
      </Suspense>
    </aside>
  );
};
