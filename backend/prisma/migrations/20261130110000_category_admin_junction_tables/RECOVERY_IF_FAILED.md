If `prisma migrate deploy` fails on the **INSERT** steps (e.g. unknown column `categoryId` on `category_admins`):

1. Mark the migration applied only if tables were created:
   ```bash
   npx prisma migrate resolve --applied 20261130110000_category_admin_junction_tables
   ```
2. Or run the standalone script from the repo root:
   ```bash
   mysql -u USER -p DATABASE < backend/prisma/migrations/add_category_admin_categories_junction.sql
   ```

After any fix: `npm run build` in `backend/` and `pm2 restart sembuzz-api`.