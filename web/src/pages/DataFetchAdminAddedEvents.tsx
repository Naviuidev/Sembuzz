import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { DataFetchAdminLayout } from '../components/DataFetchAdminLayout';
import { dataFetchPanelStyle, dataFetchStatusPillClass, formatDataFetchWhen } from './dataFetchAdminShared';
import { dataFetchAdminService } from '../services/data-fetch-admin.service';
import { DATA_FETCH_SYNC_INTERVALS } from './dataFetchAdminTypes';

export const DataFetchAdminAddedEvents = () => {
  const panelStyle = dataFetchPanelStyle();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const justAdded = Boolean((location.state as { justAdded?: boolean } | null)?.justAdded);
  const [syncStarting, setSyncStarting] = useState<'all' | string | null>(null);
  const [savingIntervalId, setSavingIntervalId] = useState<string | null>(null);

  const { data: sources = [], isLoading } = useQuery({
    queryKey: ['data-fetch-admin', 'sources'],
    queryFn: dataFetchAdminService.listSources,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((s) => s.status === 'syncing') ? 3000 : false,
  });

  const intervalMutation = useMutation({
    mutationFn: ({ sourceId, hours }: { sourceId: string; hours: number | null }) =>
      dataFetchAdminService.setSyncInterval(sourceId, hours),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['data-fetch-admin', 'sources'] });
    },
    onSettled: () => setSavingIntervalId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => dataFetchAdminService.deleteSource(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['data-fetch-admin'] });
    },
  });

  const setIntervalFor = (sourceId: string, value: string) => {
    setSavingIntervalId(sourceId);
    const hours = value ? Number(value) : null;
    intervalMutation.mutate({ sourceId, hours });
  };

  const readyIds = sources.filter((source) => source.syncIntervalHours != null).map((source) => source.id);
  const allReady = sources.length > 0 && readyIds.length === sources.length;

  const anySyncing = sources.some((s) => s.status === 'syncing');

  const nextRunLabel = (lastSyncedAt: string | null, hours: number | null): string => {
    if (hours == null || hours <= 0) return '—';
    if (!lastSyncedAt) return 'Due now';
    const next = new Date(new Date(lastSyncedAt).getTime() + hours * 60 * 60 * 1000);
    if (Number.isNaN(next.getTime())) return '—';
    if (next.getTime() <= Date.now()) return 'Due now';
    return next.toLocaleString();
  };

  const startSync = (sourceId?: string) => {
    if (anySyncing || syncStarting !== null) return;
    setSyncStarting(sourceId ?? 'all');
    const syncNonce =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(`df-sync-nonce:${syncNonce}`, 'pending');
    navigate('/data-fetch-admin/sync-data', {
      state: { autoSync: true, sourceId: sourceId ?? null, syncNonce },
    });
  };

  return (
    <DataFetchAdminLayout>
      <div className="admin-category-dashboard">
        <header className="admin-page-header" style={panelStyle}>
          <h1 className="admin-page-title">Added events</h1>
          <p className="admin-page-subtitle">
            Set a Timer to schedule auto-refresh. Sync stays disabled until a timer is chosen. The backend re-checks due
            sources about every 15 minutes.
          </p>
        </header>

        {justAdded ? (
          <div className="admin-form-callout admin-form-callout--success mb-3" style={panelStyle} role="status">
            Universities saved. Pick a timer for each row, then sync.
          </div>
        ) : null}

        <section className="admin-panel" style={panelStyle}>
          <div className="admin-panel__header">
            <h2 className="admin-panel__title">Sources ({sources.length})</h2>
            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="admin-btn-primary admin-btn-sm"
                disabled={syncStarting !== null || anySyncing || !allReady}
                onClick={() => startSync()}
              >
                {syncStarting === 'all' || anySyncing ? 'Syncing…' : 'Sync all'}
              </button>
              <Link to="/data-fetch-admin/add-events" className="admin-btn-secondary admin-btn-sm">
                Add events
              </Link>
            </div>
          </div>
          <div className="admin-panel__body">
            {isLoading ? (
              <p className="admin-table-empty mb-0">Loading…</p>
            ) : sources.length === 0 ? (
              <p className="admin-table-empty mb-0">
                No rows yet.{' '}
                <Link to="/data-fetch-admin/add-events" className="admin-table__link">
                  Add a university
                </Link>
                .
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>University</th>
                      <th>Location</th>
                      <th>Official Website</th>
                      <th>Events Calendar</th>
                      <th>Status</th>
                      <th>Timer</th>
                      <th>Last sync</th>
                      <th>Next run</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {sources.map((source) => {
                      const interval =
                        source.syncIntervalHours != null ? String(source.syncIntervalHours) : '';
                      const rowSyncing =
                        source.status === 'syncing' ||
                        syncStarting === source.id ||
                        syncStarting === 'all' ||
                        anySyncing;
                      return (
                        <tr key={source.id}>
                          <td className="admin-table__strong">{source.universityName}</td>
                          <td>{source.location ?? '—'}</td>
                          <td>
                            {source.officialWebsite ? (
                              <a
                                href={source.officialWebsite}
                                target="_blank"
                                rel="noreferrer"
                                className="admin-table__link"
                              >
                                {source.officialWebsite}
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>
                            <a href={source.url} target="_blank" rel="noreferrer" className="admin-table__link">
                              {source.url}
                            </a>
                          </td>
                          <td>
                            <span className={dataFetchStatusPillClass(source.status)}>{source.status}</span>
                          </td>
                          <td>
                            <select
                              className="form-select admin-form-control admin-form-control--compact"
                              aria-label={`Refresh timer for ${source.universityName}`}
                              value={interval}
                              disabled={savingIntervalId === source.id || rowSyncing}
                              onChange={(e) => setIntervalFor(source.id, e.target.value)}
                            >
                              <option value="">Select time</option>
                              {DATA_FETCH_SYNC_INTERVALS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>{formatDataFetchWhen(source.lastSyncedAt)}</td>
                          <td>{nextRunLabel(source.lastSyncedAt, source.syncIntervalHours)}</td>
                          <td className="admin-table-actions admin-table-actions--nowrap">
                            <button
                              type="button"
                              className="admin-btn-secondary admin-btn-sm"
                              disabled={rowSyncing || !interval}
                              onClick={() => startSync(source.id)}
                            >
                              {source.status === 'syncing' || syncStarting === source.id
                                ? 'Syncing…'
                                : 'Sync'}
                            </button>
                            <button
                              type="button"
                              className="admin-btn-secondary admin-btn-sm text-danger"
                              disabled={deleteMutation.isPending || syncStarting !== null}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Remove "${source.universityName}" and delete its synced events?`,
                                  )
                                ) {
                                  deleteMutation.mutate(source.id);
                                }
                              }}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </DataFetchAdminLayout>
  );
};