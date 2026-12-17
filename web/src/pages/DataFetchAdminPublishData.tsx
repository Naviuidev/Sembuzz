import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { DataFetchAdminLayout } from '../components/DataFetchAdminLayout';
import { dataFetchPanelStyle } from './dataFetchAdminShared';
import { dataFetchAdminService } from '../services/data-fetch-admin.service';
import { isSourceReadyToPublish } from './dataFetchAdminTypes';

export const DataFetchAdminPublishData = () => {
  const panelStyle = dataFetchPanelStyle();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [universityId, setUniversityId] = useState('');
  const [action, setAction] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const { data: sources = [], isLoading } = useQuery({
    queryKey: ['data-fetch-admin', 'sources'],
    queryFn: dataFetchAdminService.listSources,
  });

  const ready = useMemo(() => sources.filter(isSourceReadyToPublish), [sources]);
  const selected = ready.find((s) => s.id === universityId);

  const publishMutation = useMutation({
    mutationFn: (id: string) => dataFetchAdminService.publishSource(id),
    onSuccess: (res) => {
      setMessage(res.message);
      setError('');
      setAction('');
      void queryClient.invalidateQueries({ queryKey: ['data-fetch-admin'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'universities'] });
      navigate('/data-fetch-admin/published-data');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setMessage('');
      setError(err.response?.data?.message || 'Publish failed');
    },
  });

  const onApplyAction = () => {
    if (action !== 'publish-site' || !universityId) return;
    publishMutation.mutate(universityId);
  };

  return (
    <DataFetchAdminLayout>
      <div className="admin-category-dashboard">
        <header className="admin-page-header" style={panelStyle}>
          <h1 className="admin-page-title">Publish data</h1>
          <p className="admin-page-subtitle">Choose a synced university and publish it to the public site.</p>
        </header>

        <section className="admin-panel" style={panelStyle}>
          <div className="admin-panel__body">
            {isLoading ? (
              <p className="admin-table-empty mb-0">Loading…</p>
            ) : ready.length === 0 ? (
              <p className="admin-table-empty mb-0">
                No synced universities with events.{' '}
                <Link to="/data-fetch-admin/synced-data" className="admin-table__link">
                  Complete a sync first
                </Link>
                .
              </p>
            ) : (
              <div className="admin-form data-fetch-admin-publish-form">
                <div className="mb-3">
                  <label className="admin-form-label" htmlFor="df-publish-uni">
                    Synced university
                  </label>
                  <select
                    id="df-publish-uni"
                    className="form-select admin-form-control"
                    value={universityId}
                    onChange={(e) => {
                      setUniversityId(e.target.value);
                      setAction('');
                      setMessage('');
                      setError('');
                    }}
                  >
                    <option value="">Select university…</option>
                    {ready.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.universityName} ({s.totalEvents} events)
                      </option>
                    ))}
                  </select>
                </div>

                {selected ? (
                  <div className="mb-3">
                    <label className="admin-form-label" htmlFor="df-publish-action">
                      Action
                    </label>
                    <select
                      id="df-publish-action"
                      className="form-select admin-form-control"
                      value={action}
                      onChange={(e) => setAction(e.target.value)}
                    >
                      <option value="">Select action…</option>
                      <option value="publish-site">Publish to site</option>
                    </select>
                  </div>
                ) : null}

                <div className="admin-form-actions">
                  <button
                    type="button"
                    className="admin-btn-primary"
                    disabled={!universityId || action !== 'publish-site' || publishMutation.isPending}
                    onClick={onApplyAction}
                  >
                    {publishMutation.isPending ? 'Publishing…' : 'Apply'}
                  </button>
                  <Link to="/data-fetch-admin/published-data" className="admin-btn-secondary admin-btn-sm">
                    View published data
                  </Link>
                </div>

                {error ? (
                  <div className="admin-form-callout admin-form-callout--error mt-3" role="alert">
                    {error}
                  </div>
                ) : null}
                {message ? (
                  <div className="admin-form-callout admin-form-callout--success mt-3" role="status">
                    {message}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>
      </div>
    </DataFetchAdminLayout>
  );
};