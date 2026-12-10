import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { AdsAdminGuard } from '../guards/ads-admin.guard';
import { AdsAdminDashboardService } from './ads-admin-dashboard.service';

@Controller('ads-admin/dashboard')
@UseGuards(AdsAdminGuard)
export class AdsAdminDashboardController {
  constructor(private readonly dashboard: AdsAdminDashboardService) {}

  @Get('summary')
  getSummary(@Request() req: { user: { sub: string } }) {
    return this.dashboard.getSummary(req.user.sub);
  }
}