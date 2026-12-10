import { api } from '../config/api';
import {
  PUBLIC_EVENTS_BULK_LIMIT,
  PUBLIC_EVENTS_FEED_PAGE_SIZE,
  type PublicApprovedEventsCursor,
} from '../constants/publicFeed';

export type GetApprovedEventsOptions = {
  limit?: number;
  cursor?: PublicApprovedEventsCursor;
};

export interface ApprovedEventPublic {
  id: string;
  schoolId: string;
  title: string;
  description: string | null;
  externalLink: string | null;
  eventDate?: string | null;
  eventStartTime?: string | null;
  eventEndTime?: string | null;
  eventLocation?: string | null;
  actionButtons?: string | null;
  commentsEnabled: boolean;
  imageUrls: string | null;
  status: string;
  publishedAt?: string | null;
  publishAt?: string | null;
  createdAt: string;
  updatedAt: string;
  school?: { name: string; image: string | null } | null;
  subCategory: { id: string; name: string };
}

export interface CategoryPublic {
  id: string;
  name: string;
  subcategories: { id: string; name: string }[];
}

export interface ExternalCategoryPublic {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
}

export interface UpcomingPostPublic {
  id: string;
  schoolId: string;
  title: string;
  description: string | null;
  imageUrls: string | null;
  scheduledTo: string;
  createdAt: string;
  school?: { id: string; name: string; image: string | null };
  category?: { id: string; name: string };
  subCategory?: { id: string; name: string };
}

