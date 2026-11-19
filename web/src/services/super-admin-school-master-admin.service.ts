import { api } from '../config/api';
import type { MasterAdminPortalSectionId } from '../constants/masterAdminPortalSections';

export type ProvisionSchoolMasterAdminPayload = {
  accessMethod: 'email' | 'sso';
  email: string;
  firstName: string;
  lastName: string;
  allowedPortalSections: MasterAdminPortalSectionId[];
  allowedCategoryIds?: string[];
  allowedSubCategoryIds?: string[];
};

export const superAdminSchoolMasterAdminService = {
  provision: async (schoolId: string, payload: ProvisionSchoolMasterAdminPayload) => {
    const response = await api.post(`/super-admin/schools/${schoolId}/school-master-admin`, payload);
    return response.data;
  },
};