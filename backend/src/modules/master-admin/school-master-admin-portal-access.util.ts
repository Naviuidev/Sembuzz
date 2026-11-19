import { BadRequestException } from '@nestjs/common';
import { MASTER_ADMIN_PORTAL_SECTIONS } from './portal-sections.constants';

export type SchoolMasterAdminPortalAccessStored =
  | string[]
  | {
      sections: string[];
      categoryIds?: string[];
      subCategoryIds?: string[];
    };

export type ParsedSchoolMasterAdminPortalAccess = {
  sections: string[];
  categoryIds: string[];
  subCategoryIds: string[];
  /** JSON value to persist on SchoolMasterAdmin */
  stored: SchoolMasterAdminPortalAccessStored;
};

export const CONTENT_LINKED_SECTIONS = ['posts', 'categories', 'subcategories'] as const;

export function parseSchoolMasterAdminPortalAccess(
  raw: unknown,
): ParsedSchoolMasterAdminPortalAccess {
  if (Array.isArray(raw)) {
    const sections = raw.filter((s) => typeof s === 'string') as string[];
    return {
      sections,
      categoryIds: [],
      subCategoryIds: [],
      stored: sections,
    };
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    const sections = Array.isArray(o.sections)
      ? (o.sections.filter((s) => typeof s === 'string') as string[])
      : [];
    const categoryIds = Array.isArray(o.categoryIds)
      ? (o.categoryIds.filter((s) => typeof s === 'string') as string[])
      : [];
    const subCategoryIds = Array.isArray(o.subCategoryIds)
      ? (o.subCategoryIds.filter((s) => typeof s === 'string') as string[])
      : [];
    return {
      sections,
      categoryIds,
      subCategoryIds,
      stored: { sections, categoryIds, subCategoryIds },
    };
  }
  return { sections: [], categoryIds: [], subCategoryIds: [], stored: [] };
}

export function contentBundleIsActive(
  sections: string[],
  categoryIds: string[],
  subCategoryIds: string[],
): boolean {
  if (categoryIds.length > 0 || subCategoryIds.length > 0) return true;
  return CONTENT_LINKED_SECTIONS.some((s) => sections.includes(s));
}

export function assertValidSchoolMasterAdminPortalAccess(input: {
  sections: string[];
  categoryIds?: string[];
  subCategoryIds?: string[];
}): ParsedSchoolMasterAdminPortalAccess {
  const sections = [...new Set(input.sections)];
  const categoryIds = [...new Set(input.categoryIds ?? [])];
  const subCategoryIds = [...new Set(input.subCategoryIds ?? [])];

  for (const s of sections) {
    if (!(MASTER_ADMIN_PORTAL_SECTIONS as readonly string[]).includes(s)) {
      throw new BadRequestException(`Invalid portal section: ${s}`);
    }
  }

  if (sections.length === 0) {
    throw new BadRequestException('Select at least one sidebar area.');
  }

  const bundleActive = contentBundleIsActive(sections, categoryIds, subCategoryIds);
  if (bundleActive) {
    const missingBundle = CONTENT_LINKED_SECTIONS.filter((s) => !sections.includes(s));
    if (missingBundle.length > 0) {
      throw new BadRequestException(
        'Posts, Categories, and Subcategories must all be enabled when granting category, subcategory, or post access.',
      );
    }
    if (categoryIds.length === 0) {
      throw new BadRequestException('Select at least one category for post and category access.');
    }
    if (subCategoryIds.length === 0) {
      throw new BadRequestException('Select at least one subcategory for post and category access.');
    }
  }

  const stored: SchoolMasterAdminPortalAccessStored =
    bundleActive && (categoryIds.length > 0 || subCategoryIds.length > 0)
      ? { sections, categoryIds, subCategoryIds }
      : sections;

  return { sections, categoryIds, subCategoryIds, stored };
}

export async function assertCategoryScopeBelongsToSchool(
  prisma: { category: { findMany: Function }; subCategory: { findMany: Function } },
  schoolId: string,
  categoryIds: string[],
  subCategoryIds: string[],
): Promise<void> {
  if (categoryIds.length === 0 && subCategoryIds.length === 0) return;

  if (categoryIds.length > 0) {
    const cats = await prisma.category.findMany({
      where: { id: { in: categoryIds }, schoolId },
      select: { id: true },
    });
    if (cats.length !== categoryIds.length) {
      throw new BadRequestException('One or more categories are invalid for this school.');
    }
  }

  if (subCategoryIds.length > 0) {
    const subs = await prisma.subCategory.findMany({
      where: { id: { in: subCategoryIds }, category: { schoolId } },
      select: { id: true, categoryId: true },
    });
    if (subs.length !== subCategoryIds.length) {
      throw new BadRequestException('One or more subcategories are invalid for this school.');
    }
    if (categoryIds.length > 0) {
      const allowed = new Set(categoryIds);
      const orphan = subs.find((s: { categoryId: string }) => !allowed.has(s.categoryId));
      if (orphan) {
        throw new BadRequestException(
          'Each selected subcategory must belong to a selected category.',
        );
      }
    }
  }
}