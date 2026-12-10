import { lazyNamed } from '../lazyPortalPage';

export const ExternalAdminLogin = lazyNamed(() => import('../../pages/ExternalAdminLogin'), 'ExternalAdminLogin');
export const ExternalAdminSetPassword = lazyNamed(
  () => import('../../pages/ExternalAdminSetPassword'),
  'ExternalAdminSetPassword',
);
export const ExternalAdminDashboard = lazyNamed(
  () => import('../../pages/ExternalAdminDashboard'),
  'ExternalAdminDashboard',
);
export const ExternalAdminProfile = lazyNamed(
  () => import('../../pages/ExternalAdminProfile'),
  'ExternalAdminProfile',
);
export const ExternalAdminPrivacy = lazyNamed(
  () => import('../../pages/ExternalAdminPrivacy'),
  'ExternalAdminPrivacy',
);
export const ExternalAdminPosts = lazyNamed(() => import('../../pages/ExternalAdminPosts'), 'ExternalAdminPosts');