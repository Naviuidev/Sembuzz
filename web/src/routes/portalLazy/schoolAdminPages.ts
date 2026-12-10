import { lazyNamed } from '../lazyPortalPage';

export const SchoolAdminLogin = lazyNamed(() => import('../../pages/SchoolAdminLogin'), 'SchoolAdminLogin');
export const SchoolAdminForgotPassword = lazyNamed(
  () => import('../../pages/SchoolAdminForgotPassword'),
  'SchoolAdminForgotPassword',
);
export const SchoolAdminVerifyOtp = lazyNamed(
  () => import('../../pages/SchoolAdminVerifyOtp'),
  'SchoolAdminVerifyOtp',
);
export const SchoolAdminResetPassword = lazyNamed(
  () => import('../../pages/SchoolAdminResetPassword'),
  'SchoolAdminResetPassword',
);
export const SchoolAdminDashboard = lazyNamed(
  () => import('../../pages/SchoolAdminDashboard'),
  'SchoolAdminDashboard',
);
export const SchoolAdminCategories = lazyNamed(
  () => import('../../pages/SchoolAdminCategories'),
  'SchoolAdminCategories',
);
export const SchoolAdminPrivacy = lazyNamed(() => import('../../pages/SchoolAdminPrivacy'), 'SchoolAdminPrivacy');
export const SchoolAdminPosts = lazyNamed(() => import('../../pages/SchoolAdminPosts'), 'SchoolAdminPosts');
export const SchoolAdminQueries = lazyNamed(() => import('../../pages/SchoolAdminQueries'), 'SchoolAdminQueries');
export const SchoolAdminSettingsQueries = lazyNamed(
  () => import('../../pages/SchoolAdminSettingsQueries'),
  'SchoolAdminSettingsQueries',
);
export const SchoolAdminRaiseRequest = lazyNamed(
  () => import('../../pages/SchoolAdminRaiseRequest'),
  'SchoolAdminRaiseRequest',
);
export const SchoolAdminUsers = lazyNamed(() => import('../../pages/SchoolAdminUsers'), 'SchoolAdminUsers');
export const SchoolAdminSocialShare = lazyNamed(
  () => import('../../pages/SchoolAdminSocialShare'),
  'SchoolAdminSocialShare',
);
export const SchoolAdminUpcomingNews = lazyNamed(
  () => import('../../pages/SchoolAdminUpcomingNews'),
  'SchoolAdminUpcomingNews',
);
export const SchoolAdminAnalytics = lazyNamed(
  () => import('../../pages/SchoolAdminAnalytics'),
  'SchoolAdminAnalytics',
);
export const SchoolAdminExternalConfig = lazyNamed(
  () => import('../../pages/SchoolAdminExternalConfig'),
  'SchoolAdminExternalConfig',
);