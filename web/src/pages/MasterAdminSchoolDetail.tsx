import type { CSSProperties } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useMasterAdminAuth } from '../contexts/MasterAdminAuthContext';
import { getApiErrorMessage } from '../utils/apiError';
import { isPlatformMasterAdmin } from '../utils/masterAdminPortalAccess';
import { MasterAdminSchoolSectionContent } from '../components/masterAdmin/MasterAdminSchoolSectionViews';
import { MasterAdminLayout } from '../components/MasterAdminLayout';
import { MasterAdminSchoolSecondaryNav } from '../components/MasterAdminSchoolSecondaryNav';
import { ADMIN_PORTAL_ACCENTS } from '../constants/adminPortalTheme';
import {
  getMasterAdminSectionsForSchool,
  isMasterAdminSchoolSectionId,
  type MasterAdminSchoolSectionDef,
  type MasterAdminSchoolSectionId,
} from '../constants/masterAdminSchoolSections';
import { protectedQueryKey } from '../config/protectedQueryKey';
import { queryStaleTimes } from '../config/queryStaleTimes';
import { masterAdminSchoolsService } from '../services/master-admin-schools.service';

const OVERVIEW_SECTION: MasterAdminSchoolSectionDef = {
  id: 'overview',
  label: 'Overview',
  icon: 'bi-grid-1x2',
  always: true,
};

const SECTION_LABELS: Record<MasterAdminSchoolSectionId, string> = {
  overview: 'Overview',
  posts: 'Posts',
  social: 'Social share',
  users: 'Users',
  categories: 'Categories',
  subcategories: 'Subcategories',
  'external-config': 'External config',
  upcoming: 'Upcoming news',
  analytics: 'Analytics',
  'raise-request': 'Raise request',
  blogs: 'Blogs',
};

function SectionPageTitle({ section, schoolName }: { section: MasterAdminSchoolSectionId; schoolName: string }) {
  if (section === 'overview') return null;
  return <h2 className="master-admin-section-title">{SECTION_LABELS[section] ?? schoolName}</h2>;
}

export const MasterAdminSchoolDetail = () => {
  const { schoolId, section: sectionParam } = useParams<{ schoolId: string; section?: string }>();
  const panelStyle = { '--admin-accent': ADMIN_PORTAL_ACCENTS.master } as CSSProperties;
  const { user, loading: authLoading } = useMasterAdminAuth();

  const activeSection: MasterAdminSchoolSectionId =
    sectionParam && isMasterAdminSchoolSectionId(sectionParam) ? sectionParam : 'overview';

  const needsCategoryTree = activeSection !== 'overview';

  const actorSub = user?.id ?? '';
  const actorRole = user?.role ?? '';

  const { data: summary } = useQuery({
    queryKey: protectedQueryKey.masterAdmin.schoolOverviewSummary(
      schoolId!,
      actorSub,
      actorRole,
    ),
    queryFn: () => masterAdminSchoolsService.getOverviewSummary(schoolId!),
    enabled: Boolean(schoolId) && Boolean(actorSub),
    staleTime: queryStaleTimes.masterAdminOverview,
    retry: 1,
  });

  const {
    data: overview,
    isLoading: overviewLoading,
    isError,
    error,
  } = useQuery({
    queryKey: protectedQueryKey.masterAdmin.schoolOverview(schoolId!, actorSub, actorRole),
    queryFn: () => masterAdminSchoolsService.getOverview(schoolId!),
    enabled: Boolean(schoolId) && Boolean(actorSub),
    staleTime: queryStaleTimes.masterAdminOverview,
    retry: 1,
  });

  const displayOverview = overview ?? (needsCategoryTree ? undefined : summary);
  const isLoading = needsCategoryTree ? overviewLoading && !overview : overviewLoading && !displayOverview;

  const loadErrorMessage = isError
    ? getApiErrorMessage(error, 'Could not load this school.')
    : null;

  if (!schoolId) {
    return <Navigate to="/master-admin/schools" replace />;
  }

  if (
    !authLoading &&
    user &&
    !isPlatformMasterAdmin(user) &&
    user.schoolId &&
    schoolId !== user.schoolId
  ) {
    return <Navigate to={`/master-admin/schools/${user.schoolId}${sectionParam ? `/${sectionParam}` : ''}`} replace />;
  }

  if (sectionParam && !isMasterAdminSchoolSectionId(sectionParam)) {
    return <Navigate to={`/master-admin/schools/${schoolId}`} replace />;
  }

  const enabledCodes = displayOverview?.enabledFeatures.map((f) => f.code) ?? [];
  const featureSections = displayOverview ? getMasterAdminSectionsForSchool(enabledCodes) : [];
  const sections: MasterAdminSchoolSectionDef[] = [OVERVIEW_SECTION, ...featureSections];

  if (displayOverview && activeSection !== 'overview' && !sections.some((s) => s.id === activeSection)) {
    return <Navigate to={`/master-admin/schools/${schoolId}`} replace />;
  }

  return (
    <MasterAdminLayout>
      <div className="master-admin-school-detail-page" style={panelStyle}>
        <MasterAdminSchoolSecondaryNav sections={sections} schoolName={displayOverview?.school.name} />
        <div className="master-admin-school-content">
          <div className="master-admin-school-content-toolbar">
            <Link to="/master-admin/schools" className="admin-btn-secondary">
              <i className="bi bi-arrow-left me-2" aria-hidden />
              Back to all schools
            </Link>
          </div>
          {isLoading ? (
            <p className="master-admin-detail-muted">Loading school…</p>
          ) : isError || !displayOverview ? (
            <div className="admin-empty-state">
              <p className="master-admin-detail-muted mb-2">
                {loadErrorMessage ?? 'Could not load this school.'}
              </p>
              <p className="admin-form-hint mb-0">
                On the VPS: <code>pm2 logs sembuzz-api</code>, then <code>npx prisma migrate deploy</code> in{' '}
                <code>backend/</code> and <code>pm2 restart sembuzz-api</code>.
              </p>
            </div>
          ) : (
            <>
              <SectionPageTitle section={activeSection} schoolName={displayOverview.school.name} />
              <MasterAdminSchoolSectionContent
                section={activeSection}
                overview={displayOverview}
                schoolId={schoolId}
              />
            </>
          )}
        </div>
      </div>
    </MasterAdminLayout>
  );
};
