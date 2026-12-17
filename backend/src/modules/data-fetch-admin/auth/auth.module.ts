import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { DataFetchAdminAuthController } from './auth.controller';
import { DataFetchAdminAuthService } from './auth.service';
import { DataFetchAdminGuard } from '../guards/data-fetch-admin.guard';

@Module({
  imports: [
    ConfigModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'your-secret-key-change-in-production',
      signOptions: { expiresIn: '24h' },
    }),
  ],
  controllers: [DataFetchAdminAuthController],
  providers: [DataFetchAdminAuthService, DataFetchAdminGuard],
  exports: [DataFetchAdminAuthService, DataFetchAdminGuard, JwtModule],
})
export class DataFetchAdminAuthModule {}
