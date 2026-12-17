import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './config/queryClient';
import { AuthProvider } from './contexts/AuthContext';
import { SchoolAdminAuthProvider } from './contexts/SchoolAdminAuthContext';
import { CategoryAdminAuthProvider } from './contexts/CategoryAdminAuthContext';
import { SubCategoryAdminAuthProvider } from './contexts/SubCategoryAdminAuthContext';
import { AdsAdminAuthProvider } from './contexts/AdsAdminAuthContext';
import { ExternalAdminAuthProvider } from './contexts/ExternalAdminAuthContext';
import { MasterAdminAuthProvider } from './contexts/MasterAdminAuthContext';
import { DataFetchAdminAuthProvider } from './contexts/DataFetchAdminAuthContext';
import { UserAuthProvider } from './contexts/UserAuthContext';
import { ChatPopupProvider } from './contexts/ChatPopupContext';
import { StudentChatGroupsWidget } from './components/StudentChatGroupsWidget';
import { EventsFilterProvider } from './contexts/EventsFilterContext';
import { PortalRouteFallback } from './components/PortalRouteFallback';
import { PublicEvents } from './pages/PublicEvents';
import { PortalLazyPage } from './routes/lazyPortalPage';
import * as PublicPages from './routes/publicLazyPages';

const SuperAdminRoutes = lazy(() => import('./routes/SuperAdminRoutes'));
const SchoolAdminRoutes = lazy(() => import('./routes/SchoolAdminRoutes'));
const CategoryAdminRoutes = lazy(() => import('./routes/CategoryAdminRoutes'));
const SubCategoryAdminRoutes = lazy(() => import('./routes/SubCategoryAdminRoutes'));
const AdsAdminRoutes = lazy(() => import('./routes/AdsAdminRoutes'));
const ExternalAdminRoutes = lazy(() => import('./routes/ExternalAdminRoutes'));
const MasterAdminRoutes = lazy(() => import('./routes/MasterAdminRoutes'));
const DataFetchAdminRoutes = lazy(() => import('./routes/DataFetchAdminRoutes'));

