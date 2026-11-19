import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SuperAdminLayout } from '../components/SuperAdminLayout';
import { StatusPopup } from '../components/StatusPopup';
import { ADMIN_PORTAL_ACCENTS } from '../constants/adminPortalTheme';
import {
  superAdminSchoolMasterAdminsService,
  type SuperAdminSchoolMasterAdminRow,
} from '../services/super-admin-school-master-admins.service';
import { getApiErrorMessage } from '../utils/apiError';

function statusLabel(row: SuperAdminSchoolMasterAdminRow) {
  if (!row.isActive) return 'Banned';
  if (row.isFirstLogin) return 'Awaiting first login';
  return 'Active';
}

export const SuperAdminMasterAdminConfig = () => {
  const panelStyle = { '--admin-accent': ADMIN_PORTAL_ACCENTS.super } as CSSProperties;
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SuperAdminSchoolMasterAdminRow | null>(null);
  const [popup, setPopup] = useState<{ show: boolean; type: 'success' | 'error'; message: string }>({
    show: false,
    type: 'success',
    message: '',
  });

  const {
    data: rows = [],
    isLoading,
    isError,
    error: listError,
  } = useQuery({
    queryKey: ['super-admin', 'school-master-admins'],
    queryFn: superAdminSchoolMasterAdminsService.list,
    retry: 1,
  });

  const listErrorMessage = isError
    ? getApiErrorMessage(listError, 'Could not load master admin access list.')
    : '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const haystack = [r.email, r.firstName, r.lastName, r.school.name, r.school.refNum].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [rows, search]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['super-admin', 'school-master-admins'] });
  };

  const banMutation = useMutation({
    mutationFn: (id: string) => superAdminSchoolMasterAdminsService.ban(id),
    onSuccess: () => {
      invalidate();
      setPopup({ show: true, type: 'success', message: 'Access banned. This email can no longer sign in.' });
    },
    onError: (err: unknown) => {
      setPopup({ show: true, type: 'error', message: getApiErrorMessage(err, 'Could not ban access.') });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => superAdminSchoolMasterAdminsService.restore(id),
    onSuccess: () => {
      invalidate();
      setPopup({ show: true, type: 'success', message: 'Access restored. This email can sign in again.' });
    },
    onError: (err: unknown) => {
      setPopup({ show: true, type: 'error', message: getApiErrorMessage(err, 'Could not restore access.') });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => superAdminSchoolMasterAdminsService.remove(id),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidate();
      setPopup({ show: true, type: 'success', message: 'School master admin access deleted.' });
    },
    onError: (err: unknown) => {
      setDeleteTarget(null);
      setPopup({ show: true, type: 'error', message: getApiErrorMessage(err, 'Could not delete access.') });
    },
  });

  return (
    <SuperAdminLayout>
      <header className="admin-page-header">
        <h1 className="admin-page-title">Master admin config</h1>
        <p className="admin-page-subtitle">
          School-scoped master admin accounts provisioned by email. Ban to block sign-in, or delete to remove access
          entirely.
        </p>
      </header>

      <section className="admin-panel" style={panelStyle}>
        <div className="admin-panel__body">
          <div className="admin-search-wrap admin-search-wrap--wide mb-4">
            <i className="bi bi-search admin-search-icon" aria-hidden />
            <input
              type="search"
              className="form-control admin-search-input"
              placeholder="Search by email, name, school, or ref…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {isLoading ? (
            <p className="master-admin-detail-muted mb-0">Loading…</p>
          ) : isError ? (
            <div className="admin-empty-state">
              <p className="admin-form-hint admin-form-hint--error mb-2">{listErrorMessage}</p>
              <p className="admin-form-hint mb-0">
                If this is a new feature, restart the API after pulling latest code. On the server, run{' '}
                <code>npx prisma migrate deploy</code> if the <code>school_master_admins</code> table is missing.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="admin-empty-state">
              <p>{search.trim() ? 'No matches.' : 'No school master admins provisioned yet.'}</p>
              <p className="admin-form-hint mb-0">
                Provision access from a school&apos;s detail page or from{' '}
                <Link to="/super-admin/schools/new">Create school</Link>.
              </p>
            </div>
          ) : (
            <div className="admin-table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>School</th>
                    <th>Access</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id} className={!row.isActive ? 'opacity-75' : undefined}>
                      <td>
                        {row.firstName} {row.lastName}
                      </td>
                      <td>
                        <a href={`mailto:${row.email}`} className="admin-table__link">
                          {row.email}
                        </a>
                      </td>
                      <td>
                        <Link to={`/super-admin/schools/${row.school.id}`} className="admin-table__link">
                          {row.school.name}
                        </Link>
                        <br />
                        <span className="master-admin-table-meta">{row.school.refNum}</span>
                      </td>
                      <td className="text-capitalize">{row.accessMethod}</td>
                      <td>
                        <span
                          className={`admin-pill mb-0 ${
                            !row.isActive
                              ? 'admin-pill--inactive'
                              : row.isFirstLogin
                                ? 'admin-pill--warning'
                                : 'admin-pill--active'
                          }`}
                        >
                          {statusLabel(row)}
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="admin-table-actions admin-table-actions--nowrap justify-content-end">
                          {row.isActive ? (
                            <button
                              type="button"
                              className="admin-btn-ban admin-btn-sm"
                              disabled={banMutation.isPending}
                              onClick={() => banMutation.mutate(row.id)}
                            >
                              <i className="bi bi-slash-circle" aria-hidden />
                              Ban
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="admin-btn-secondary admin-btn-sm"
                              disabled={restoreMutation.isPending}
                              onClick={() => restoreMutation.mutate(row.id)}
                            >
                              <i className="bi bi-arrow-counterclockwise" aria-hidden />
                              Restore
                            </button>
                          )}
                          <button
                            type="button"
                            className="admin-btn-danger admin-btn-sm"
                            disabled={deleteMutation.isPending}
                            onClick={() => setDeleteTarget(row)}
                          >
                            <i className="bi bi-trash" aria-hidden />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {deleteTarget ? (
        <div className="admin-modal-overlay" role="presentation" onClick={() => setDeleteTarget(null)}>
          <div
            className="admin-modal admin-modal--md"
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            style={panelStyle}
          >
            <div className="admin-modal__body">
              <h3 className="admin-modal__title">Delete master admin access?</h3>
              <p className="admin-modal__text">
                Remove access for <strong>{deleteTarget.email}</strong> at{' '}
                <strong>{deleteTarget.school.name}</strong>? They will not be able to sign in again until reprovisioned.
              </p>
              <div className="admin-modal__footer d-flex justify-content-end gap-2">
                <button type="button" className="admin-btn-secondary" onClick={() => setDeleteTarget(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="admin-btn-danger"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(deleteTarget.id)}
                >
                  {deleteMutation.isPending ? 'Deleting…' : 'Delete access'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <StatusPopup
        show={popup.show}
        type={popup.type}
        message={popup.message}
        onClose={() => setPopup((p) => ({ ...p, show: false }))}
      />
    </SuperAdminLayout>
  );
};