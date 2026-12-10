import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { parseSchoolMasterAdminPortalAccess } from '../../modules/master-admin/school-master-admin-portal-access.util';
import type { MasterAdminJwtPayload } from '../../modules/master-admin/types/master-admin-jwt.types';

/**
 * Re-validate JWT principals against the database on each guarded request (Phase 4.3).
 * Prevents banned users and deactivated admins from using stale tokens; refreshes SMA scope.
 */
@Injectable()
export class JwtPrincipalEnrichmentService {
  constructor(private readonly prisma: PrismaService) {}

  async assertActiveAppUser(payload: { sub: string; role?: string }): Promise<void> {
    if (payload.role !== 'user') return;
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { status: true },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (user.status === 'banned') {
      throw new UnauthorizedException(
        'Your account has been suspended. Please contact your school admin to restore access.',
      );
    }
    if (user.status === 'pending_approval') {
      throw new UnauthorizedException('Your account is pending school approval.');
    }
  }

  async assertActiveSchoolAdmin(payload: { sub: string; role?: string; schoolId?: string }): Promise<void> {
    if (payload.role !== 'school_admin') return;
    const admin = await this.prisma.schoolAdmin.findUnique({
      where: { id: payload.sub },
      select: {
        isActive: true,
        schoolId: true,
        school: { select: { isActive: true } },
      },
    });
    if (!admin?.isActive) {
      throw new UnauthorizedException('School admin account is inactive');
    }
    if (!admin.school.isActive) {
      throw new UnauthorizedException('School is inactive');
    }
    if (payload.schoolId && payload.schoolId !== admin.schoolId) {
      throw new UnauthorizedException('School context mismatch');
    }
  }

  async hydrateMasterAdminPayload(payload: MasterAdminJwtPayload): Promise<MasterAdminJwtPayload> {
    if (payload.role !== 'school_master_admin') {
      return payload;
    }
    const admin = await this.prisma.schoolMasterAdmin.findFirst({
      where: { id: payload.sub, isActive: true },
      include: { school: { select: { id: true, name: true, isActive: true } } },
    });
    if (!admin) {
      throw new UnauthorizedException('School master admin account is inactive or not found');
    }
    if (!admin.school.isActive) {
      throw new UnauthorizedException('School is inactive');
    }
    const parsed = parseSchoolMasterAdminPortalAccess(admin.allowedPortalSections);
    return {
      ...payload,
      schoolId: admin.schoolId,
      schoolName: admin.school.name,
      allowedPortalSections: parsed.sections,
      allowedCategoryIds: parsed.categoryIds,
      allowedSubCategoryIds: parsed.subCategoryIds,
      isFirstLogin: admin.isFirstLogin,
    };
  }
}