export const publicEventsService = {
  /** Approved events with status scheduled (awaiting publishAt). */
  getScheduled: async (schoolId: string): Promise<ApprovedEventPublic[]> => {
    const sid = String(schoolId ?? '').trim();
    if (!sid) return [];
    const response = await api.get<ApprovedEventPublic[]>('/events/scheduled', {
      params: { schoolId: sid },
    });
    return Array.isArray(response.data) ? response.data : [];
  },

  getUpcomingByDate: async (date: string, schoolId?: string | null): Promise<UpcomingPostPublic[]> => {
    const params: Record<string, string> = { date };
    if (schoolId != null && String(schoolId).trim()) params.schoolId = String(schoolId).trim();
    const response = await api.get<UpcomingPostPublic[]>('/events/upcoming', { params });
    return Array.isArray(response.data) ? response.data : [];
  },

  getExternalCategories: async (): Promise<ExternalCategoryPublic[]> => {
    const response = await api.get('/events/external-categories');
    return Array.isArray(response.data) ? response.data : [];
  },

  getSchoolExternalEnabled: async (schoolId: string): Promise<boolean> => {
    const sid = String(schoolId ?? '').trim();
    if (!sid) return false;
    const response = await api.get<{ enabled?: boolean }>('/events/school-external-enabled', {
      params: { schoolId: sid },
    });
    return Boolean(response.data?.enabled);
  },

  getCategoriesBySchool: async (schoolId: string): Promise<CategoryPublic[]> => {
    const sid = String(schoolId ?? '').trim();
    if (!sid) return [];
    const response = await api.get<CategoryPublic[]>('/events/categories', {
      params: { schoolId: sid },
    });
    return Array.isArray(response.data) ? response.data : [];
  },

  /** Get approved events. If schoolId is provided, filter by that school; otherwise return all approved events from all schools. */
  getApproved: async (
    schoolId?: string | null,
    subCategoryIds?: string[],
    date?: string | null,
    tzOffsetMinutes?: number,
    dateMode?: 'event' | 'posted' | 'combined' | null,
    options?: GetApprovedEventsOptions,
  ): Promise<ApprovedEventPublic[]> => {
    const params: Record<string, string> = {};
    if (schoolId != null && String(schoolId).trim()) params.schoolId = String(schoolId).trim();
    if (subCategoryIds?.length) params.subCategoryIds = subCategoryIds.join(',');
    if (date != null && String(date).trim()) {
      params.date = String(date).trim();
      if (tzOffsetMinutes != null && Number.isFinite(tzOffsetMinutes)) {
        params.tzOffset = String(Math.trunc(tzOffsetMinutes));
      }
      if (dateMode === 'event' || dateMode === 'posted') {
        params.dateMode = dateMode;
      }
    }
    const limit = options?.limit ?? PUBLIC_EVENTS_FEED_PAGE_SIZE;
    params.limit = String(Math.min(Math.max(limit, 1), PUBLIC_EVENTS_BULK_LIMIT));
    if (options?.cursor?.updatedAt && options.cursor.id) {
      params.cursorUpdatedAt = options.cursor.updatedAt;
      params.cursorId = options.cursor.id;
    }
    const response = await api.get<ApprovedEventPublic[] | { data?: ApprovedEventPublic[] }>('/events/approved', {
      params,
    });
    const raw = response?.data;
    // Backend returns a JSON array; normalize so we always get an array (handles [] from different realm, { data: [] }, or array-like)
    if (Array.isArray(raw)) return raw;
    if (raw != null && typeof raw === 'object') {
      const wrapped = (raw as { data?: unknown }).data;
      if (Array.isArray(wrapped)) return wrapped;
      try {
        const arr = Array.from(raw as unknown as ArrayLike<ApprovedEventPublic>);
        if (Array.isArray(arr)) return arr;
      } catch {
        // ignore
      }
    }
    return [];
  },

  /** Public like, comment, and saved counts for event IDs (no auth). Optional dateFrom/dateTo (YYYY-MM-DD) filter by when the engagement happened. */
  getEngagementCounts: async (
    eventIds: string[],
    options?: { dateFrom?: string; dateTo?: string },
  ): Promise<{
    likes: Record<string, number>;
    commentCounts: Record<string, number>;
    savedCounts: Record<string, number>;
  }> => {
    if (eventIds.length === 0) {
      return { likes: {}, commentCounts: {}, savedCounts: {} };
    }

    const chunkSize = 80;
    const merged = {
      likes: {} as Record<string, number>,
      commentCounts: {} as Record<string, number>,
      savedCounts: {} as Record<string, number>,
    };

    for (let i = 0; i < eventIds.length; i += chunkSize) {
      const chunk = eventIds.slice(i, i + chunkSize);
      const params: Record<string, string> = { eventIds: chunk.join(',') };
      if (options?.dateFrom) params.dateFrom = options.dateFrom;
      if (options?.dateTo) params.dateTo = options.dateTo;
      const response = await api.get<{
        likes: Record<string, number>;
        commentCounts: Record<string, number>;
        savedCounts: Record<string, number>;
      }>('/events/engagement-counts', { params });
      const data = response?.data;
      Object.assign(merged.likes, data?.likes ?? {});
      Object.assign(merged.commentCounts, data?.commentCounts ?? {});
      Object.assign(merged.savedCounts, data?.savedCounts ?? {});
    }

    for (const id of eventIds) {
      if (merged.likes[id] === undefined) merged.likes[id] = 0;
      if (merged.commentCounts[id] === undefined) merged.commentCounts[id] = 0;
      if (merged.savedCounts[id] === undefined) merged.savedCounts[id] = 0;
    }

    return merged;
  },

  /** Active banner ads (startAt <= now <= endAt). Optional schoolId to filter by school. For guests and logged-in users. */
  getActiveBannerAds: async (schoolId?: string | null): Promise<BannerAdPublic[]> => {
    const params: Record<string, string> = {};
    if (schoolId != null && String(schoolId).trim()) params.schoolId = String(schoolId).trim();
    const response = await api.get<BannerAdPublic[]>('/events/banner-ads', { params });
    return Array.isArray(response.data) ? response.data : [];
  },

  recordBannerAdView: async (bannerAdId: string): Promise<{ ok: boolean }> => {
    const response = await api.post<{ ok: boolean }>(`/events/banner-ads/${bannerAdId}/view`);
    return response.data;
  },

  recordBannerAdClick: async (bannerAdId: string): Promise<{ ok: boolean; redirectUrl?: string | null }> => {
    const response = await api.post<{ ok: boolean; redirectUrl?: string | null }>(`/events/banner-ads/${bannerAdId}/click`);
    return response.data;
  },

  /** Active sponsored ads (startAt <= now <= endAt). Optional schoolId. */
  getActiveSponsoredAds: async (schoolId?: string | null): Promise<SponsoredAdPublic[]> => {
    const params: Record<string, string> = {};
    if (schoolId != null && String(schoolId).trim()) params.schoolId = String(schoolId).trim();
    const response = await api.get<SponsoredAdPublic[]>('/events/sponsored-ads', { params });
    return Array.isArray(response.data) ? response.data : [];
  },

  recordSponsoredAdView: async (sponsoredAdId: string): Promise<{ ok: boolean }> => {
    const response = await api.post<{ ok: boolean }>(`/events/sponsored-ads/${sponsoredAdId}/view`);
    return response.data;
  },

  recordSponsoredAdClick: async (sponsoredAdId: string): Promise<{ ok: boolean; redirectUrl?: string | null }> => {
    const response = await api.post<{ ok: boolean; redirectUrl?: string | null }>(`/events/sponsored-ads/${sponsoredAdId}/click`);
    return response.data;
  },

  getSchoolFilterSettings: async (
    schoolId?: string | null,
  ): Promise<{ filtersEnabled: boolean; filtersVisibility: 'BEFORE_LOGIN' | 'AFTER_LOGIN' | 'BOTH' | null }> => {
    const params: Record<string, string> = {};
    const sid = String(schoolId ?? '').trim();
    if (sid) params.schoolId = sid;
    const response = await api.get<{
      filtersEnabled: boolean;
      filtersVisibility: 'BEFORE_LOGIN' | 'AFTER_LOGIN' | 'BOTH' | null;
    }>('/events/school-filter-settings', { params });
    return (
      response.data ?? { filtersEnabled: false, filtersVisibility: null }
    );
  },
};

export interface SponsoredAdPublic {
  id: string;
  title: string | null;
  description: string | null;
  imageUrls: string | null;
  externalLink: string | null;
  startAt: string;
  endAt: string;
  schoolId: string;
  /** Used to order the home feed with news (posting sequence). */
  createdAt?: string;
  school?: { id: string; name: string; image: string | null };
}

export interface BannerAdPublic {
  id: string;
  imageUrl: string;
  externalLink?: string | null;
  startAt: string;
  endAt: string;
  schoolId: string;
  /** Used to order the home feed with news (posting sequence). */
  createdAt?: string;
}
