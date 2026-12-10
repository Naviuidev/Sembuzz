import { Navigate, Route, Routes } from 'react-router-dom';
import { CategoryAdminProtectedRoute } from '../components/CategoryAdminProtectedRoute';
import { PortalAuthLoading } from '../components/PortalRouteFallback';
import { useCategoryAdminAuth } from '../contexts/CategoryAdminAuthContext';
import { PortalLazyPage } from './lazyPortalPage';
import * as P from './portalLazy/categoryAdminPages';

export default function CategoryAdminRoutes() {
  const { isAuthenticated, loading } = useCategoryAdminAuth();

  if (loading) {
    return <PortalAuthLoading />;
  }

  return (
    <Routes>
      <Route
        path="login"
        element={
          isAuthenticated ? (
            <Navigate to="/category-admin/dashboard" replace />
          ) : (
            <PortalLazyPage page={P.CategoryAdminLogin} />
          )
        }
      />
      <Route path="forgot-password" element={<PortalLazyPage page={P.CategoryAdminForgotPassword} />} />
      <Route path="forgot-password/verify-otp" element={<PortalLazyPage page={P.CategoryAdminVerifyOtp} />} />
      <Route path="forgot-password/reset" element={<PortalLazyPage page={P.CategoryAdminResetPassword} />} />
      <Route
        path="change-password"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminChangePassword} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route
        path="dashboard"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminDashboard} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route
        path="posts"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminPosts} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route path="pending-approvals" element={<Navigate to="/category-admin/posts" replace />} />
      <Route
        path="blogs"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminBlogs} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route path="approved-posts" element={<Navigate to="/category-admin/posts?tab=approved" replace />} />
      <Route
        path="analytics"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminAnalytics} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route
        path="ads"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminAds} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route
        path="ads-analytics"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminAdsAnalytics} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route path="category" element={<Navigate to="/category-admin/dashboard" replace />} />
      <Route
        path="raise-request"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminRaiseRequest} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route
        path="queries"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminQueries} />
          </CategoryAdminProtectedRoute>
        }
      />
      <Route path="messages" element={<Navigate to="/category-admin/privacy?tab=message-config" replace />} />
      <Route
        path="privacy"
        element={
          <CategoryAdminProtectedRoute>
            <PortalLazyPage page={P.CategoryAdminPrivacy} />
          </CategoryAdminProtectedRoute>
        }
      />
    </Routes>
  );
}