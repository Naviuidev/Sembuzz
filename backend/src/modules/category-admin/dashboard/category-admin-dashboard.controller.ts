import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { CategoryAdminGuard } from '../guards/category-admin.guard';
import { CategoryAdminEventsService } from '../events/events.service';

@Controller('category-admin/dashboard')
@UseGuards(CategoryAdminGuard)
export class CategoryAdminDashboardController {
  constructor(private readonly events: CategoryAdminEventsService) {}

  @Get('stats')
  async getStats(@Request() req: { user: { sub: string } }) {
    const pendingEvents = await this.events.countPendingForCategoryAdmin(req.user.sub);
    return { pendingEvents };
  }
}