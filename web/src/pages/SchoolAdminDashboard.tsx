import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { SchoolAdminLayout } from '../components/SchoolAdminLayout';
import { useSchoolAdminAuth } from '../contexts/SchoolAdminAuthContext';
import { ADMIN_PORTAL_ACCENTS } from '../constants/adminPortalTheme';
import { protectedQueryKey } from '../config/protectedQueryKey';
import { queryStaleTimes } from '../config/queryStaleTimes';
import { schoolAdminDashboardService } from '../services/school-admin-dashboard.service';

function statValue(loading: boolean, value: number | undefined) {
  if (loading || value === undefined) return '…';
  return value.toLocaleString();
}

const QUICK_LINKS = [
  {
    to: '/school-admin/users',
    icon: 'bi-person-plus',
    title: 'User requests',
    metaKey: 'pendingUsers' as const,
    fallbackMeta: 'Approve or deny signups',
  },
  {
    to: '/school-admin/users?tab=approved',
    icon: 'bi-person-check',
    title: 'Approved users',
    metaKey: 'approvedUsers' as const,
    fallbackMeta: 'View & manage students',
  },
  {
    to: '/school-admin/posts',
    icon: 'bi-file-post',
    title: 'Posts',
    metaKey: 'posts' as const,
    fallbackMeta: 'Create and manage school posts',
  },
  {
    to: '/school-admin/external-config',
    icon: 'bi-box-arrow-in-right',
    title: 'External config',
    metaKey: 'external' as const,
    fallbackMeta: 'Pipeline & post requests',
  },
  {
    to: '/school-admin/upcoming-news',
    icon: 'bi-calendar-event',
    title: 'Upcoming news',
    metaKey: 'upcoming' as const,
    fallbackMeta: 'Scheduled announcements',
  },
  {
    to: '/school-admin/analytics',
    icon: 'bi-graph-up-arrow',
    title: 'Analytics',
    metaKey: 'static' as const,
    fallbackMeta: 'Post views, engagement, and trends',
  },
  {
    to: '/school-admin/categories',
    icon: 'bi-folder',
    title: 'Categories',
    metaKey: 'static' as const,
    fallbackMeta: 'Organize content for your school',
  },
  {
    to: '/school-admin/users?tab=help',
    icon: 'bi-life-preserver',
    title: 'Users help',
    metaKey: 'help' as const,
    fallbackMeta: 'Queries from app users',
  },
] as const;

