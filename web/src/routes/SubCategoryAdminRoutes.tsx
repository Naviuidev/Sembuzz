import { Navigate, Route, Routes } from 'react-router-dom';
import { SubCategoryAdminProtectedRoute } from '../components/SubCategoryAdminProtectedRoute';
import { PortalAuthLoading } from '../components/PortalRouteFallback';
import { useSubCategoryAdminAuth } from '../contexts/SubCategoryAdminAuthContext';
import { PortalLazyPage } from './lazyPortalPage';
import * as P from './portalLazy/subCategoryAdminPages';

export default function SubCategoryAdminRoutes() {
  const { isAuthenticated, loading } = useSubCategoryAdminAuth();

  if (loading) {
    return <PortalAuthLoading />;
  }

  return (
    <Routes>
      <Route
        path="login"
        element={
          isAuthenticated ? (
            <Navigate to="/subcategory-admin/dashboard" replace />
          ) : (
            <PortalLazyPage page={P.SubCategoryAdminLogin} />
          )
        }
      />
      <Route path="forgot-password" element={<PortalLazyPage page={P.SubcategoryAdminForgotPassword} />} />
      <Route path="forgot-password/verify-otp" element={<PortalLazyPage page={P.SubcategoryAdminVerifyOtp} />} />
      <Route path="forgot-password/reset" element={<PortalLazyPage page={P.SubcategoryAdminResetPassword} />} />
      <Route
        path="change-password"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubCategoryAdminChangePassword} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route
        path="dashboard"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubCategoryAdminDashboard} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route
        path="posts"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubCategoryAdminPosts} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route
        path="external-config"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubCategoryAdminExternalConfig} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route path="post-event" element={<PortalLazyPage page={P.SubCategoryAdminPostEvent} />} />
      <Route
        path="blogs"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubCategoryAdminBlogs} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route path="post-blog" element={<Navigate to="/subcategory-admin/blogs?tab=post-blog" replace />} />
      <Route path="blog-pending" element={<Navigate to="/subcategory-admin/blogs?tab=blog-pending" replace />} />
      <Route path="blog-approved" element={<Navigate to="/subcategory-admin/blogs?tab=blog-approved" replace />} />
      <Route
        path="blog-corrections"
        element={<Navigate to="/subcategory-admin/blogs?tab=blog-suggestions" replace />}
      />
      <Route path="blog-rejected" element={<Navigate to="/subcategory-admin/blogs?tab=blog-rejected" replace />} />
      <Route path="approvals-pending" element={<Navigate to="/subcategory-admin/posts?tab=pending" replace />} />
      <Route
        path="approvals-rejected"
        element={<Navigate to="/subcategory-admin/received-corrections" replace />}
      />
      <Route path="approved" element={<Navigate to="/subcategory-admin/posts?tab=approved" replace />} />
      <Route
        path="analytics"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubcategoryAdminAnalytics} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route
        path="raise-query"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubCategoryAdminRaiseRequest} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route
        path="queries"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubCategoryAdminQueries} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route
        path="privacy"
        element={
          <SubCategoryAdminProtectedRoute>
            <PortalLazyPage page={P.SubCategoryAdminPrivacy} />
          </SubCategoryAdminProtectedRoute>
        }
      />
      <Route path="messages" element={<Navigate to="/subcategory-admin/privacy?tab=messages" replace />} />
      <Route
        path="received-corrections"
        element={<Navigate to="/subcategory-admin/posts?tab=corrections" replace />}
      />
    </Routes>
  );
}