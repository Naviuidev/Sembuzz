import { Navigate, Route, Routes } from 'react-router-dom';
import { ExternalAdminProtectedRoute } from '../components/ExternalAdminProtectedRoute';
import { PortalAuthLoading } from '../components/PortalRouteFallback';
import { useExternalAdminAuth } from '../contexts/ExternalAdminAuthContext';
import { PortalLazyPage } from './lazyPortalPage';
import * as P from './portalLazy/externalAdminPages';

export default function ExternalAdminRoutes() {
  const { isAuthenticated, user, loading } = useExternalAdminAuth();

  if (loading) {
    return <PortalAuthLoading />;
  }

  const loginRedirect = isAuthenticated
    ? user?.isFirstLogin
      ? '/external-admin/set-password'
      : '/external-admin/dashboard'
    : null;

  return (
    <Routes>
      <Route
        path="login"
        element={
          loginRedirect ? <Navigate to={loginRedirect} replace /> : <PortalLazyPage page={P.ExternalAdminLogin} />
        }
      />
      <Route
        path="set-password"
        element={
          !isAuthenticated ? (
            <Navigate to="/external-admin/login" replace />
          ) : user?.isFirstLogin ? (
            <PortalLazyPage page={P.ExternalAdminSetPassword} />
          ) : (
            <Navigate to="/external-admin/dashboard" replace />
          )
        }
      />
      <Route
        path="dashboard"
        element={
          <ExternalAdminProtectedRoute>
            <PortalLazyPage page={P.ExternalAdminDashboard} />
          </ExternalAdminProtectedRoute>
        }
      />
      <Route
        path="profile"
        element={
          <ExternalAdminProtectedRoute>
            <PortalLazyPage page={P.ExternalAdminProfile} />
          </ExternalAdminProtectedRoute>
        }
      />
      <Route
        path="privacy"
        element={
          <ExternalAdminProtectedRoute>
            <PortalLazyPage page={P.ExternalAdminPrivacy} />
          </ExternalAdminProtectedRoute>
        }
      />
      <Route
        path="posts"
        element={
          <ExternalAdminProtectedRoute>
            <PortalLazyPage page={P.ExternalAdminPosts} />
          </ExternalAdminProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/external-admin/dashboard" replace />} />
    </Routes>
  );
}