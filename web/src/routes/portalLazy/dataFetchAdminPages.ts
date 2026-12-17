import { lazyNamed } from '../lazyPortalPage';

export const DataFetchAdminLogin = lazyNamed(
  () => import('../../pages/DataFetchAdminLogin'),
  'DataFetchAdminLogin',
);
export const DataFetchAdminDashboard = lazyNamed(
  () => import('../../pages/DataFetchAdminDashboard'),
  'DataFetchAdminDashboard',
);
export const DataFetchAdminAddEvents = lazyNamed(
  () => import('../../pages/DataFetchAdminAddEvents'),
  'DataFetchAdminAddEvents',
);
export const DataFetchAdminAddedEvents = lazyNamed(
  () => import('../../pages/DataFetchAdminAddedEvents'),
  'DataFetchAdminAddedEvents',
);
export const DataFetchAdminSyncData = lazyNamed(
  () => import('../../pages/DataFetchAdminSyncData'),
  'DataFetchAdminSyncData',
);
export const DataFetchAdminSyncedData = lazyNamed(
  () => import('../../pages/DataFetchAdminSyncedData'),
  'DataFetchAdminSyncedData',
);
export const DataFetchAdminPublishData = lazyNamed(
  () => import('../../pages/DataFetchAdminPublishData'),
  'DataFetchAdminPublishData',
);
export const DataFetchAdminPublishedData = lazyNamed(
  () => import('../../pages/DataFetchAdminPublishedData'),
  'DataFetchAdminPublishedData',
);