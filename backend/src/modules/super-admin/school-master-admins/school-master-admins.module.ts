import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../../prisma/prisma.module';
import { SuperAdminSchoolMasterAdminsController } from './school-master-admins.controller';
import { SuperAdminSchoolMasterAdminsService } from './school-master-admins.service';

@Module({
  imports: [
    PrismaModule,
    ConfigModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'your-secret-key-change-in-production',
      signOptions: { expiresIn: '24h' },
    }),
  ],
  controllers: [SuperAdminSchoolMasterAdminsController],
  providers: [SuperAdminSchoolMasterAdminsService],
})
export class SuperAdminSchoolMasterAdminsModule {}