import { api } from '../config/api';

export type SubCategoryAdminDashboardStats = {
  pending: number;
  reverted: number;
  published: number;
};

export const subcategoryAdminDashboardService = {
  getStats: async (): Promise<SubCategoryAdminDashboardStats> => {
    const response = await api.get<SubCategoryAdminDashboardStats>('/subcategory-admin/dashboard/stats');
    return response.data;
  },
};