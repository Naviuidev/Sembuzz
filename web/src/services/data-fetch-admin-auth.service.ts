import { api } from '../config/api';

export interface DataFetchAdminUser {
  id: string;
  userId?: string;
  loginId: string;
  name: string;
  email: string;
  isFirstLogin: boolean;
}

export interface DataFetchAdminLoginResponse {
  access_token: string;
  user: DataFetchAdminUser;
}

export const dataFetchAdminAuthService = {
  login: async (loginId: string, password: string): Promise<DataFetchAdminLoginResponse> => {
    const response = await api.post<DataFetchAdminLoginResponse>('/data-fetch-admin/auth/login', {
      loginId,
      password,
    });
    return response.data;
  },

  getMe: async (): Promise<DataFetchAdminUser> => {
    const response = await api.get<DataFetchAdminUser>('/data-fetch-admin/auth/me');
    return response.data;
  },
};
