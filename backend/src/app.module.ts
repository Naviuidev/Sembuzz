import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { CommonAuthModule } from './common/auth/common-auth.module';
import { BootstrapModule } from './common/bootstrap/bootstrap.module';
import { MediaModule } from './common/media/media.module';
import { DeferredWorkModule } from './common/deferred-work/deferred-work.module';
import { HttpExceptionLoggingFilter } from './common/filters/http-exception-logging.filter';
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { RequestPerformanceMiddleware } from './common/middleware/request-performance.middleware';
import { HttpPerformanceInterceptor } from './common/interceptors/http-performance.interceptor';
import { HttpPerformanceMetricsService } from './common/performance/http-performance-metrics';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PublishedBlogsService } from './published-blogs.service';
import { EventsPublicController } from './events-public.controller';
import { GoogleAuthController } from './google-auth.controller';
import { PrismaModule } from './prisma/prisma.module';
import { MeetingsModule } from './modules/meetings/meetings.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { SchoolAdminModule } from './modules/school-admin/school-admin.module';
import { CategoryAdminModule } from './modules/category-admin/category-admin.module';
import { SubCategoryAdminModule } from './modules/subcategory-admin/subcategory-admin.module';
import { AdsAdminModule } from './modules/ads-admin/ads-admin.module';
import { ExternalAdminModule } from './modules/external-admin/external-admin.module';
import { UserModule } from './modules/user/user.module';
import { ContactModule } from './modules/contact/contact.module';
import { AdminActionItemsModule } from './modules/admin-action-items/admin-action-items.module';
import { PlatformUserModule } from './modules/platform-user/platform-user.module';
import { AdminEmailChangeRequestsModule } from './modules/admin-email-change-requests/admin-email-change-requests.module';
import { EventsPublishingModule } from './modules/events/events-publishing.module';
import { MasterAdminModule } from './modules/master-admin/master-admin.module';
import { DataFetchAdminModule } from './modules/data-fetch-admin/data-fetch-admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    CommonAuthModule,
    BootstrapModule,
    MediaModule,
    DeferredWorkModule,
    PrismaModule,
    PlatformUserModule,
    MeetingsModule,
    SuperAdminModule,
    SchoolAdminModule,
    CategoryAdminModule,
    SubCategoryAdminModule,
    AdsAdminModule,
    ExternalAdminModule,
    UserModule,
    ContactModule,
    AdminActionItemsModule,
    AdminEmailChangeRequestsModule,
    EventsPublishingModule,
    MasterAdminModule,
    DataFetchAdminModule,
  ],
  controllers: [AppController, GoogleAuthController, EventsPublicController],
  providers: [
    AppService,
    PublishedBlogsService,
    HttpPerformanceMetricsService,
    { provide: APP_INTERCEPTOR, useClass: HttpPerformanceInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionLoggingFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware, RequestPerformanceMiddleware).forRoutes('*');
  }
}
