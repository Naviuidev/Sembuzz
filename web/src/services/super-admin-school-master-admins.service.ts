import { api } from '../config/api';

export interface SuperAdminSchoolMasterAdminRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  accessMethod: string;
  isActive: boolean;
  isFirstLogin: boolean;
  allowedPortalSections: string[];
  createdAt: string;
  updatedAt: string;
  school: {
    id: string;
    name: string;
    refNum: string;
    isActive: boolean;
  };
}

export const superAdminSchoolMasterAdminsService = {
  list: async (): Promise<SuperAdminSchoolMasterAdminRow[]> => {
    const response = await api.get<SuperAdminSchoolMasterAdminRow[]>('/super-admin/school-master-admins');
    return response.data;
  },

  ban: async (id: string) => {
    const response = await api.patch(`/super-admin/school-master-admins/${id}/ban`, { banned: true });
    return response.data;
  },

  restore: async (id: string) => {
    const response = await api.patch(`/super-admin/school-master-admins/${id}/restore`, {});
    return response.data;
  },

  remove: async (id: string) => {
    const response = await api.delete<{ message: string }>(`/super-admin/school-master-admins/${id}`);
    return response.data;
  },
};