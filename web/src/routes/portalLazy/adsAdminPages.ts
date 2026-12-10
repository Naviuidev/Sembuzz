import { lazyNamed } from '../lazyPortalPage';

export const AdsAdminLogin = lazyNamed(() => import('../../pages/AdsAdminLogin'), 'AdsAdminLogin');
export const AdsAdminSetPassword = lazyNamed(() => import('../../pages/AdsAdminSetPassword'), 'AdsAdminSetPassword');
export const AdsAdminDashboard = lazyNamed(() => import('../../pages/AdsAdminDashboard'), 'AdsAdminDashboard');
export const AdsAdminAds = lazyNamed(() => import('../../pages/AdsAdminAds'), 'AdsAdminAds');
export const AdsAdminAdsAnalytics = lazyNamed(
  () => import('../../pages/AdsAdminAdsAnalytics'),
  'AdsAdminAdsAnalytics',
);