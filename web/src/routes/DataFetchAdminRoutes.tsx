import { Navigate, Route, Routes } from 'react-router-dom';
import { DataFetchAdminProtectedRoute } from '../components/DataFetchAdminProtectedRoute';
import { PortalAuthLoading } from '../components/PortalRouteFallback';
import { useDataFetchAdminAuth } from '../contexts/DataFetchAdminAuthContext';
import { PortalLazyPage } from './lazyPortalPage';
import * as P from './portalLazy/dataFetchAdminPages';

function Protected({ page }: { page: Parameters<typeof PortalLazyPage>[0]['page'] }) {
  return (
    <DataFetchAdminProtectedRoute>
      <PortalLazyPage page={page} />
    </DataFetchAdminProtectedRoute>
  );
}

export default function DataFetchAdminRoutes() {
  const { isAuthenticated, loading } = useDataFetchAdminAuth();

  if (loading) {
    return <PortalAuthLoading />;
  }

  const home = isAuthenticated ? '/data-fetch-admin/dashboard' : '/data-fetch-admin/login';

  return (
    <Routes>
      <Route
        path="login"
        element={
          isAuthenticated ? <Navigate to="/data-fetch-admin/dashboard" replace /> : <PortalLazyPage page={P.DataFetchAdminLogin} />
        }
      />
      <Route path="dashboard" element={<Protected page={P.DataFetchAdminDashboard} />} />
      <Route path="add-events" element={<Protected page={P.DataFetchAdminAddEvents} />} />
      <Route path="added-events" element={<Protected page={P.DataFetchAdminAddedEvents} />} />
      <Route path="sync-data" element={<Protected page={P.DataFetchAdminSyncData} />} />
      <Route path="synced-data" element={<Protected page={P.DataFetchAdminSyncedData} />} />
      <Route path="publish-data" element={<Protected page={P.DataFetchAdminPublishData} />} />
      <Route path="published-data" element={<Protected page={P.DataFetchAdminPublishedData} />} />
      {/* legacy bookmark */}
      <Route path="sources" element={<Navigate to="/data-fetch-admin/added-events" replace />} />
      <Route path="" element={<Navigate to={home} replace />} />
      <Route path="*" element={<Navigate to={home} replace />} />
    </Routes>
  );
}