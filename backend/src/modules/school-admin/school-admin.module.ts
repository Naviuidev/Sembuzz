import { Module } from '@nestjs/common';
import { SchoolAdminAuthModule } from './auth/auth.module';
import { QueriesModule } from './queries/queries.module';
import { CategoriesModule } from './categories/categories.module';
import { CategoryAdminsModule } from './category-admins/category-admins.module';
import { PendingUsersModule } from './pending-users/pending-users.module';
import { SchoolAdminStudentsModule } from './students/students.module';
import { SchoolAdminPostsModule } from './posts/posts.module';
import { SchoolAdminSubcategoryAdminsModule } from './subcategory-admins/subcategory-admins.module';
import { SchoolAdminUserHelpModule } from './user-help/school-admin-user-help.module';
import { SchoolAdminSocialAccountsModule } from './social-accounts/school-admin-social-accounts.module';
import { SchoolAdminClubGroupChatsModule } from './club-group-chats/school-admin-club-group-chats.module';
import { SchoolAdminClubGroupChatRequestsModule } from './club-group-chat-requests/school-admin-club-group-chat-requests.module';
import { UpcomingPostsModule } from './upcoming-posts/upcoming-posts.module';
import { SchoolAdminAdsAdminsModule } from './ads-admins/ads-admins.module';
import { AdminEmailChangeRequestsModule } from '../admin-email-change-requests/admin-email-change-requests.module';
import { SchoolAdminDirectChatsModule } from './direct-chats/school-admin-direct-chats.module';
import { SchoolAdminStudentChatGroupRequestsModule } from './student-chat-group-requests/school-admin-student-chat-group-requests.module';
import { SchoolAdminClubGroupChatDeleteRequestsModule } from './club-group-chat-delete-requests/school-admin-club-group-chat-delete-requests.module';
import { SchoolAdminStudentChatGroupDeleteRequestsModule } from './student-chat-group-delete-requests/school-admin-student-chat-group-delete-requests.module';
import { SchoolAdminExternalPipelineModule } from './external-pipeline/external-pipeline.module';
import { SchoolAdminExternalPostRequestsModule } from './external-post-requests/external-post-requests.module';
import { SchoolAdminDashboardModule } from './dashboard/school-admin-dashboard.module';

@Module({
  imports: [
    SchoolAdminAuthModule,
    QueriesModule,
    CategoriesModule,
    CategoryAdminsModule,
    SchoolAdminSubcategoryAdminsModule,
    PendingUsersModule,
    SchoolAdminStudentsModule,
    SchoolAdminPostsModule,
    SchoolAdminUserHelpModule,
    SchoolAdminSocialAccountsModule,
    SchoolAdminClubGroupChatsModule,
    SchoolAdminClubGroupChatRequestsModule,
    UpcomingPostsModule,
    SchoolAdminAdsAdminsModule,
    AdminEmailChangeRequestsModule,
    SchoolAdminDirectChatsModule,
    SchoolAdminStudentChatGroupRequestsModule,
    SchoolAdminClubGroupChatDeleteRequestsModule,
    SchoolAdminStudentChatGroupDeleteRequestsModule,
    SchoolAdminExternalPipelineModule,
    SchoolAdminExternalPostRequestsModule,
    SchoolAdminDashboardModule,
  ],
  exports: [
    SchoolAdminAuthModule,
    QueriesModule,
    CategoriesModule,
    CategoryAdminsModule,
    SchoolAdminSubcategoryAdminsModule,
    PendingUsersModule,
    SchoolAdminStudentsModule,
    SchoolAdminPostsModule,
    SchoolAdminUserHelpModule,
    SchoolAdminSocialAccountsModule,
    SchoolAdminClubGroupChatsModule,
    UpcomingPostsModule,
    SchoolAdminAdsAdminsModule,
  ],
})
export class SchoolAdminModule {}
