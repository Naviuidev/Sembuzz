export type DataFetchRosterRow = {
  university: string;
  location: string;
  officialWebsite: string;
  eventsCalendar: string;
};

export const emptyDataFetchRosterRow = (): DataFetchRosterRow => ({
  university: '',
  location: '',
  officialWebsite: '',
  eventsCalendar: '',
});

export const DATA_FETCH_MAX_ROSTER_ROWS = 3;

export const DATA_FETCH_SYNC_INTERVALS = [
  { value: '1', label: 'Every 1 hour' },
  { value: '6', label: 'Every 6 hours' },
  { value: '12', label: 'Every 12 hours' },
  { value: '24', label: 'Once a day' },
] as const;

export function formatSyncElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function isSourceSyncedForDisplay(source: {
  status: string;
  lastSyncedAt: string | null;
  totalEvents: number;
}): boolean {
  if (!source.lastSyncedAt) return false;
  if (source.status === 'syncing' || source.status === 'pending') return false;
  return true;
}

export function isSourceReadyToPublish(source: {
  totalEvents: number;
  lastSyncedAt: string | null;
  status: string;
}): boolean {
  return source.totalEvents > 0 && !!source.lastSyncedAt && source.status === 'completed';
}

export function isSourcePublished(source: { isActive: boolean; totalEvents: number }): boolean {
  return source.isActive && source.totalEvents > 0;
}