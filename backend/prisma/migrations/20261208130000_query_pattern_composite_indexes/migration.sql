-- Phase 3.2: composite indexes aligned to WHERE + ORDER BY patterns (additive only).

-- events — public/admin feeds, scheduled publishing, category & subcategory admin queues
CREATE INDEX `events_status_updatedAt_idx` ON `events`(`status`, `updatedAt`);
CREATE INDEX `events_schoolId_status_publishAt_idx` ON `events`(`schoolId`, `status`, `publishAt`);
CREATE INDEX `events_categoryId_status_createdAt_idx` ON `events`(`categoryId`, `status`, `createdAt`);
CREATE INDEX `events_subCategoryAdminId_status_idx` ON `events`(`subCategoryAdminId`, `status`);

-- users — school pending approvals (schoolId + status + ORDER BY createdAt)
CREATE INDEX `users_schoolId_status_createdAt_idx` ON `users`(`schoolId`, `status`, `createdAt`);

-- blog_posts — published blog feeds (cursor on updatedAt)
CREATE INDEX `blog_posts_schoolId_status_updatedAt_idx` ON `blog_posts`(`schoolId`, `status`, `updatedAt`);
CREATE INDEX `blog_posts_status_updatedAt_idx` ON `blog_posts`(`status`, `updatedAt`);

-- upcoming_posts — school calendar lists
CREATE INDEX `upcoming_posts_schoolId_scheduledTo_idx` ON `upcoming_posts`(`schoolId`, `scheduledTo`);

-- admin action-item counters
CREATE INDEX `user_help_queries_schoolId_status_idx` ON `user_help_queries`(`schoolId`, `status`);
CREATE INDEX `category_admin_queries_schoolId_status_idx` ON `category_admin_queries`(`schoolId`, `status`);