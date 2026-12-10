import { Navigate, Route, Routes } from 'react-router-dom';
import { AdsAdminProtectedRoute } from '../components/AdsAdminProtectedRoute';
import { PortalAuthLoading } from '../components/PortalRouteFallback';
import { useAdsAdminAuth } from '../contexts/AdsAdminAuthContext';
import { PortalLazyPage } from './lazyPortalPage';
import * as P from './portalLazy/adsAdminPages';

export default function AdsAdminRoutes() {
  const { isAuthenticated, user, loading } = useAdsAdminAuth();

  if (loading) {
    return <PortalAuthLoading />;
  }

  const loginRedirect = isAuthenticated
    ? user?.isFirstLogin
      ? '/ads-admin/set-password'
      : '/ads-admin/dashboard'
    : null;

  return (
    <Routes>
      <Route
        path="login"
        element={loginRedirect ? <Navigate to={loginRedirect} replace /> : <PortalLazyPage page={P.AdsAdminLogin} />}
      />
      <Route
        path="set-password"
        element={
          !isAuthenticated ? (
            <Navigate to="/ads-admin/login" replace />
          ) : user?.isFirstLogin ? (
            <PortalLazyPage page={P.AdsAdminSetPassword} />
          ) : (
            <Navigate to="/ads-admin/dashboard" replace />
          )
        }
      />
      <Route
        path="dashboard"
        element={
          <AdsAdminProtectedRoute>
            <PortalLazyPage page={P.AdsAdminDashboard} />
          </AdsAdminProtectedRoute>
        }
      />
      <Route
        path="ads"
        element={
          <AdsAdminProtectedRoute>
            <PortalLazyPage page={P.AdsAdminAds} />
          </AdsAdminProtectedRoute>
        }
      />
      <Route
        path="ads-analytics"
        element={
          <AdsAdminProtectedRoute>
            <PortalLazyPage page={P.AdsAdminAdsAnalytics} />
          </AdsAdminProtectedRoute>
        }
      />
    </Routes>
  );
}