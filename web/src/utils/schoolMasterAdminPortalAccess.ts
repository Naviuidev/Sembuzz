import type { MasterAdminPortalSectionId } from '../constants/masterAdminPortalSections';

export const CONTENT_LINKED_SECTIONS = ['posts', 'categories', 'subcategories'] as const;

export type SchoolMasterAdminPortalAccessValue = {
  sections: MasterAdminPortalSectionId[];
  categoryIds: string[];
  subCategoryIds: string[];
};

export function contentBundleIsActive(value: SchoolMasterAdminPortalAccessValue): boolean {
  if (value.categoryIds.length > 0 || value.subCategoryIds.length > 0) return true;
  return CONTENT_LINKED_SECTIONS.some((s) => value.sections.includes(s));
}

export function ensureContentBundleSections(
  sections: MasterAdminPortalSectionId[],
): MasterAdminPortalSectionId[] {
  const set = new Set(sections);
  set.add('posts');
  set.add('categories');
  set.add('subcategories');
  return [...set];
}

export function clearContentBundle(value: SchoolMasterAdminPortalAccessValue): SchoolMasterAdminPortalAccessValue {
  return {
    sections: value.sections.filter(
      (s) => s !== 'posts' && s !== 'categories' && s !== 'subcategories',
    ) as MasterAdminPortalSectionId[],
    categoryIds: [],
    subCategoryIds: [],
  };
}

export function validateSchoolMasterAdminPortalAccess(
  value: SchoolMasterAdminPortalAccessValue,
): string | null {
  if (value.sections.length === 0) {
    return 'Select at least one sidebar area.';
  }
  if (!contentBundleIsActive(value)) {
    return null;
  }
  const missing = CONTENT_LINKED_SECTIONS.filter((s) => !value.sections.includes(s));
  if (missing.length > 0) {
    return 'Posts, Categories, and Subcategories must all be enabled — they are required for category, subcategory, and post access.';
  }
  if (value.categoryIds.length === 0) {
    return 'Select at least one category.';
  }
  if (value.subCategoryIds.length === 0) {
    return 'Select at least one subcategory.';
  }
  return null;
}

export function parseAllowedPortalSectionsFromApi(
  raw: unknown,
): Pick<SchoolMasterAdminPortalAccessValue, 'sections'> & {
  categoryIds: string[];
  subCategoryIds: string[];
} {
  if (Array.isArray(raw)) {
    return {
      sections: raw as MasterAdminPortalSectionId[],
      categoryIds: [],
      subCategoryIds: [],
    };
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    return {
      sections: Array.isArray(o.sections) ? (o.sections as MasterAdminPortalSectionId[]) : [],
      categoryIds: Array.isArray(o.categoryIds) ? (o.categoryIds as string[]) : [],
      subCategoryIds: Array.isArray(o.subCategoryIds) ? (o.subCategoryIds as string[]) : [],
    };
  }
  return { sections: [], categoryIds: [], subCategoryIds: [] };
}

export function buildProvisionPortalAccessPayload(value: SchoolMasterAdminPortalAccessValue): {
  allowedPortalSections: MasterAdminPortalSectionId[];
  allowedCategoryIds?: string[];
  allowedSubCategoryIds?: string[];
} {
  const err = validateSchoolMasterAdminPortalAccess(value);
  if (err) {
    throw new Error(err);
  }
  const base = {
    allowedPortalSections: value.sections,
  };
  if (!contentBundleIsActive(value)) {
    return base;
  }
  return {
    ...base,
    allowedCategoryIds: value.categoryIds,
    allowedSubCategoryIds: value.subCategoryIds,
  };
}