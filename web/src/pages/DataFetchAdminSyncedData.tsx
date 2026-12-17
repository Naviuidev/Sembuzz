import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { DataFetchAdminLayout } from '../components/DataFetchAdminLayout';
import {
  dataFetchPanelStyle,
  formatDataFetchSyncError,
  formatDataFetchWhen,
  isOpenAiBillingSyncError,
} from './dataFetchAdminShared';
import { dataFetchAdminService } from '../services/data-fetch-admin.service';
import { isSourceSyncedForDisplay } from './dataFetchAdminTypes';

export const DataFetchAdminSyncedData = () => {
  const panelStyle = dataFetchPanelStyle();
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const { data: sources = [], isLoading } = useQuery({
    queryKey: ['data-fetch-admin', 'sources'],
    queryFn: dataFetchAdminService.listSources,
  });

  const { data: runs = [] } = useQuery({
    queryKey: ['data-fetch-admin', 'runs'],
    queryFn: () => dataFetchAdminService.listRuns(20),
  });

  const synced = sources.filter(isSourceSyncedForDisplay);
  const selected = synced.find((source) => source.id === selectedSourceId) ?? null;
  const latestRun = runs[0];
  const hasBillingFailure = isOpenAiBillingSyncError(latestRun?.error);

  const { data: eventsData, isLoading: eventsLoading } = useQuery({
    queryKey: ['data-fetch-admin', 'events', selectedSourceId, page],
    queryFn: () =>
      dataFetchAdminService.listEvents({
        sourceId: selectedSourceId!,
        page,
        pageSize: 25,
        sort: 'startDate',
        order: 'asc',
      }),
    enabled: Boolean(selectedSourceId),
  });

  const items = eventsData?.items ?? [];
  const total = eventsData?.total ?? 0;
  const pageSize = eventsData?.pageSize ?? 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const selectSource = (sourceId: string) => {
    setSelectedSourceId((prev) => (prev === sourceId ? null : sourceId));
    setPage(1);
  };

  return (
    <DataFetchAdminLayout>
      <div className="admin-category-dashboard">
        <header className="admin-page-header" style={panelStyle}>
          <h1 className="admin-page-title">Synced data</h1>
          <p className="admin-page-subtitle">Click a university card to view its fetched events.</p>
        </header>

        {hasBillingFailure ? (
          <div className="admin-form-callout admin-form-callout--error mb-3" style={panelStyle} role="alert">
            Sync needs OpenAI credits. Add billing or update <code>OPENAI_API_KEY</code> in backend/.env, restart the API,
            then sync again.{' '}
            {latestRun?.error ? (
              <span className="d-block mt-2 admin-table__sub">{formatDataFetchSyncError(latestRun.error)}</span>
            ) : null}
          </div>
        ) : null}

        <section className="admin-panel mb-3" style={panelStyle}>
          <div className="admin-panel__header">
            <h2 className="admin-panel__title">Universities ({synced.length})</h2>
            <Link to="/data-fetch-admin/publish-data" className="admin-btn-secondary admin-btn-sm">
              Publish data
            </Link>
          </div>
          <div className="admin-panel__body">
            {isLoading ? (
              <p className="admin-table-empty mb-0">Loading…</p>
            ) : synced.length === 0 ? (
              <p className="admin-table-empty mb-0">
                No completed syncs yet.{' '}
                <Link to="/data-fetch-admin/added-events" className="admin-table__link">
                  Run sync from Added events
                </Link>
                .
              </p>
            ) : (
              <ul className="data-fetch-admin-uni-cards">
                {synced.map((source) => {
                  const active = selectedSourceId === source.id;
                  return (
                    <li key={source.id}>
                      <button
                        type="button"
                        className={`data-fetch-admin-uni-card${active ? ' is-active' : ''}`}
                        onClick={() => selectSource(source.id)}
                      >
                        <span className="data-fetch-admin-uni-card__title">{source.universityName}</span>
                        <span className="data-fetch-admin-uni-card__meta">
                          {source.totalEvents} event{source.totalEvents === 1 ? '' : 's'} · {source.status}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {selected ? (
          <section className="admin-panel" style={panelStyle}>
            <div className="admin-panel__header">
              <h2 className="admin-panel__title">
                {selected.universityName} · fetched events ({total})
              </h2>
              <button
                type="button"
                className="admin-btn-secondary admin-btn-sm"
                onClick={() => setSelectedSourceId(null)}
              >
                Close
              </button>
            </div>
            <div className="admin-panel__body">
              {eventsLoading ? (
                <p className="admin-table-empty mb-0">Loading events…</p>
              ) : items.length === 0 ? (
                <p className="admin-table-empty mb-0">No events stored for this university yet.</p>
              ) : (
                <>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Title</th>
                          <th>When</th>
                          <th>Venue</th>
                          <th>Category</th>
                          <th>Organizer</th>
                          <th>Detail</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((ev) => (
                          <tr key={ev.id}>
                            <td>
                              <span className="admin-table__strong">{ev.title}</span>
                              {ev.summary || ev.description ? (
                                <span className="admin-table__sub">
                                  {(ev.summary || ev.description || '').slice(0, 140)}
                                  {(ev.summary || ev.description || '').length > 140 ? '…' : ''}
                                </span>
                              ) : null}
                            </td>
                            <td>
                              {formatDataFetchWhen(ev.startDate)}
                              {ev.rawTimeText ? <span className="admin-table__sub">{ev.rawTimeText}</span> : null}
                            </td>
                            <td>{ev.venue ?? '—'}</td>
                            <td>{ev.category ?? '—'}</td>
                            <td>{ev.organizer ?? '—'}</td>
                            <td>
                              {ev.detailUrl ? (
                                <a href={ev.detailUrl} target="_blank" rel="noreferrer" className="admin-table__link">
                                  Open
                                </a>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {totalPages > 1 ? (
                    <div className="admin-pager">
                      <button
                        type="button"
                        className="admin-btn-secondary admin-btn-sm"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => p - 1)}
                      >
                        Previous
                      </button>
                      <span className="small text-muted">
                        Page {page} of {totalPages}
                      </span>
                      <button
                        type="button"
                        className="admin-btn-secondary admin-btn-sm"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Next
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </section>
        ) : null}
      </div>
    </DataFetchAdminLayout>
  );
};