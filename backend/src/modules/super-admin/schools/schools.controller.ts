import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { SchoolsService } from './schools.service';
import { CreateSchoolDto } from '../dto/create-school.dto';
import { UpdateSchoolDto } from '../dto/update-school.dto';
import { SuperAdminProvisionSchoolMasterAdminDto } from '../dto/provision-school-master-admin.dto';
import { SuperAdminGuard } from '../guards/super-admin.guard';
import { MasterAdminDeveloperLayerService } from '../../master-admin/developer-layer/master-admin-developer-layer.service';

@Controller('super-admin/schools')
@UseGuards(SuperAdminGuard)
export class SchoolsController {
  constructor(
    private readonly schoolsService: SchoolsService,
    private readonly schoolMasterAdminService: MasterAdminDeveloperLayerService,
  ) {}

  @Post()
  async create(@Body() createSchoolDto: CreateSchoolDto) {
    return this.schoolsService.create(createSchoolDto);
  }

  @Get()
  async findAll() {
    return this.schoolsService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.schoolsService.findOne(id);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateSchoolDto: UpdateSchoolDto) {
    return this.schoolsService.update(id, updateSchoolDto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.schoolsService.remove(id);
  }

  @Post(':id/send-email')
  async sendEmail(
    @Param('id') id: string,
    @Body() body: { emailType: string },
  ) {
    return this.schoolsService.sendEmailToSchool(id, body.emailType);
  }

  @Post(':id/school-master-admin')
  provisionSchoolMasterAdmin(
    @Param('id') schoolId: string,
    @Body() body: SuperAdminProvisionSchoolMasterAdminDto,
  ) {
    return this.schoolMasterAdminService.provisionEmailAccess({
      schoolId,
      accessMethod: body.accessMethod,
      email: body.email,
      firstName: body.firstName,
      lastName: body.lastName,
      allowedPortalSections: body.allowedPortalSections,
      allowedCategoryIds: body.allowedCategoryIds,
      allowedSubCategoryIds: body.allowedSubCategoryIds,
    });
  }
}