/** Mount only the auth context for the active portal — avoids admin /me calls on public `/`. */
function RouteScopedAuthProviders({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();

  let tree = children;

  if (pathname.startsWith('/data-fetch-admin')) {
    tree = <DataFetchAdminAuthProvider>{tree}</DataFetchAdminAuthProvider>;
  }
  if (pathname.startsWith('/master-admin')) {
    tree = <MasterAdminAuthProvider>{tree}</MasterAdminAuthProvider>;
  }
  if (pathname.startsWith('/external-admin')) {
    tree = <ExternalAdminAuthProvider>{tree}</ExternalAdminAuthProvider>;
  }
  if (pathname.startsWith('/ads-admin')) {
    tree = <AdsAdminAuthProvider>{tree}</AdsAdminAuthProvider>;
  }
  if (pathname.startsWith('/subcategory-admin')) {
    tree = <SubCategoryAdminAuthProvider>{tree}</SubCategoryAdminAuthProvider>;
  }
  if (pathname.startsWith('/category-admin')) {
    tree = <CategoryAdminAuthProvider>{tree}</CategoryAdminAuthProvider>;
  }
  if (pathname.startsWith('/school-admin')) {
    tree = <SchoolAdminAuthProvider>{tree}</SchoolAdminAuthProvider>;
  }
  if (pathname.startsWith('/super-admin')) {
    tree = <AuthProvider>{tree}</AuthProvider>;
  }

  return <UserAuthProvider>{tree}</UserAuthProvider>;
}

function EventsLegacyRedirect() {
  const location = useLocation();
  return (
    <Navigate
      to={{ pathname: '/', search: location.search, hash: location.hash }}
      replace
      state={location.state}
    />
  );
}

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<PublicEvents />} />
      <Route path="/events" element={<EventsLegacyRedirect />} />
      <Route path="/blogs" element={<PortalLazyPage page={PublicPages.PublicBlogs} />} />
      <Route path="/blogs/:id" element={<PortalLazyPage page={PublicPages.PublicBlogDetail} />} />
      <Route path="/universities" element={<PortalLazyPage page={PublicPages.PublicUniversities} />} />
      <Route path="/university-events" element={<PortalLazyPage page={PublicPages.PublicAllUniversityEvents} />} />
      <Route path="/universities/:id" element={<PortalLazyPage page={PublicPages.PublicUniversityEvents} />} />
      <Route path="/about" element={<PortalLazyPage page={PublicPages.Home} />} />
      <Route path="/contact" element={<PortalLazyPage page={PublicPages.Contact} />} />
      <Route path="/privacy" element={<PortalLazyPage page={PublicPages.PrivacyPolicy} />} />
      <Route path="/terms" element={<PortalLazyPage page={PublicPages.TermsOfService} />} />
      <Route path="/faqs" element={<PortalLazyPage page={PublicPages.FAQs} />} />
      <Route path="/register" element={<PortalLazyPage page={PublicPages.Register} />} />
      <Route
        path="/update-verification-doc"
        element={<PortalLazyPage page={PublicPages.UpdateVerificationDoc} />}
      />
      <Route path="/verify-approval" element={<PortalLazyPage page={PublicPages.VerifyApproval} />} />
      <Route path="/login" element={<Navigate to="/" state={{ openAuth: 'login' }} replace />} />
      <Route path="/saved" element={<PortalLazyPage page={PublicPages.SavedItems} />} />
      <Route path="/notifications" element={<PortalLazyPage page={PublicPages.Notifications} />} />
      <Route path="/messages" element={<PortalLazyPage page={PublicPages.Messages} />} />
      <Route path="/profile" element={<PortalLazyPage page={PublicPages.AccountProfile} />} />
      <Route path="/profile/edit" element={<PortalLazyPage page={PublicPages.EditProfile} />} />
      <Route path="/profile/view" element={<PortalLazyPage page={PublicPages.ViewProfile} />} />

      <Route
        path="/super-admin/*"
        element={
          <Suspense fallback={<PortalRouteFallback />}>
            <SuperAdminRoutes />
          </Suspense>
        }
      />
      <Route
        path="/school-admin/*"
        element={
          <Suspense fallback={<PortalRouteFallback />}>
            <SchoolAdminRoutes />
          </Suspense>
        }
      />
      <Route
        path="/category-admin/*"
        element={
          <Suspense fallback={<PortalRouteFallback />}>
            <CategoryAdminRoutes />
          </Suspense>
        }
      />
      <Route
        path="/subcategory-admin/*"
        element={
          <Suspense fallback={<PortalRouteFallback />}>
            <SubCategoryAdminRoutes />
          </Suspense>
        }
      />
      <Route
        path="/ads-admin/*"
        element={
          <Suspense fallback={<PortalRouteFallback />}>
            <AdsAdminRoutes />
          </Suspense>
        }
      />
      <Route
        path="/external-admin/*"
        element={
          <Suspense fallback={<PortalRouteFallback />}>
            <ExternalAdminRoutes />
          </Suspense>
        }
      />
      <Route
        path="/master-admin/*"
        element={
          <Suspense fallback={<PortalRouteFallback />}>
            <MasterAdminRoutes />
          </Suspense>
        }
      />
      <Route
        path="/data-fetch-admin/*"
        element={
          <Suspense fallback={<PortalRouteFallback />}>
            <DataFetchAdminRoutes />
          </Suspense>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <RouteScopedAuthProviders>
          <ChatPopupProvider>
            <EventsFilterProvider>
              <AppRoutes />
              <StudentChatGroupsWidget />
            </EventsFilterProvider>
          </ChatPopupProvider>
        </RouteScopedAuthProviders>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;