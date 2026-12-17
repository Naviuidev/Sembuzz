import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { clearPortalQueryCaches } from '../config/cacheInvalidation';
import { portalQueryPrefixes } from '../config/adminQueryKeys';
import { queryClient } from '../config/queryClient';
import {
  dataFetchAdminAuthService,
  type DataFetchAdminUser,
} from '../services/data-fetch-admin-auth.service';

const TOKEN_KEY = 'data-fetch-admin-token';

interface DataFetchAdminAuthContextType {
  user: DataFetchAdminUser | null;
  token: string | null;
  login: (loginId: string, password: string) => Promise<DataFetchAdminUser>;
  logout: () => void;
  isAuthenticated: boolean;
  loading: boolean;
}

const DataFetchAdminAuthContext = createContext<DataFetchAdminAuthContextType | undefined>(undefined);

export const DataFetchAdminAuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<DataFetchAdminUser | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem(TOKEN_KEY));
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    clearPortalQueryCaches(queryClient, portalQueryPrefixes.dataFetchAdmin);
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem(TOKEN_KEY);
      if (storedToken) {
        try {
          const userData = await dataFetchAdminAuthService.getMe();
          setUser(userData);
          setToken(storedToken);
        } catch {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
        }
      }
      setLoading(false);
    };
    void initAuth();
  }, []);

  const login = async (loginId: string, password: string): Promise<DataFetchAdminUser> => {
    const response = await dataFetchAdminAuthService.login(loginId, password);
    localStorage.setItem(TOKEN_KEY, response.access_token);
    setToken(response.access_token);
    setUser(response.user);
    return response.user;
  };

  return (
    <DataFetchAdminAuthContext.Provider
      value={{
        user,
        token,
        login,
        logout,
        isAuthenticated: !!token && !!user,
        loading,
      }}
    >
      {children}
    </DataFetchAdminAuthContext.Provider>
  );
};

export const useDataFetchAdminAuth = () => {
  const ctx = useContext(DataFetchAdminAuthContext);
  if (!ctx) throw new Error('useDataFetchAdminAuth must be used within DataFetchAdminAuthProvider');
  return ctx;
};
