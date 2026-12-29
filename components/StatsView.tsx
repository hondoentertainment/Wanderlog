import React from 'react';
import type { TravelLocation, UserProfile } from '../types';
import { AchievementBadges } from './AchievementBadges';
import { StatsCard } from './StatsCard';
import { TravelMilestones } from './TravelMilestones';
import { TripComparison } from './TripComparison';

interface StatsViewProps {
  locations: TravelLocation[];
  profile: UserProfile;
}

export const StatsView: React.FC<StatsViewProps> = ({ locations, profile }) => {
  const visited = locations.filter((l) => l.isVisited);
  if (visited.length === 0) {
    return (
      <p className="py-24 text-center text-[#9ab]">Log a place and your stats, badges and a card to share appear here.</p>
    );
  }
  return (
    <div className="space-y-12">
      <StatsCard locations={visited} profile={profile} />
      <TravelMilestones locations={visited} />
      <AchievementBadges locations={visited} />
      <TripComparison locations={visited} />
    </div>
  );
};
