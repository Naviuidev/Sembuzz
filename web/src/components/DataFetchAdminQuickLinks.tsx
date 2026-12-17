import { Link } from 'react-router-dom';

const LINKS = [
  {
    to: '/data-fetch-admin/add-events',
    icon: 'bi-plus-circle',
    title: 'Add events',
    meta: 'Register a university calendar URL',
  },
  {
    to: '/data-fetch-admin/added-events',
    icon: 'bi-journal-text',
    title: 'Added events',
    meta: 'Sources you have registered',
  },
  {
    to: '/data-fetch-admin/sync-data',
    icon: 'bi-arrow-repeat',
    title: 'Sync data',
    meta: 'Run fetch jobs for one or all sources',
  },
  {
    to: '/data-fetch-admin/synced-data',
    icon: 'bi-clock-history',
    title: 'Synced data',
    meta: 'Run history and event records',
  },
  {
    to: '/data-fetch-admin/publish-data',
    icon: 'bi-broadcast',
    title: 'Publish data',
    meta: 'Push to the public universities feed',
  },
  {
    to: '/data-fetch-admin/published-data',
    icon: 'bi-globe2',
    title: 'Published data',
    meta: 'Live universities on the site',
  },
] as const;

export function DataFetchAdminQuickLinks() {
  return (
    <div className="admin-quick-links admin-quick-links--workflow">
      {LINKS.map((link) => (
        <Link key={link.to} to={link.to} className="admin-quick-link">
          <span className="admin-quick-link__icon" aria-hidden>
            <i className={`bi ${link.icon}`} />
          </span>
          <span className="admin-quick-link__body">
            <p className="admin-quick-link__title">{link.title}</p>
            <p className="admin-quick-link__meta">{link.meta}</p>
          </span>
          <i className="bi bi-chevron-right admin-quick-link__chevron" aria-hidden />
        </Link>
      ))}
    </div>
  );
}