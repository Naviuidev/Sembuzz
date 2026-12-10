import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { SubCategoryAdminGuard } from '../guards/subcategory-admin.guard';
import { EventsService } from '../events/events.service';

@Controller('subcategory-admin/dashboard')
@UseGuards(SubCategoryAdminGuard)
export class SubCategoryAdminDashboardController {
  constructor(private readonly events: EventsService) {}

  @Get('stats')
  getStats(@Request() req: { user: { sub: string } }) {
    return this.events.countDashboardPosts(req.user.sub);
  }
}