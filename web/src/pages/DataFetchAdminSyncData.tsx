import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { DataFetchAdminLayout } from '../components/DataFetchAdminLayout';
import { dataFetchPanelStyle, dataFetchStatusPillClass, formatDataFetchWhen } from './dataFetchAdminShared';
import { dataFetchAdminService, type DataFetchSyncJob } from '../services/data-fetch-admin.service';
import { formatSyncElapsed } from './dataFetchAdminTypes';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SYNC_NONCE_PREFIX = 'df-sync-nonce:';

async function waitForSyncJob(
  jobId: string,
  onProgress: (job: DataFetchSyncJob) => void,
): Promise<DataFetchSyncJob> {
  for (;;) {
    const job = await dataFetchAdminService.getSyncJob(jobId);
    onProgress(job);
    if (job.status === 'completed' || job.status === 'failed') {
      return job;
    }
    await sleep(2000);
  }
}

export const DataFetchAdminSyncData = () => {
  const panelStyle = dataFetchPanelStyle();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const startedRef = useRef(false);

  const [phase, setPhase] = useState<'idle' | 'syncing' | 'done' | 'error'>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [statusLine, setStatusLine] = useState('Preparing sync…');
  const [error, setError] = useState('');

  const { data: runs = [], refetch } = useQuery({
    queryKey: ['data-fetch-admin', 'runs'],
    queryFn: () => dataFetchAdminService.listRuns(40),
    refetchInterval: phase === 'syncing' ? 3000 : false,
  });

  const runSync = useCallback(async (sourceId?: string | null) => {
    setPhase('syncing');
    setError('');
    setStatusLine(sourceId ? 'Starting sync for this university…' : 'Starting sync for all universities…');
    const start = Date.now();
    const timer = window.setInterval(() => setElapsedMs(Date.now() - start), 500);

    try {
      const res = sourceId
        ? await dataFetchAdminService.syncOne(sourceId)
        : await dataFetchAdminService.syncAll();
      if (res.jobId) {
        const finalJob = await waitForSyncJob(res.jobId, (job) => {
          if (job.progressTotal > 0) {
            setStatusLine(
              `Syncing universities (${job.progressDone}/${job.progressTotal})… ${job.message || ''}`.trim(),
            );
          } else if (job.message) {
            setStatusLine(job.message);
          }
        });
        if (finalJob.status === 'failed') {
          throw new Error(finalJob.error || 'Sync job failed');
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['data-fetch-admin'] });
      await refetch();
      setPhase('done');
      setStatusLine('Sync finished. Earlier runs stay in the table below.');
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { message?: string } }; message?: string };
      setPhase('error');
      setError(ax.response?.data?.message || ax.message || 'Sync failed');
      await refetch();
    } finally {
      window.clearInterval(timer);
    }
  }, [queryClient, refetch]);

  useEffect(() => {
    const state = location.state as {
      autoSync?: boolean;
      sourceId?: string | null;
      syncNonce?: string;
    } | null;
    if (!state?.autoSync || startedRef.current) return;

    // One-shot nonce: refresh / remount must not restart the same sync.
    const nonce = state.syncNonce?.trim();
    if (!nonce) return;
    const key = `${SYNC_NONCE_PREFIX}${nonce}`;
    if (sessionStorage.getItem(key) !== 'pending') return;
    sessionStorage.setItem(key, 'consumed');

    startedRef.current = true;
    const sourceId = state.sourceId ?? null;
    navigate(location.pathname, { replace: true, state: null });
    void runSync(sourceId);
  }, [location.pathname, location.state, navigate, runSync]);

  return (
    <DataFetchAdminLayout>
      <div className="admin-category-dashboard">
        <header className="admin-page-header" style={panelStyle}>
          <h1 className="admin-page-title">Sync data</h1>
          <p className="admin-page-subtitle">Added, updated, and skipped counts from this run and earlier syncs.</p>
        </header>

        {phase === 'syncing' ? (
          <div className="data-fetch-admin-sync-progress mb-3" role="status">
            <p className="data-fetch-admin-sync-progress__label mb-1">Syncing…</p>
            <p className="data-fetch-admin-sync-progress__timer mb-2">{formatSyncElapsed(elapsedMs)}</p>
            <p className="admin-form-hint mb-0">{statusLine}</p>
          </div>
        ) : null}

        {phase === 'done' ? (
          <div className="admin-form-callout admin-form-callout--success mb-3" role="status">
            {statusLine}
          </div>
        ) : null}

        {phase === 'error' ? (
          <div className="admin-form-callout admin-form-callout--error mb-3" role="alert">
            {error}
          </div>
        ) : null}

        <section className="admin-panel" style={panelStyle}>
          <div className="admin-panel__header">
            <h2 className="admin-panel__title">Sync runs</h2>
          </div>
          <div className="admin-panel__body">
            {runs.length === 0 ? (
              <p className="admin-table-empty mb-0">No sync runs yet.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>University</th>
                      <th>Status</th>
                      <th>Added</th>
                      <th>Updated</th>
                      <th>Skipped</th>
                      <th>Started</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((run) => (
                      <tr key={run.id}>
                        <td className="admin-table__strong">{run.universityName}</td>
                        <td>
                          <span className={dataFetchStatusPillClass(run.status)}>{run.status}</span>
                        </td>
                        <td>{run.eventsAdded}</td>
                        <td>{run.eventsUpdated}</td>
                        <td>{run.eventsSkipped}</td>
                        <td>{formatDataFetchWhen(run.startedAt)}</td>
                      </tr>
                    ))}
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