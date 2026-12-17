import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { DataFetchAdminLayout } from '../components/DataFetchAdminLayout';
import { dataFetchPanelStyle } from './dataFetchAdminShared';
import { dataFetchAdminService } from '../services/data-fetch-admin.service';
import {
  DATA_FETCH_MAX_ROSTER_ROWS,
  emptyDataFetchRosterRow,
  type DataFetchRosterRow,
} from './dataFetchAdminTypes';

export const DataFetchAdminAddEvents = () => {
  const panelStyle = dataFetchPanelStyle();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [rows, setRows] = useState<DataFetchRosterRow[]>([emptyDataFetchRosterRow()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const updateRow = (index: number, patch: Partial<DataFetchRosterRow>) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    if (rows.length >= DATA_FETCH_MAX_ROSTER_ROWS) return;
    setRows((prev) => [...prev, emptyDataFetchRosterRow()]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const valid = rows.filter((r) => r.university.trim() && r.eventsCalendar.trim());
    if (valid.length === 0) {
      setError('Enter at least one university and events calendar URL.');
      return;
    }
    setSaving(true);
    try {
      for (const row of valid) {
        await dataFetchAdminService.addUrl({
          universityName: row.university.trim(),
          location: row.location.trim(),
          officialWebsite: row.officialWebsite.trim(),
          url: row.eventsCalendar.trim(),
        });
      }
      await queryClient.invalidateQueries({ queryKey: ['data-fetch-admin'] });
      navigate('/data-fetch-admin/added-events', { state: { justAdded: true } });
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { message?: string } } };
      setError(ax.response?.data?.message || 'Could not save sources');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DataFetchAdminLayout>
      <div className="admin-category-dashboard">
        <form className="admin-form data-fetch-admin-roster-form" onSubmit={(e) => void handleSubmit(e)}>
          <header className="admin-page-header data-fetch-admin-page-header" style={panelStyle}>
            <h1 className="admin-page-title">Add events</h1>
            <div className="data-fetch-admin-page-header__actions">
              <button type="submit" className="admin-btn-primary admin-btn-sm" disabled={saving}>
                {saving ? 'Saving…' : 'Processed'}
              </button>
              {rows.length < DATA_FETCH_MAX_ROSTER_ROWS ? (
                <button type="button" className="admin-btn-secondary admin-btn-sm" onClick={addRow}>
                  Add more
                </button>
              ) : null}
            </div>
          </header>

          <section className="admin-panel" style={panelStyle}>
            <div className="admin-panel__body">
              <div className="admin-table-wrap data-fetch-admin-roster-form__table">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>University</th>
                      <th>Location</th>
                      <th>Official Website</th>
                      <th>Events Calendar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={index}>
                        <td>
                          <input
                            className="form-control admin-form-control"
                            value={row.university}
                            placeholder="Enter university name"
                            onChange={(e) => updateRow(index, { university: e.target.value })}
                            aria-label={`University row ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            className="form-control admin-form-control"
                            value={row.location}
                            placeholder="Enter location"
                            onChange={(e) => updateRow(index, { location: e.target.value })}
                            aria-label={`Location row ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            type="url"
                            className="form-control admin-form-control"
                            value={row.officialWebsite}
                            placeholder="Enter official website"
                            onChange={(e) => updateRow(index, { officialWebsite: e.target.value })}
                            aria-label={`Official website row ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            type="url"
                            className="form-control admin-form-control"
                            value={row.eventsCalendar}
                            placeholder="Enter events calendar URL"
                            onChange={(e) => updateRow(index, { eventsCalendar: e.target.value })}
                            aria-label={`Events calendar row ${index + 1}`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {error ? (
                <div className="admin-form-callout admin-form-callout--error" role="alert">
                  {error}
                </div>
              ) : null}
            </div>
          </section>
        </form>
      </div>
    </DataFetchAdminLayout>
  );
};