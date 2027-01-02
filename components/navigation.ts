export type AppView =
  | 'history'
  | 'memory'
  | 'add'
  | 'import'
  | 'stats'
  | 'squad'
  | 'bucketlist'
  | 'sharedlists'
  | 'jules'
  | 'discovery'
  | 'friends'
  | 'profile'
  | 'creator'
  | 'agency';

export const NAV_ITEMS: { id: AppView; icon: string; label: string }[] = [
  { id: 'history', icon: 'fa-globe', label: 'World' },
  { id: 'stats', icon: 'fa-chart-simple', label: 'Stats' },
  { id: 'bucketlist', icon: 'fa-bookmark', label: 'Bucket' },
  { id: 'squad', icon: 'fa-users', label: 'Squad' },
  { id: 'jules', icon: 'fa-robot', label: 'Jules' },
];
