import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../../../prisma/prisma.service';
import { EmailService } from '../../super-admin/schools/email.service';
import { ProvisionSchoolMasterAdminDto } from './dto/provision-school-master-admin.dto';
import { UpdateSchoolMasterAdminPortalAccessDto } from './dto/update-school-master-admin-portal-access.dto';
import {
  assertCategoryScopeBelongsToSchool,
  assertValidSchoolMasterAdminPortalAccess,
  parseSchoolMasterAdminPortalAccess,
} from '../school-master-admin-portal-access.util';
import { DeferredWorkService } from '../../../common/deferred-work/deferred-work.service';
import { invalidateSchoolOverviewCache } from '../schools/school-overview-cache.registry';

@Injectable()
export class MasterAdminDeveloperLayerService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
    private deferredWork: DeferredWorkService,
  ) {}

  async listAdmins() {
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
        school: { select: { id: true, name: true, refNum: true, image: true } },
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

  async provisionEmailAccess(dto: ProvisionSchoolMasterAdminDto) {
    if (dto.accessMethod === 'sso') {
      throw new BadRequestException('SSO access provisioning is not available yet. Choose email access.');
    }

    const school = await this.prisma.school.findUnique({
      where: { id: dto.schoolId },
      select: { id: true, name: true, refNum: true, isActive: true },
    });
    if (!school) throw new NotFoundException('School not found');

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.schoolMasterAdmin.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A school master admin already exists for this email.');
    }

    const portalAccess = assertValidSchoolMasterAdminPortalAccess({
      sections: dto.allowedPortalSections,
      categoryIds: dto.allowedCategoryIds,
      subCategoryIds: dto.allowedSubCategoryIds,
    });
    await assertCategoryScopeBelongsToSchool(
      this.prisma,
      school.id,
      portalAccess.categoryIds,
      portalAccess.subCategoryIds,
    );

    const tempPassword = crypto.randomBytes(8).toString('hex');
    const hashed = await bcrypt.hash(tempPassword, 10);
    const name = `${dto.firstName.trim()} ${dto.lastName.trim()}`.trim();

    const admin = await this.prisma.schoolMasterAdmin.create({
      data: {
        schoolId: school.id,
        email,
        password: hashed,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        accessMethod: 'email',
        verificationDocumentUrl: dto.verificationDocumentUrl?.trim() || null,
        allowedPortalSections: portalAccess.stored as object,
        isFirstLogin: true,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        school: { select: { id: true, name: true, refNum: true } },
        allowedPortalSections: true,
        createdAt: true,
      },
    });

    const emailSent = this.deferredWork.enqueue('school_master_admin_onboarding_email', () =>
      this.emailService.sendSchoolMasterAdminOnboardingEmail({
        adminEmail: email,
        adminName: name,
        schoolName: school.name,
        schoolRefNum: school.refNum,
        tempPassword,
      }),
    );
    invalidateSchoolOverviewCache(school.id);

    return {
      ...admin,
      allowedPortalSections: portalAccess.sections,
      allowedCategoryIds: portalAccess.categoryIds,
      allowedSubCategoryIds: portalAccess.subCategoryIds,
      emailSent,
    };
  }

  async updatePortalAccess(adminId: string, dto: UpdateSchoolMasterAdminPortalAccessDto) {
    const existing = await this.prisma.schoolMasterAdmin.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        schoolId: true,
        email: true,
        firstName: true,
        lastName: true,
        accessMethod: true,
        isActive: true,
        isFirstLogin: true,
        createdAt: true,
        school: { select: { id: true, name: true, refNum: true, image: true } },
      },
    });
    if (!existing) throw new NotFoundException('School master admin not found');

    const portalAccess = assertValidSchoolMasterAdminPortalAccess({
      sections: dto.allowedPortalSections,
      categoryIds: dto.allowedCategoryIds,
      subCategoryIds: dto.allowedSubCategoryIds,
    });
    await assertCategoryScopeBelongsToSchool(
      this.prisma,
      existing.schoolId,
      portalAccess.categoryIds,
      portalAccess.subCategoryIds,
    );

    invalidateSchoolOverviewCache(existing.schoolId);

    const updated = await this.prisma.schoolMasterAdmin.update({
      where: { id: adminId },
      data: { allowedPortalSections: portalAccess.stored as object },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        accessMethod: true,
        isActive: true,
        isFirstLogin: true,
        createdAt: true,
        school: { select: { id: true, name: true, refNum: true, image: true } },
      },
    });

    return {
      ...updated,
      allowedPortalSections: portalAccess.sections,
      allowedCategoryIds: portalAccess.categoryIds,
      allowedSubCategoryIds: portalAccess.subCategoryIds,
    };
  }
}
