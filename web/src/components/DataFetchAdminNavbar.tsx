import { useNavigate } from 'react-router-dom';
import { ADMIN_PORTAL_ACCENTS, ADMIN_PORTAL_LABELS } from '../constants/adminPortalTheme';
import { useDataFetchAdminAuth } from '../contexts/DataFetchAdminAuthContext';
import { AdminNavbarActions, AdminNavbarShell } from './AdminNavbarActions';

export const DataFetchAdminNavbar = () => {
  const navigate = useNavigate();
  const { logout } = useDataFetchAdminAuth();

  const handleLogout = () => {
    logout();
    navigate('/data-fetch-admin/login');
  };

  return (
    <AdminNavbarShell
      homePath="/data-fetch-admin/dashboard"
      portalLabel={ADMIN_PORTAL_LABELS.dataFetch}
      accentColor={ADMIN_PORTAL_ACCENTS.dataFetch}
    >
      <AdminNavbarActions role="ads-admin" onLogout={handleLogout} showNotifications={false} />
    </AdminNavbarShell>
  );
};
