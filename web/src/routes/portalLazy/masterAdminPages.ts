import { lazyNamed } from '../lazyPortalPage';

export const MasterAdminLogin = lazyNamed(() => import('../../pages/MasterAdminLogin'), 'MasterAdminLogin');
export const MasterAdminSetPassword = lazyNamed(
  () => import('../../pages/MasterAdminSetPassword'),
  'MasterAdminSetPassword',
);
export const MasterAdminDashboard = lazyNamed(
  () => import('../../pages/MasterAdminDashboard'),
  'MasterAdminDashboard',
);
export const MasterAdminSchools = lazyNamed(() => import('../../pages/MasterAdminSchools'), 'MasterAdminSchools');
export const MasterAdminSchoolDetail = lazyNamed(
  () => import('../../pages/MasterAdminSchoolDetail'),
  'MasterAdminSchoolDetail',
);
export const MasterAdminPostView = lazyNamed(() => import('../../pages/MasterAdminPostView'), 'MasterAdminPostView');
export const MasterAdminPostsPage = lazyNamed(() => import('../../pages/MasterAdminPostsPage'), 'MasterAdminPostsPage');
export const MasterAdminSocialPage = lazyNamed(() => import('../../pages/MasterAdminSocialPage'), 'MasterAdminSocialPage');
export const MasterAdminUsersPage = lazyNamed(() => import('../../pages/MasterAdminUsersPage'), 'MasterAdminUsersPage');
export const MasterAdminCategoriesPage = lazyNamed(
  () => import('../../pages/MasterAdminCategoriesPage'),
  'MasterAdminCategoriesPage',
);
export const MasterAdminSubcategoriesPage = lazyNamed(
  () => import('../../pages/MasterAdminSubcategoriesPage'),
  'MasterAdminSubcategoriesPage',
);
export const MasterAdminExternalConfigPage = lazyNamed(
  () => import('../../pages/MasterAdminExternalConfigPage'),
  'MasterAdminExternalConfigPage',
);
export const MasterAdminUpcomingPage = lazyNamed(
  () => import('../../pages/MasterAdminUpcomingPage'),
  'MasterAdminUpcomingPage',
);
export const MasterAdminAnalyticsPage = lazyNamed(
  () => import('../../pages/MasterAdminAnalyticsPage'),
  'MasterAdminAnalyticsPage',
);
export const MasterAdminRaiseRequestPage = lazyNamed(
  () => import('../../pages/MasterAdminRaiseRequestPage'),
  'MasterAdminRaiseRequestPage',
);
export const MasterAdminBlogsPage = lazyNamed(() => import('../../pages/MasterAdminBlogsPage'), 'MasterAdminBlogsPage');
export const MasterAdminDeveloperLayerPage = lazyNamed(
  () => import('../../pages/MasterAdminDeveloperLayerPage'),
  'MasterAdminDeveloperLayerPage',
);