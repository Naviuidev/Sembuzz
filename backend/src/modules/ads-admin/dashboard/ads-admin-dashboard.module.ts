import { Module } from '@nestjs/common';
import { PrismaModule } from '../../../prisma/prisma.module';
import { AdsAdminAuthModule } from '../auth/auth.module';
import { AdsAdminGuard } from '../guards/ads-admin.guard';
import { AdsAdminDashboardController } from './ads-admin-dashboard.controller';
import { AdsAdminDashboardService } from './ads-admin-dashboard.service';

@Module({
  imports: [PrismaModule, AdsAdminAuthModule],
  controllers: [AdsAdminDashboardController],
  providers: [AdsAdminDashboardService, AdsAdminGuard],
})
export class AdsAdminDashboardModule {}