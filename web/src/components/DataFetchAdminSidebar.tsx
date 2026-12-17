import { ADMIN_PORTAL_ACCENTS } from '../constants/adminPortalTheme';
import { AdminSidebarNav, type AdminSidebarItem } from './AdminSidebarNav';

const menuItems: AdminSidebarItem[] = [
  { path: '/data-fetch-admin/dashboard', label: 'Dashboard', icon: 'bi-speedometer2' },
  { path: '/data-fetch-admin/add-events', label: 'Add events', icon: 'bi-plus-circle' },
  { path: '/data-fetch-admin/added-events', label: 'Added events', icon: 'bi-journal-text' },
  { path: '/data-fetch-admin/sync-data', label: 'Sync data', icon: 'bi-arrow-repeat' },
  { path: '/data-fetch-admin/synced-data', label: 'Synced data', icon: 'bi-clock-history' },
  { path: '/data-fetch-admin/publish-data', label: 'Publish data', icon: 'bi-broadcast' },
  { path: '/data-fetch-admin/published-data', label: 'Published data', icon: 'bi-globe2' },
];

export const DataFetchAdminSidebar = () => (
  <AdminSidebarNav accent={ADMIN_PORTAL_ACCENTS.dataFetch} items={menuItems} />
);