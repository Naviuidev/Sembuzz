import { MASTER_ADMIN_SCHOOL_SECTIONS } from '../constants/masterAdminSchoolSections';
import type { MasterAdminPortalSectionId } from '../constants/masterAdminPortalSections';

/** Master admin sidebar sections that match a school's enabled feature codes. */
export function masterAdminSectionsForSchoolFeatureCodes(featureCodes: string[]): MasterAdminPortalSectionId[] {
  const enabled = new Set(featureCodes.map((c) => c.toUpperCase()));
  const ids = new Set<MasterAdminPortalSectionId>(['dashboard', 'schools']);

  for (const section of MASTER_ADMIN_SCHOOL_SECTIONS) {
    const sectionId = section.id as MasterAdminPortalSectionId;
    if (section.always) {
      ids.add(sectionId);
      continue;
    }
    if (section.featureCodes?.some((code) => enabled.has(code.toUpperCase()))) {
      ids.add(sectionId);
    }
  }

  return Array.from(ids);
}