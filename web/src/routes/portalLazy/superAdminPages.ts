import { lazy } from 'react';
import { lazyNamed } from '../lazyPortalPage';

export const SuperAdminLogin = lazyNamed(() => import('../../pages/Login'), 'SuperAdminLogin');
export const Dashboard = lazyNamed(() => import('../../pages/Dashboard'), 'Dashboard');
export const CreateSchool = lazyNamed(() => import('../../pages/CreateSchool'), 'CreateSchool');
export const SuperAdminExternal = lazyNamed(() => import('../../pages/SuperAdminExternal'), 'SuperAdminExternal');
export const CreateExternalAdmin = lazyNamed(
  () => import('../../pages/CreateExternalAdmin'),
  'CreateExternalAdmin',
);
export const SchoolDetails = lazyNamed(() => import('../../pages/SchoolDetails'), 'SchoolDetails');
export const RaiseRequest = lazyNamed(() => import('../../pages/RaiseRequest'), 'RaiseRequest');
export const Queries = lazyNamed(() => import('../../pages/Queries'), 'Queries');
export const Features = lazyNamed(() => import('../../pages/Features'), 'Features');
export const SuperAdminEventSync = lazyNamed(
  () => import('../../pages/SuperAdminEventSync'),
  'SuperAdminEventSync',
);
export const SuperAdminJsonUpload = lazy(() =>
  import('../../pages/SuperAdminJsonUpload').then((module) => ({
    default: module.SuperAdminJsonUpload,
  })),
);
export const SuperAdminMasterAdminConfig = lazyNamed(
  () => import('../../pages/SuperAdminMasterAdminConfig'),
  'SuperAdminMasterAdminConfig',
);