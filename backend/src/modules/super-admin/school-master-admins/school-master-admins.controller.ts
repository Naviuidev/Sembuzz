import { Body, Controller, Delete, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { SuperAdminGuard } from '../guards/super-admin.guard';
import { SuperAdminSchoolMasterAdminsService } from './school-master-admins.service';

@Controller('super-admin/school-master-admins')
@UseGuards(SuperAdminGuard)
export class SuperAdminSchoolMasterAdminsController {
  constructor(private readonly service: SuperAdminSchoolMasterAdminsService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Patch(':id/ban')
  ban(@Param('id') id: string, @Body() body: { banned?: boolean }) {
    const banned = body.banned !== false;
    return this.service.setBanned(id, banned);
  }

  @Patch(':id/restore')
  restore(@Param('id') id: string) {
    return this.service.setBanned(id, false);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}