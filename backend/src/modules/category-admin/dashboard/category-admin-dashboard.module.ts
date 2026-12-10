import { Module } from '@nestjs/common';
import { CategoryAdminAuthModule } from '../auth/auth.module';
import { CategoryAdminEventsModule } from '../events/events.module';
import { CategoryAdminGuard } from '../guards/category-admin.guard';
import { CategoryAdminDashboardController } from './category-admin-dashboard.controller';

@Module({
  imports: [CategoryAdminAuthModule, CategoryAdminEventsModule],
  controllers: [CategoryAdminDashboardController],
  providers: [CategoryAdminGuard],
})
export class CategoryAdminDashboardModule {}