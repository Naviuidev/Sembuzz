import { api } from '../config/api';

export type AdsAdminDashboardSummary = {
  bannerTotal: number;
  sponsoredTotal: number;
  bannerActive: number;
  sponsoredActive: number;
  total: number;
  activeTotal: number;
};

export const adsAdminDashboardService = {
  getSummary: async (): Promise<AdsAdminDashboardSummary> => {
    const response = await api.get<AdsAdminDashboardSummary>('/ads-admin/dashboard/summary');
    return response.data;
  },
};