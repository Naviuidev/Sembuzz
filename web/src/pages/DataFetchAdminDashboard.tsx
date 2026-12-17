import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { DataFetchAdminLayout } from '../components/DataFetchAdminLayout';
import { DataFetchAdminQuickLinks } from '../components/DataFetchAdminQuickLinks';
import { queryStaleTimes } from '../config/queryStaleTimes';
import { useDataFetchAdminAuth } from '../contexts/DataFetchAdminAuthContext';
import { dataFetchAdminService } from '../services/data-fetch-admin.service';
import { dataFetchPanelStyle, dataFetchStatusPillClass, formatDataFetchWhen } from './dataFetchAdminShared';

export const DataFetchAdminDashboard = () => {
  const { user } = useDataFetchAdminAuth();
  const panelStyle = dataFetchPanelStyle();

  const { data, isLoading } = useQuery({
    queryKey: ['data-fetch-admin', 'overview'],
    queryFn: dataFetchAdminService.overview,
    staleTime: queryStaleTimes.adminDashboard,
  });

  return (
    <DataFetchAdminLayout>
      <div className="admin-category-dashboard">
        <header className="admin-page-header" style={panelStyle}>
          <h1 className="admin-page-title">Welcome back, {user?.name ?? 'Data Fetch Admin'}</h1>
          <p className="admin-page-subtitle">
            Add university URLs, sync events, review fetched data, then publish to the public feed.
          </p>
        </header>

        <section className="admin-panel mb-3" style={panelStyle}>
          <div className="admin-panel__header">
            <h2 className="admin-panel__title">Workflow</h2>
          </div>
          <div className="admin-panel__body">
            <DataFetchAdminQuickLinks />
          </div>
        </section>

        <div className="admin-analytics-stat-grid admin-category-dashboard__stats" style={panelStyle}>
          <div className="admin-analytics-stat admin-analytics-stat--scope">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Sources</span>
              <i className="bi bi-link-45deg admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{isLoading ? '…' : (data?.sourceCount ?? 0)}</p>
            <p className="admin-analytics-stat__hint">{data?.activeSources ?? 0} active</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--likes">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Fetched events</span>
              <i className="bi bi-calendar-event admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{isLoading ? '…' : (data?.totalEvents ?? 0)}</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--comments">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Recent runs</span>
              <i className="bi bi-arrow-repeat admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{isLoading ? '…' : (data?.recentRuns.length ?? 0)}</p>
          </div>
        </div>

        <section className="admin-panel" style={panelStyle}>
          <div className="admin-panel__header">
            <h2 className="admin-panel__title">Latest syncs</h2>
            <Link to="/data-fetch-admin/synced-data" className="admin-btn-secondary admin-btn-sm">
              View synced data
            </Link>
          </div>
          <div className="admin-panel__body">
            {!data?.recentRuns.length ? (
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
                      <th>Started</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentRuns.map((run) => (
                      <tr key={run.id}>
                        <td className="admin-table__strong">{run.universityName}</td>
                        <td>
                          <span className={dataFetchStatusPillClass(run.status)}>{run.status}</span>
                        </td>
                        <td>{run.eventsAdded}</td>
                        <td>{run.eventsUpdated}</td>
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