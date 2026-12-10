import { Controller, Get, Post, Param, Query, UseGuards, Request } from '@nestjs/common';
import type { OffsetPaginationQuery } from '../../../common/pagination/pagination.util';
import { SchoolAdminStudentsService } from './students.service';
import { SchoolAdminGuard } from '../guards/school-admin.guard';

@Controller('school-admin/students')
@UseGuards(SchoolAdminGuard)
export class SchoolAdminStudentsController {
  constructor(private readonly studentsService: SchoolAdminStudentsService) {}

  @Get('approved')
  async listApproved(
    @Request() req: { user: { schoolId: string } },   
    @Query() query: OffsetPaginationQuery,
  ) {
    return this.studentsService.findApprovedForSchool(req.user.schoolId, query);
  }

  @Get('automated')
  async listAutomated(
    @Request() req: { user: { schoolId: string } },
    @Query() query: OffsetPaginationQuery,
  ) {
    return this.studentsService.findAutomatedForSchool(req.user.schoolId, query);
  }

  @Post(':id/ban')
  async ban(
    @Param('id') id: string,
    @Request() req: { user: { schoolId: string } },
  ) {
    return this.studentsService.ban(id, req.user.schoolId);
  }

  @Post(':id/unban')
  async unban(
    @Param('id') id: string,
    @Request() req: { user: { schoolId: string } },
  ) {
    return this.studentsService.unban(id, req.user.schoolId);
  }
}
