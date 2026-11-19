import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SchoolAdminLayout } from '../components/SchoolAdminLayout';
import { useSchoolAdminAuth } from '../contexts/SchoolAdminAuthContext';
import { ADMIN_PORTAL_ACCENTS } from '../constants/adminPortalTheme';
import { schoolAdminStudentsService } from '../services/school-admin-students.service';
import { schoolAdminPendingUsersService } from '../services/school-admin-pending-users.service';
import { schoolAdminPostsService } from '../services/school-admin-posts.service';
import { schoolAdminExternalPipelineService } from '../services/school-admin-external-pipeline.service';
import { schoolAdminExternalPostRequestsService } from '../services/school-admin-external-post-requests.service';
import { schoolAdminUpcomingPostsService } from '../services/school-admin-upcoming-posts.service';
import { schoolAdminUserHelpService } from '../services/school-admin-user-help.service';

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

  const { data: approvedUsers, isLoading: approvedLoading } = useQuery({
    queryKey: ['school-admin', 'students', 'approved'],
    queryFn: () => schoolAdminStudentsService.getApproved(),
    staleTime: 60_000,
  });

  const { data: pendingUsers, isLoading: pendingLoading } = useQuery({
    queryKey: ['school-admin', 'pending-users'],
    queryFn: () => schoolAdminPendingUsersService.getPendingUsers(),
    staleTime: 60_000,
  });

  const { data: posts, isLoading: postsLoading } = useQuery({
    queryKey: ['school-admin', 'posts', 'dashboard'],
    queryFn: () => schoolAdminPostsService.getPosts(),
    staleTime: 60_000,
  });

  const { data: pipelinePending, isLoading: pipelineLoading } = useQuery({
    queryKey: ['school-admin', 'external-pipeline', 'pending-count'],
    queryFn: schoolAdminExternalPipelineService.pendingCount,
    staleTime: 60_000,
  });

  const { data: postRequestPending, isLoading: postRequestLoading } = useQuery({
    queryKey: ['school-admin', 'external-post-requests', 'pending-count'],
    queryFn: schoolAdminExternalPostRequestsService.pendingCount,
    staleTime: 60_000,
  });

  const { data: upcoming, isLoading: upcomingLoading } = useQuery({
    queryKey: ['school-admin', 'upcoming-posts', 'dashboard'],
    queryFn: () => schoolAdminUpcomingPostsService.list(),
    staleTime: 60_000,
  });

  const { data: helpQueries, isLoading: helpLoading } = useQuery({
    queryKey: ['school-admin', 'user-help', 'dashboard'],
    queryFn: () => schoolAdminUserHelpService.getAll(),
    staleTime: 60_000,
  });

  const approvedCount = approvedLoading ? undefined : (approvedUsers?.length ?? 0);
  const pendingCount = pendingLoading ? undefined : (pendingUsers?.length ?? 0);
  const postCount = postsLoading ? undefined : (posts?.length ?? 0);
  const publishedCount = postsLoading
    ? undefined
    : (posts?.filter((p) => p.status === 'published' || p.publishedAt).length ?? 0);
  const externalPending =
    pipelineLoading || postRequestLoading
      ? undefined
      : (pipelinePending?.pending ?? 0) + (postRequestPending?.pending ?? 0);
  const upcomingCount = upcomingLoading ? undefined : (upcoming?.length ?? 0);
  const openHelpCount = helpLoading
    ? undefined
    : (helpQueries?.filter((q) => q.status !== 'resolved' && q.status !== 'closed').length ?? 0);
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
            <p className="admin-analytics-stat__value">{statValue(pendingLoading, pendingCount)}</p>
            <p className="admin-analytics-stat__hint">Awaiting your approval</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--comments">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Approved users</span>
              <i className="bi bi-people admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(approvedLoading, approvedCount)}</p>
            <p className="admin-analytics-stat__hint">Students & parents</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--likes">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">School posts</span>
              <i className="bi bi-file-post admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(postsLoading, postCount)}</p>
            <p className="admin-analytics-stat__hint">
              {postsLoading ? '…' : `${publishedCount ?? 0} published`}
            </p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--saved">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">External queue</span>
              <i className="bi bi-box-arrow-in-right admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">
              {statValue(pipelineLoading || postRequestLoading, externalPending)}
            </p>
            <p className="admin-analytics-stat__hint">Pipeline & post requests</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--scope">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Upcoming news</span>
              <i className="bi bi-calendar-event admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(upcomingLoading, upcomingCount)}</p>
            <p className="admin-analytics-stat__hint">Scheduled items</p>
          </div>
          <div className="admin-analytics-stat admin-analytics-stat--comments">
            <div className="admin-analytics-stat__top">
              <span className="admin-analytics-stat__label">Users help</span>
              <i className="bi bi-life-preserver admin-analytics-stat__icon" aria-hidden />
            </div>
            <p className="admin-analytics-stat__value">{statValue(helpLoading, openHelpCount)}</p>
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