import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { parseSchoolMasterAdminPortalAccess } from '../../master-admin/school-master-admin-portal-access.util';

@Injectable()
export class SuperAdminSchoolMasterAdminsService {
  constructor(private prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.schoolMasterAdmin.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        accessMethod: true,
        isActive: true,
        isFirstLogin: true,
        allowedPortalSections: true,
        createdAt: true,
        updatedAt: true,
        school: {
          select: { id: true, name: true, refNum: true, isActive: true },
        },
      },
    });
    return rows.map((row) => {
      const parsed = parseSchoolMasterAdminPortalAccess(row.allowedPortalSections);
      return {
        ...row,
        allowedPortalSections: parsed.sections,
        allowedCategoryIds: parsed.categoryIds,
        allowedSubCategoryIds: parsed.subCategoryIds,
      };
    });
  }

  async setBanned(id: string, banned: boolean) {
    const existing = await this.prisma.schoolMasterAdmin.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('School master admin not found');
    return this.prisma.schoolMasterAdmin.update({
      where: { id },
      data: { isActive: !banned },
      select: { id: true, email: true, isActive: true },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.schoolMasterAdmin.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('School master admin not found');
    await this.prisma.schoolMasterAdmin.delete({ where: { id } });
    return { message: 'School master admin access removed.' };
  }
}