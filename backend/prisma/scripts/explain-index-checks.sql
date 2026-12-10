-- Run on staging/production clone AFTER `npx prisma migrate deploy`
-- Compare `key` and `Extra` (aim: avoid `Using filesort` on large tables).

SET @sid = (SELECT schoolId FROM events WHERE schoolId IS NOT NULL LIMIT 1);
SET @uid = (SELECT id FROM users LIMIT 1);
SET @cid = (SELECT categoryId FROM events WHERE categoryId IS NOT NULL LIMIT 1);

SELECT 'events school feed' AS label;
EXPLAIN SELECT id FROM events
  WHERE schoolId = @sid AND status IN ('published','scheduled')
  ORDER BY updatedAt DESC, id DESC LIMIT 100;

SELECT 'events platform feed' AS label;
EXPLAIN SELECT id FROM events
  WHERE status IN ('published','scheduled')
  ORDER BY updatedAt DESC, id DESC LIMIT 100;

SELECT 'events scheduled' AS label;
EXPLAIN SELECT id FROM events
  WHERE schoolId = @sid AND status = 'scheduled' AND publishAt IS NOT NULL
  ORDER BY publishAt ASC LIMIT 500;

SELECT 'events category pending' AS label;
EXPLAIN SELECT id FROM events
  WHERE categoryId = @cid AND status = 'pending'
  ORDER BY createdAt DESC LIMIT 50;

SELECT 'users pending approval' AS label;
EXPLAIN SELECT id FROM users
  WHERE schoolId = @sid AND status = 'pending_approval'
  ORDER BY createdAt DESC LIMIT 50;

SELECT 'blog_posts published' AS label;
EXPLAIN SELECT id FROM blog_posts
  WHERE schoolId = @sid AND status = 'approved'
  ORDER BY updatedAt DESC, id DESC LIMIT 100;

SELECT 'notification inbox' AS label;
EXPLAIN SELECT id FROM user_notification_inbox
  WHERE userId = @uid
  ORDER BY deliveredAt DESC, id DESC LIMIT 100;

SELECT 'upcoming by school' AS label;
EXPLAIN SELECT id FROM upcoming_posts
  WHERE schoolId = @sid
  ORDER BY scheduledTo ASC;