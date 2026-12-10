import type { PrismaService } from '../../prisma/prisma.service';

export type SubCategoryAssignment = {
  id: string;
  name: string;
  categoryId: string;
  category: { id: string; name: string };
};

/** Load subcategories for an admin without joining orphaned FK rows (Prisma would throw). */
export async function findSubCategoryAssignments(
  prisma: PrismaService,
  adminId: string,
  primarySubCategoryId: string,
): Promise<SubCategoryAssignment[]> {
  const linkRows = await prisma.subCategoryAdminSubCategory.findMany({
    where: { subCategoryAdminId: adminId },
    select: { subCategoryId: true },
  });
  const ids = [...new Set([primarySubCategoryId, ...linkRows.map((r) => r.subCategoryId)])].filter(Boolean);
  if (ids.length === 0) return [];

  return prisma.subCategory.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      name: true,
      categoryId: true,
      category: { select: { id: true, name: true } },
    },
  });
}

export function pickPrimarySubCategory(
  subs: SubCategoryAssignment[],
  primarySubCategoryId: string,
): SubCategoryAssignment | null {
  return subs.find((s) => s.id === primarySubCategoryId) ?? subs[0] ?? null;
}

/** One round-trip for junction rows + subcategories (avoids N+1 in category-admin admin lists). */
export async function findSubCategoryAssignmentsBatch(
  prisma: PrismaService,
  admins: Array<{ id: string; subCategoryId: string }>,
): Promise<Map<string, SubCategoryAssignment[]>> {
  const result = new Map<string, SubCategoryAssignment[]>();
  if (admins.length === 0) return result;

  const adminIds = admins.map((a) => a.id);
  const linkRows = await prisma.subCategoryAdminSubCategory.findMany({
    where: { subCategoryAdminId: { in: adminIds } },
    select: { subCategoryAdminId: true, subCategoryId: true },
  });

  const subIdsByAdmin = new Map<string, Set<string>>();
  for (const admin of admins) {
    subIdsByAdmin.set(admin.id, new Set([admin.subCategoryId].filter(Boolean)));
  }
  for (const link of linkRows) {
    const set = subIdsByAdmin.get(link.subCategoryAdminId) ?? new Set<string>();
    set.add(link.subCategoryId);
    subIdsByAdmin.set(link.subCategoryAdminId, set);
  }

  const allSubIds = [...new Set([...subIdsByAdmin.values()].flatMap((s) => [...s]))];
  if (allSubIds.length === 0) {
    for (const admin of admins) result.set(admin.id, []);
    return result;
  }

  const subs = await prisma.subCategory.findMany({
    where: { id: { in: allSubIds } },
    select: {
      id: true,
      name: true,
      categoryId: true,
      category: { select: { id: true, name: true } },
    },
  });
  const subById = new Map(subs.map((s) => [s.id, s]));

  for (const admin of admins) {
    const ids = subIdsByAdmin.get(admin.id) ?? new Set<string>();
    result.set(
      admin.id,
      [...ids].map((id) => subById.get(id)).filter((s): s is SubCategoryAssignment => s != null),
    );
  }
  return result;
}
