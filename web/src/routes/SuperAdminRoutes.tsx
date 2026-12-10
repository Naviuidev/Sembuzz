import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { PortalAuthLoading } from '../components/PortalRouteFallback';
import { useAuth } from '../contexts/AuthContext';
import { PortalLazyPage } from './lazyPortalPage';
import * as P from './portalLazy/superAdminPages';

export default function SuperAdminRoutes() {
  const { isAuthenticated, loading, token } = useAuth();

  const hasToken = !!token || !!localStorage.getItem('token');

  if (loading) {
    return <PortalAuthLoading />;
  }

  const shouldRedirect = isAuthenticated || hasToken;

  return (
    <Routes>
      <Route
        path=""
        element={
          shouldRedirect ? (
            <Navigate to="/super-admin/dashboard" replace />
          ) : (
            <PortalLazyPage page={P.SuperAdminLogin} />
          )
        }
      />
      <Route
        path="dashboard"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.Dashboard} />
          </ProtectedRoute>
        }
      />
      <Route
        path="schools/new"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.CreateSchool} />
          </ProtectedRoute>
        }
      />
      <Route
        path="schools/:id"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.SchoolDetails} />
          </ProtectedRoute>
        }
      />
      <Route
        path="external"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.SuperAdminExternal} />
          </ProtectedRoute>
        }
      />
      <Route
        path="external/admins/new"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.CreateExternalAdmin} />
          </ProtectedRoute>
        }
      />
      <Route path="schools/edit" element={<Navigate to="/super-admin/dashboard?tab=edit" replace />} />
      <Route path="schools/info" element={<Navigate to="/super-admin/dashboard?tab=info" replace />} />
      <Route
        path="raise-request"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.RaiseRequest} />
          </ProtectedRoute>
        }
      />
      <Route
        path="queries"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.Queries} />
          </ProtectedRoute>
        }
      />
      <Route
        path="features"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.Features} />
          </ProtectedRoute>
        }
      />
      <Route
        path="master-admin-config"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.SuperAdminMasterAdminConfig} />
          </ProtectedRoute>
        }
      />
      <Route
        path="event-sync"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.SuperAdminEventSync} />
          </ProtectedRoute>
        }
      />
      <Route
        path="json-upload"
        element={
          <ProtectedRoute>
            <PortalLazyPage page={P.SuperAdminJsonUpload} />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}