import { ArrayNotEmpty, IsArray, IsIn, IsOptional, IsUUID } from 'class-validator';
import { MASTER_ADMIN_PORTAL_SECTIONS } from '../../portal-sections.constants';

export class UpdateSchoolMasterAdminPortalAccessDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsIn([...MASTER_ADMIN_PORTAL_SECTIONS], { each: true })
  allowedPortalSections!: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowedCategoryIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowedSubCategoryIds?: string[];
}