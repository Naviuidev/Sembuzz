import { Navigate, Route, Routes } from 'react-router-dom';
import { MasterAdminProtectedRoute } from '../components/MasterAdminProtectedRoute';
import { PortalAuthLoading } from '../components/PortalRouteFallback';
import { useMasterAdminAuth } from '../contexts/MasterAdminAuthContext';
import { defaultPortalPathForUser } from '../utils/masterAdminPortalAccess';
import { PortalLazyPage } from './lazyPortalPage';
import * as P from './portalLazy/masterAdminPages';

export default function MasterAdminRoutes() {
  const { isAuthenticated, loading, user } = useMasterAdminAuth();

  if (loading) {
    return <PortalAuthLoading />;
  }

  const isInviteLogin =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('invite') === '1';

  const loginRedirect =
    !isInviteLogin && isAuthenticated && user
      ? user.isFirstLogin && user.role === 'school_master_admin'
        ? '/master-admin/set-password'
        : defaultPortalPathForUser(user)
      : null;

  return (
    <Routes>
      <Route
        path="login"
        element={
          loginRedirect ? <Navigate to={loginRedirect} replace /> : <PortalLazyPage page={P.MasterAdminLogin} />
        }
      />
      <Route
        path="set-password"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminSetPassword} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="dashboard"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminDashboard} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="schools"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminSchools} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="schools/:schoolId"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminSchoolDetail} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="schools/:schoolId/:section"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminSchoolDetail} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="view-post/:eventId"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminPostView} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="posts"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminPostsPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="social"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminSocialPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="users"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminUsersPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="categories"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminCategoriesPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="subcategories"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminSubcategoriesPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="external-config"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminExternalConfigPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="upcoming"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminUpcomingPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="analytics"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminAnalyticsPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="raise-request"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminRaiseRequestPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="blogs"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminBlogsPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route
        path="developer-layer"
        element={
          <MasterAdminProtectedRoute>
            <PortalLazyPage page={P.MasterAdminDeveloperLayerPage} />
          </MasterAdminProtectedRoute>
        }
      />
      <Route path="" element={<Navigate to="/master-admin/login" replace />} />
      <Route path="*" element={<Navigate to="/master-admin/dashboard" replace />} />
    </Routes>
  );
}