import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { SchoolAdminGuard } from '../guards/school-admin.guard';
import { SchoolAdminDashboardService } from './school-admin-dashboard.service';

@Controller('school-admin/dashboard')
@UseGuards(SchoolAdminGuard)
export class SchoolAdminDashboardController {
  constructor(private readonly dashboard: SchoolAdminDashboardService) {}

  @Get('summary')
  getSummary(@Request() req: { user: { schoolId: string } }) {
    return this.dashboard.getSummary(req.user.schoolId);
  }
}