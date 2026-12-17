import { api } from '../config/api';

export interface DataFetchSource {
  id: string;
  universityName: string;
  location: string | null;
  officialWebsite: string | null;
  url: string;
  status: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  totalEvents: number;
  /** Auto-refresh cadence in hours (1 / 6 / 12 / 24). Null = manual only. */
  syncIntervalHours: number | null;
  isActive: boolean;
  createdAt?: string;
}

export interface DataFetchRun {
  id: string;
  sourceId: string;
  universityName: string;
  url: string | null;
  status: string;
  eventsAdded: number;
  eventsUpdated: number;
  eventsSkipped: number;
  error: string | null;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
}

export interface DataFetchEventRow {
  id: string;
  title: string;
  description?: string | null;
  summary?: string | null;
  venue: string | null;
  startDate: string | null;
  endDate?: string | null;
  rawTimeText?: string | null;
  category: string | null;
  organizer?: string | null;
  detailUrl?: string | null;
  registrationLink?: string | null;
  firstSeenAt: string;
  source: { id: string; universityName: string; url: string };
}

export interface DataFetchEventsList {
  total: number;
  page: number;
  pageSize: number;
  items: DataFetchEventRow[];
}

export interface DataFetchPublishResult {
  publishedNow: number;
  activeSourcesOnFeed: number;
  message: string;
}

export interface DataFetchOverview {
  sourceCount: number;
  activeSources: number;
  totalEvents: number;
  recentRuns: DataFetchRun[];
}

export interface DataFetchBulkIngestResult {
  totalInCsv: number;
  created: number;
  skipped: number;
  sourceIds: string[];
  batchId: string;
  syncJobId?: string;
}

export interface DataFetchSyncJob {
  id: string;
  kind: string;
  batchId: string | null;
  status: string;
  progressDone: number;
  progressTotal: number;
  currentSourceId: string | null;
  message: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export const dataFetchAdminService = {
  overview: async (): Promise<DataFetchOverview> => {
    const { data } = await api.get<DataFetchOverview>('/data-fetch-admin/overview');
    return data;
  },
  listSources: async (): Promise<DataFetchSource[]> => {
    const { data } = await api.get<DataFetchSource[]>('/data-fetch-admin/sources');
    return data;
  },
  addUrl: async (payload: {
    universityName: string;
    location: string;
    officialWebsite: string;
    url: string;
  }) => {
    const { data } = await api.post('/data-fetch-admin/sources/url', payload);
    return data;
  },
  uploadRoster: async (file: File): Promise<DataFetchBulkIngestResult> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post<DataFetchBulkIngestResult>('/data-fetch-admin/sources/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  bulkPaste: async (text: string): Promise<DataFetchBulkIngestResult> => {
    const { data } = await api.post<DataFetchBulkIngestResult>('/data-fetch-admin/sources/bulk', { text });
    return data;
  },
  syncOne: async (id: string): Promise<{ ok: boolean; jobId?: string }> => {
    const { data } = await api.post(`/data-fetch-admin/sources/${id}/sync`);
    return data;
  },
  syncAll: async (): Promise<{ ok: boolean; jobId?: string }> => {
    const { data } = await api.post('/data-fetch-admin/sync');
    return data;
  },
  getSyncJob: async (jobId: string): Promise<DataFetchSyncJob> => {
    const { data } = await api.get<DataFetchSyncJob>(`/data-fetch-admin/sync/jobs/${jobId}`);
    return data;
  },
  deleteSource: async (sourceId: string) => {
    const { data } = await api.delete(`/data-fetch-admin/sources/${sourceId}`);
    return data;
  },
  setSyncInterval: async (sourceId: string, syncIntervalHours: number | null) => {
    const { data } = await api.patch<{ id: string; syncIntervalHours: number | null }>(
      `/data-fetch-admin/sources/${sourceId}/sync-interval`,
      { syncIntervalHours },
    );
    return data;
  },
  listRuns: async (limit = 50): Promise<DataFetchRun[]> => {
    const { data } = await api.get<DataFetchRun[]>('/data-fetch-admin/runs', { params: { limit } });
    return data;
  },
  listEvents: async (params?: {
    search?: string;
    sourceId?: string;
    page?: number;
    pageSize?: number;
    sort?: 'startDate' | 'firstSeenAt' | 'title';
    order?: 'asc' | 'desc';
  }): Promise<DataFetchEventsList> => {
    const { data } = await api.get<DataFetchEventsList>('/data-fetch-admin/events', { params });
    return data;
  },
  publish: async (sourceIds?: string[]): Promise<DataFetchPublishResult> => {
    const { data } = await api.post<DataFetchPublishResult>('/data-fetch-admin/publish', { sourceIds });
    return data;
  },
  publishSource: async (sourceId: string): Promise<DataFetchPublishResult> => {
    const { data } = await api.post<DataFetchPublishResult>(`/data-fetch-admin/sources/${sourceId}/publish`);
    return data;
  },
};
