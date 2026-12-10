import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateSocialAccountDto } from '../../school-admin/social-accounts/dto/create-social-account.dto';
import { CreateMasterAdminSocialAccountDto } from './dto/create-master-admin-social-account.dto';
import { UpdateMasterAdminSocialAccountDto } from './dto/update-master-admin-social-account.dto';
import { invalidateSchoolOverviewCache } from '../schools/school-overview-cache.registry';

@Injectable()
export class MasterAdminSocialAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  list(schoolId: string) {
    return this.prisma.schoolSocialAccount.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
    });
  }

  getOne(id: string, schoolId: string) {
    return this.findOne(id, schoolId);
  }

  async create(dto: CreateMasterAdminSocialAccountDto) {
    const row = await this.prisma.schoolSocialAccount.create({
      data: {
        schoolId: dto.schoolId,
        platformId: dto.platformId,
        platformName: dto.platformName,
        pageName: dto.pageName,
        icon: dto.icon,
        link: dto.link,
      },
    });
    invalidateSchoolOverviewCache(dto.schoolId);
    return row;
  }

  async createMany(schoolId: string, dtos: CreateSocialAccountDto[]) {
    const rows = await this.prisma.$transaction(
      dtos.map((dto) =>
        this.prisma.schoolSocialAccount.create({
          data: {
            schoolId,
            platformId: dto.platformId,
            platformName: dto.platformName,
            pageName: dto.pageName,
            icon: dto.icon,
            link: dto.link,
          },
        }),
      ),
    );
    invalidateSchoolOverviewCache(schoolId);
    return rows;
  }

  async update(id: string, dto: UpdateMasterAdminSocialAccountDto) {
    const row = await this.prisma.schoolSocialAccount.update({
      where: { id, schoolId: dto.schoolId },
      data: {
        ...(dto.pageName !== undefined && { pageName: dto.pageName }),
        ...(dto.icon !== undefined && { icon: dto.icon }),
        ...(dto.link !== undefined && { link: dto.link }),
      },
    });
    invalidateSchoolOverviewCache(dto.schoolId);
    return row;
  }

  async remove(id: string, schoolId: string) {
    await this.findOne(id, schoolId);
    await this.prisma.schoolSocialAccount.delete({ where: { id, schoolId } });
    invalidateSchoolOverviewCache(schoolId);
    return { success: true };
  }

  private async findOne(id: string, schoolId: string) {
    const account = await this.prisma.schoolSocialAccount.findFirst({
      where: { id, schoolId },
    });
    if (!account) throw new NotFoundException('Social account not found');
    return account;
  }
}
