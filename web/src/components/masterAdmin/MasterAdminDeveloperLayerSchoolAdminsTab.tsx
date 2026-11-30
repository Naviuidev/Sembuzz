import { useMemo, useState, type CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusPopup } from '../StatusPopup';
import { MasterAdminPortalAccessPicker } from './MasterAdminPortalAccessPicker';
import { MASTER_ADMIN_PORTAL_SECTION_OPTIONS } from '../../constants/masterAdminPortalSections';
import { ADMIN_PORTAL_ACCENTS } from '../../constants/adminPortalTheme';
import {
  masterAdminDeveloperLayerService,
  type SchoolMasterAdminRow,
} from '../../services/master-admin-developer-layer.service';
import {
  buildProvisionPortalAccessPayload,
  contentBundleIsActive,
  type SchoolMasterAdminPortalAccessValue,
  validateSchoolMasterAdminPortalAccess,
} from '../../utils/schoolMasterAdminPortalAccess';
import { getApiErrorMessage } from '../../utils/apiError';

const ADMINS_QUERY_KEY = ['master-admin', 'developer-layer', 'admins'] as const;

function statusLabel(row: SchoolMasterAdminRow) {
  if (!row.isActive) return 'Banned';
  if (row.isFirstLogin) return 'Awaiting first login';
  return 'Active';
}

function portalAccessFromRow(row: SchoolMasterAdminRow): SchoolMasterAdminPortalAccessValue {
  return {
    sections: row.allowedPortalSections,
    categoryIds: row.allowedCategoryIds ?? [],
    subCategoryIds: row.allowedSubCategoryIds ?? [],
  };
}

function summarizeSections(row: SchoolMasterAdminRow): string {
  const labelById = new Map(MASTER_ADMIN_PORTAL_SECTION_OPTIONS.map((o) => [o.id, o.label]));
  const labels = row.allowedPortalSections.map((id) => labelById.get(id) ?? id);
  const scope =
    contentBundleIsActive(portalAccessFromRow(row)) && row.allowedCategoryIds.length > 0
      ? ` · ${row.allowedCategoryIds.length} cat. · ${row.allowedSubCategoryIds.length} subcat.`
      : '';
  if (labels.length <= 4) {
    return `${labels.join(', ')}${scope}`;
  }
  return `${labels.slice(0, 3).join(', ')} +${labels.length - 3} more${scope}`;
}

export const MasterAdminDeveloperLayerSchoolAdminsTab = () => {
  const panelStyle = { '--admin-accent': ADMIN_PORTAL_ACCENTS.master } as CSSProperties;
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editTarget, setEditTarget] = useState<SchoolMasterAdminRow | null>(null);
  const [portalAccess, setPortalAccess] = useState<SchoolMasterAdminPortalAccessValue>({
    sections: ['dashboard', 'schools'],
    categoryIds: [],
    subCategoryIds: [],
  });
  const [accessValidationError, setAccessValidationError] = useState<string | null>(null);
  const [popup, setPopup] = useState<{ show: boolean; type: 'success' | 'error'; message: string }>({
    show: false,
    type: 'success',
    message: '',
  });

  const { data: rows = [], isLoading, isError, error: listError } = useQuery({
    queryKey: [...ADMINS_QUERY_KEY],
    queryFn: masterAdminDeveloperLayerService.listAdmins,
    retry: 1,
  });

  const listErrorMessage = isError
    ? getApiErrorMessage(listError, 'Could not load school master admins.')
    : '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const haystack = [r.email, r.firstName, r.lastName, r.school.name, r.school.refNum].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [rows, search]);

  const updateMutation = useMutation({
    mutationFn: (params: { id: string; access: SchoolMasterAdminPortalAccessValue }) => {
      const payload = buildProvisionPortalAccessPayload(params.access);
      return masterAdminDeveloperLayerService.updatePortalAccess(params.id, payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...ADMINS_QUERY_KEY] });
      setEditTarget(null);
      setPopup({
        show: true,
        type: 'success',
        message: 'Sidebar access updated. Changes apply on the admin’s next sign-in or token refresh.',
      });
    },
    onError: (err: unknown) => {
      setPopup({ show: true, type: 'error', message: getApiErrorMessage(err, 'Could not update access.') });
    },
  });

  const openEdit = (row: SchoolMasterAdminRow) => {
    setEditTarget(row);
    setPortalAccess(portalAccessFromRow(row));
    setAccessValidationError(null);
  };

  const handleSaveAccess = () => {
    if (!editTarget) return;
    const err = validateSchoolMasterAdminPortalAccess(portalAccess);
    if (err) {
      setAccessValidationError(err);
      setPopup({ show: true, type: 'error', message: err });
      return;
    }
    setAccessValidationError(null);
    updateMutation.mutate({ id: editTarget.id, access: portalAccess });
  };

  return (
  <>
      <section className="admin-panel" style={panelStyle}>
        <div className="admin-panel__body">
          <p className="admin-form-hint mb-3">
            All school master admins provisioned from this developer layer. Use Edit to change sidebar areas and content
            scope without recreating the account.
          </p>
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
              <p className="admin-form-hint admin-form-hint--error mb-0">{listErrorMessage}</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="admin-empty-state">
              <p className="mb-0">{search.trim() ? 'No matches.' : 'No school master admins provisioned yet.'}</p>
            </div>
          ) : (
            <div className="admin-table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>School</th>
                    <th>Portal access</th>
                    <th>Access method</th>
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
                        {row.school.name}
                        <br />
                        <span className="master-admin-table-meta">{row.school.refNum}</span>
                      </td>
                      <td>
                        <span className="master-admin-detail-muted" style={{ fontSize: '0.875rem' }}>
                          {summarizeSections(row)}
                        </span>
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
                        <button
                          type="button"
                          className="admin-btn-secondary admin-btn-sm"
                          onClick={() => openEdit(row)}
                        >
                          <i className="bi bi-pencil-square" aria-hidden />
                          Edit access
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {editTarget ? (
        <div className="admin-modal-overlay" role="presentation" onClick={() => setEditTarget(null)}>
          <div
            className="admin-modal admin-modal--wide master-admin-access-wizard"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dl-edit-access-title"
            onClick={(e) => e.stopPropagation()}
            style={panelStyle}
          >
            <div className="admin-modal__header">
              <h2 id="dl-edit-access-title" className="admin-modal__title">
                Edit sidebar access
              </h2>
              <button type="button" className="admin-modal__close" aria-label="Close" onClick={() => setEditTarget(null)}>
                <i className="bi bi-x-lg" aria-hidden />
              </button>
            </div>
            <div className="admin-modal__body master-admin-access-wizard__body master-admin-access-wizard__body--access">
              <p className="admin-form-hint mb-3">
                <strong>
                  {editTarget.firstName} {editTarget.lastName}
                </strong>{' '}
                · {editTarget.email} · {editTarget.school.name}
              </p>
              <MasterAdminPortalAccessPicker
                schoolId={editTarget.school.id}
                value={portalAccess}
                onChange={(next) => {
                  setPortalAccess(next);
                  setAccessValidationError(null);
                }}
                inlineError={accessValidationError}
              />
            </div>
            <div className="admin-modal__footer d-flex justify-content-end gap-2">
              <button type="button" className="admin-btn-secondary" onClick={() => setEditTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-primary"
                disabled={portalAccess.sections.length === 0 || updateMutation.isPending}
                onClick={handleSaveAccess}
              >
                {updateMutation.isPending ? 'Saving…' : 'Save access'}
              </button>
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
    </>
  );
};