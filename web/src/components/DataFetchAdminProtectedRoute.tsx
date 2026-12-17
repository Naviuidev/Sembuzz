import { Navigate } from 'react-router-dom';
import { useDataFetchAdminAuth } from '../contexts/DataFetchAdminAuthContext';

export const DataFetchAdminProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, loading } = useDataFetchAdminAuth();

  if (loading) {
    return (
      <div className="d-flex align-items-center justify-content-center min-h-screen">Loading...</div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/data-fetch-admin/login" replace />;
  }

  return <>{children}</>;
};
