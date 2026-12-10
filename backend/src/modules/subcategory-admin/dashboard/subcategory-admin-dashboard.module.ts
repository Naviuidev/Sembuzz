import { Module } from '@nestjs/common';
import { SubCategoryAdminAuthModule } from '../auth/auth.module';
import { EventsModule } from '../events/events.module';
import { SubCategoryAdminGuard } from '../guards/subcategory-admin.guard';
import { SubCategoryAdminDashboardController } from './subcategory-admin-dashboard.controller';

@Module({
  imports: [SubCategoryAdminAuthModule, EventsModule],
  controllers: [SubCategoryAdminDashboardController],
  providers: [SubCategoryAdminGuard],
})
export class SubCategoryAdminDashboardModule {}