import { Navigate, Route, Routes } from 'react-router-dom';
import { SchoolAdminProtectedRoute } from '../components/SchoolAdminProtectedRoute';
import { PortalAuthLoading } from '../components/PortalRouteFallback';
import { useSchoolAdminAuth } from '../contexts/SchoolAdminAuthContext';
import { PortalLazyPage } from './lazyPortalPage';
import * as P from './portalLazy/schoolAdminPages';

export default function SchoolAdminRoutes() {
  const { isAuthenticated, loading } = useSchoolAdminAuth();

  if (loading) {
    return <PortalAuthLoading />;
  }

  return (
    <Routes>
      <Route
        path="login"
        element={
          isAuthenticated ? (
            <Navigate to="/school-admin/dashboard" replace />
          ) : (
            <PortalLazyPage page={P.SchoolAdminLogin} />
          )
        }
      />
      <Route path="forgot-password" element={<PortalLazyPage page={P.SchoolAdminForgotPassword} />} />
      <Route path="forgot-password/verify-otp" element={<PortalLazyPage page={P.SchoolAdminVerifyOtp} />} />
      <Route path="forgot-password/reset" element={<PortalLazyPage page={P.SchoolAdminResetPassword} />} />
      <Route
        path="dashboard"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminDashboard} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route path="messages" element={<Navigate to="/school-admin/privacy?tab=message-config" replace />} />
      <Route path="user-requests" element={<Navigate to="/school-admin/users" replace />} />
      <Route
        path="users"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminUsers} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route path="user-help" element={<Navigate to="/school-admin/users?tab=help" replace />} />
      <Route path="approved-users" element={<Navigate to="/school-admin/users?tab=approved" replace />} />
      <Route path="automated-users" element={<Navigate to="/school-admin/users?tab=automated" replace />} />
      <Route path="total-users" element={<Navigate to="/school-admin/users?tab=total" replace />} />
      <Route path="approved-posts" element={<Navigate to="/school-admin/posts?tab=approved" replace />} />
      <Route
        path="categories"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminCategories} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route
        path="privacy"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminPrivacy} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route
        path="external-config"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminExternalConfig} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route path="create-post" element={<Navigate to="/school-admin/posts" replace />} />
      <Route
        path="posts"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminPosts} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route
        path="raise-request"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminRaiseRequest} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route
        path="queries"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminQueries} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route
        path="settings/queries"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminSettingsQueries} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route
        path="social-share"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminSocialShare} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route
        path="upcoming-news"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminUpcomingNews} />
          </SchoolAdminProtectedRoute>
        }
      />
      <Route
        path="analytics"
        element={
          <SchoolAdminProtectedRoute>
            <PortalLazyPage page={P.SchoolAdminAnalytics} />
          </SchoolAdminProtectedRoute>
        }
      />
    </Routes>
  );
}