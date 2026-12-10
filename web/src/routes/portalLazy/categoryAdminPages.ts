import { lazyNamed } from '../lazyPortalPage';

export const CategoryAdminLogin = lazyNamed(() => import('../../pages/CategoryAdminLogin'), 'CategoryAdminLogin');
export const CategoryAdminForgotPassword = lazyNamed(
  () => import('../../pages/CategoryAdminForgotPassword'),
  'CategoryAdminForgotPassword',
);
export const CategoryAdminVerifyOtp = lazyNamed(
  () => import('../../pages/CategoryAdminVerifyOtp'),
  'CategoryAdminVerifyOtp',
);
export const CategoryAdminResetPassword = lazyNamed(
  () => import('../../pages/CategoryAdminResetPassword'),
  'CategoryAdminResetPassword',
);
export const CategoryAdminChangePassword = lazyNamed(
  () => import('../../pages/CategoryAdminChangePassword'),
  'CategoryAdminChangePassword',
);
export const CategoryAdminDashboard = lazyNamed(
  () => import('../../pages/CategoryAdminDashboard'),
  'CategoryAdminDashboard',
);
export const CategoryAdminQueries = lazyNamed(
  () => import('../../pages/CategoryAdminQueries'),
  'CategoryAdminQueries',
);
export const CategoryAdminRaiseRequest = lazyNamed(
  () => import('../../pages/CategoryAdminRaiseRequest'),
  'CategoryAdminRaiseRequest',
);
export const CategoryAdminPrivacy = lazyNamed(
  () => import('../../pages/CategoryAdminPrivacy'),
  'CategoryAdminPrivacy',
);
export const CategoryAdminPosts = lazyNamed(() => import('../../pages/CategoryAdminPosts'), 'CategoryAdminPosts');
export const CategoryAdminBlogs = lazyNamed(() => import('../../pages/CategoryAdminBlogs'), 'CategoryAdminBlogs');
export const CategoryAdminAnalytics = lazyNamed(
  () => import('../../pages/CategoryAdminAnalytics'),
  'CategoryAdminAnalytics',
);
export const CategoryAdminAds = lazyNamed(() => import('../../pages/CategoryAdminAds'), 'CategoryAdminAds');
export const CategoryAdminAdsAnalytics = lazyNamed(
  () => import('../../pages/CategoryAdminAdsAnalytics'),
  'CategoryAdminAdsAnalytics',
);