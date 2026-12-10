import { api } from '../config/api';

export type SchoolAdminDashboardSummary = {
  students: { pendingApprovals: number; approved: number };
  posts: {
    total: number;
    published: number;
    scheduled: number;
    draft: number;
    pending: number;
  };
  upcoming: number;
  external: { pipelinePending: number; postRequestsPending: number; pendingTotal: number };
  userHelp: { open: number };
  messaging: { pendingTotal: number };
};

export const schoolAdminDashboardService = {
  getSummary: async (): Promise<SchoolAdminDashboardSummary> => {
    const response = await api.get<SchoolAdminDashboardSummary>('/school-admin/dashboard/summary');
    return response.data;
  },
};