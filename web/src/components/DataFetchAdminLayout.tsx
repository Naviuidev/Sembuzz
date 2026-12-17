import type { CSSProperties, ReactNode } from 'react';
import { ADMIN_PORTAL_ACCENTS } from '../constants/adminPortalTheme';
import '../styles/data-fetch-admin.css';
import { AdminPortalLayout } from './AdminPortalLayout';
import { DataFetchAdminNavbar } from './DataFetchAdminNavbar';
import { DataFetchAdminSidebar } from './DataFetchAdminSidebar';

export const DataFetchAdminLayout = ({ children }: { children: ReactNode }) => {
  const shellStyle = { '--admin-accent': ADMIN_PORTAL_ACCENTS.dataFetch } as CSSProperties;

  return (
    <AdminPortalLayout navbar={<DataFetchAdminNavbar />} sidebar={<DataFetchAdminSidebar />}>
      <div className="data-fetch-admin-page" style={shellStyle}>
        {children}
      </div>
    </AdminPortalLayout>
  );
};
