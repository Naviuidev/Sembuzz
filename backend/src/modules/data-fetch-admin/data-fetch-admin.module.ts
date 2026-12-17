import { Module } from '@nestjs/common';
import { FetchEventsModule } from '../super-admin/fetch-events/fetch-events.module';
import { DataFetchAdminAuthModule } from './auth/auth.module';
import { DataFetchAdminSourcesController } from './sources/sources.controller';

@Module({
  imports: [DataFetchAdminAuthModule, FetchEventsModule],
  controllers: [DataFetchAdminSourcesController],
})
export class DataFetchAdminModule {}
