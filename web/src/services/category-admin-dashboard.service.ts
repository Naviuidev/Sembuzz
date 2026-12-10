import { api } from '../config/api';

export type CategoryAdminDashboardStats = {
  pendingEvents: number;
};

export const categoryAdminDashboardService = {
  getStats: async (): Promise<CategoryAdminDashboardStats> => {
    const response = await api.get<CategoryAdminDashboardStats>('/category-admin/dashboard/stats');
    return response.data;
  },
};