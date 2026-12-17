import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DataFetchAdminLayout } from '../components/DataFetchAdminLayout';
import { dataFetchPanelStyle, formatDataFetchWhen } from './dataFetchAdminShared';
import { dataFetchAdminService } from '../services/data-fetch-admin.service';
import { isSourcePublished } from './dataFetchAdminTypes';

export const DataFetchAdminPublishedData = () => {
  const panelStyle = dataFetchPanelStyle();
  const queryClient = useQueryClient();

  const { data: sources = [], isLoading } = useQuery({
    queryKey: ['data-fetch-admin', 'sources'],
    queryFn: dataFetchAdminService.listSources,
  });

  const published = sources.filter(isSourcePublished);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => dataFetchAdminService.deleteSource(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['data-fetch-admin'] });
    },
  });

  return (
    <DataFetchAdminLayout>
      <div className="admin-category-dashboard">
        <header className="admin-page-header" style={panelStyle}>
          <h1 className="admin-page-title">Published data</h1>
          <p className="admin-page-subtitle">Universities live on the public feed.</p>
        </header>

        <section className="admin-panel" style={panelStyle}>
          <div className="admin-panel__body">
            {isLoading ? (
              <p className="admin-table-empty mb-0">Loading…</p>
            ) : published.length === 0 ? (
              <p className="admin-table-empty mb-0">Nothing published yet.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>University</th>
                      <th>Location</th>
                      <th>Events</th>
                      <th>Published</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {published.map((source) => (
                      <tr key={source.id}>
                        <td className="admin-table__strong">{source.universityName}</td>
                        <td>{source.location ?? '—'}</td>
                        <td>{source.totalEvents}</td>
                        <td>{formatDataFetchWhen(source.lastSyncedAt)}</td>
                        <td className="admin-table-actions admin-table-actions--nowrap">
                          <button
                            type="button"
                            className="admin-btn-secondary admin-btn-sm text-danger"
                            disabled={deleteMutation.isPending}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Remove "${source.universityName}" from the feed and delete this source record?`,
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