export const SchoolAdminDashboard = () => {
  const { user } = useSchoolAdminAuth();
  const panelStyle = { '--admin-accent': ADMIN_PORTAL_ACCENTS.school } as CSSProperties;

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: protectedQueryKey.schoolAdmin.dashboardSummary(
      user?.schoolId ?? '',
      user?.id ?? '',
    ),
    queryFn: schoolAdminDashboardService.getSummary,
    enabled: !!user?.schoolId && !!user?.id,
    staleTime: queryStaleTimes.adminDashboard,
    placeholderData: keepPreviousData,
  });

  const approvedCount = summaryLoading ? undefined : summary?.students.approved;
  const pendingCount = summaryLoading ? undefined : summary?.students.pendingApprovals;
  const postCount = summaryLoading ? undefined : summary?.posts.total;
  const publishedCount = summaryLoading ? undefined : summary?.posts.published;
  const externalPending = summaryLoading ? undefined : summary?.external.pendingTotal;
  const upcomingCount = summaryLoading ? undefined : summary?.upcoming;
  const openHelpCount = summaryLoading ? undefined : summary?.userHelp.open;
  const featureCount = user?.features?.length ?? 0;

  const metaForLink = (metaKey: (typeof QUICK_LINKS)[number]['metaKey'], fallback: string) => {
    switch (metaKey) {
      case 'pendingUsers':
        return pendingCount === undefined ? 'Loading…' : `${pendingCount} pending · ${fallback}`;
      case 'approvedUsers':
        return approvedCount === undefined
          ? 'Loading…'
          : `${approvedCount} user${approvedCount === 1 ? '' : 's'} · ${fallback}`;
      case 'posts':
        return postCount === undefined
          ? 'Loading…'
          : `${postCount} total · ${publishedCount ?? 0} published`;
      case 'external':
        return externalPending === undefined ? 'Loading…' : `${externalPending} pending · ${fallback}`;
      case 'upcoming':
        return upcomingCount === undefined
          ? 'Loading…'
          : `${upcomingCount} scheduled · ${fallback}`;
      case 'help':
        return openHelpCount === undefined
          ? 'Loading…'
          : `${openHelpCount} open · ${fallback}`;
      default:
        return fallback;
    }
  };

  return (
    <SchoolAdminLayout>
      <div className="admin-category-dashboard">
        <header className="admin-page-header" style={panelStyle}>
          <h1 className="admin-page-title">Welcome back, {user?.name ?? 'School Admin'}</h1>
          <p className="admin-page-subtitle">
            {user?.schoolName
              ? `Overview for ${user.schoolName}. Jump to a task below or use the sidebar for full tools.`
              : 'Manage your school portal, users, posts, and student experience.'}
          </p>
        </header>

        <div className="admin-analytics-stat-grid admin-category-dashboard__stats" style={panelStyle}>
          <div className="admin-analytics-stat admin-analytics-stat--scope">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Pending signups</span>
              <i className="bi bi-person-plus admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(summaryLoading, pendingCount)}</p>
            <p className="admin-analytics-stat__hint">Awaiting your approval</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--comments">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Approved users</span>
              <i className="bi bi-people admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(summaryLoading, approvedCount)}</p>
            <p className="admin-analytics-stat__hint">Students & parents</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--likes">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">School posts</span>
              <i className="bi bi-file-post admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(summaryLoading, postCount)}</p>
            <p className="admin-analytics-stat__hint">
              {summaryLoading ? '…' : `${publishedCount ?? 0} published`}
            </p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--saved">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">External queue</span>
              <i className="bi bi-box-arrow-in-right admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(summaryLoading, externalPending)}</p>
            <p className="admin-analytics-stat__hint">Pipeline & post requests</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--scope">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Upcoming news</span>
              <i className="bi bi-calendar-event admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(summaryLoading, upcomingCount)}</p>
            <p className="admin-analytics-stat__hint">Scheduled items</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--comments">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Users help</span>
              <i className="bi bi-life-preserver admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(summaryLoading, openHelpCount)}</p>
            <p className="admin-analytics-stat__hint">Open queries from the app</p>
          </div>
        </div>

        <div className="admin-dashboard-columns">
          <section className="admin-panel" style={panelStyle}>
            <div className="admin-panel__header">
              <h2 className="admin-panel__title">School details</h2>
              <span className="admin-pill admin-pill--neutral">School Admin</span>
            </div>
            <div className="admin-panel__body">
              <div className="admin-detail-grid">
                <div>
                  <span className="admin-detail-label">School name</span>
                  <p className="admin-detail-value mb-0">{user?.schoolName ?? '—'}</p>
                </div>
                <div>
                  <span className="admin-detail-label">Reference number</span>
                  <p className="admin-detail-value admin-detail-value--mono mb-0">{user?.refNum ?? '—'}</p>
                </div>
                {user?.schoolDomain ? (
                  <div>
                    <span className="admin-detail-label">School domain</span>
                    <p className="admin-detail-value mb-0">{user.schoolDomain}</p>
                  </div>
                ) : null}
                <div>
                  <span className="admin-detail-label">Admin name</span>
                  <p className="admin-detail-value mb-0">{user?.name ?? '—'}</p>
                </div>
                <div>
                  <span className="admin-detail-label">Admin email</span>
                  <p className="admin-detail-value mb-0">{user?.email ?? '—'}</p>
                </div>
                <div className="admin-detail-grid--full">
                  <span className="admin-detail-label">Enabled features</span>
                  {user?.features && user.features.length > 0 ? (
                    <div className="admin-pill-row">
                      {user.features.map((feature) => (
                        <span key={feature.code} className="admin-pill admin-pill--feature">
                          {feature.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="admin-form-hint mb-0">No features enabled for this school.</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="admin-panel" style={panelStyle}>
            <div className="admin-panel__header">
              <h2 className="admin-panel__title">Quick links</h2>
            </div>
            <div className="admin-panel__body">
              <div className="admin-quick-links">
                {QUICK_LINKS.map((link) => (
                  <Link key={link.to} to={link.to} className="admin-quick-link">
                    <span className="admin-quick-link__icon" aria-hidden>
                      <i className={`bi ${link.icon}`} />
                    </span>
                    <span className="admin-quick-link__body">
                      <p className="admin-quick-link__title">{link.title}</p>
                      <p className="admin-quick-link__meta">
                        {metaForLink(link.metaKey, link.fallbackMeta)}
                      </p>
                    </span>
                    <i className="bi bi-chevron-right admin-quick-link__chevron" aria-hidden />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </div>

        {featureCount > 0 ? (
          <section className="admin-panel admin-category-dashboard__categories" style={panelStyle}>
            <div className="admin-panel__header d-flex flex-wrap align-items-center justify-content-between gap-2">
              <h2 className="admin-panel__title mb-0">Portal capabilities</h2>
              <Link to="/school-admin/social-share" className="admin-btn-secondary btn-sm">
                Social share
              </Link>
            </div>
            <div className="admin-panel__body">
              <div className="admin-category-dash-grid">
                {user!.features!.map((feature) => (
                  <article key={feature.code} className="admin-category-dash-card">
                    <h3 className="admin-category-dash-card__title">{feature.name}</h3>
                    <p className="admin-form-hint mb-0">Enabled for {user?.schoolName ?? 'your school'}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </SchoolAdminLayout>
  );
};