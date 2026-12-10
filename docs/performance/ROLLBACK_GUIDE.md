# Rollback guide (performance changes)

Goal: restore service quickly without breaking multi-tenant data.

## 1. Application code (git)

```bash
cd /var/www/Sembuzz
git log -5 --oneline
git checkout <known-good-sha>   # or git revert <bad-commit>
cd backend && npm install && npm run build && pm2 restart sembuzz-api
cd ../web && npm install && npm run build
```

Verify: `curl -s http://127.0.0.1:3000/health` · smoke script · critical portal login.

## 2. PM2

```bash
pm2 restart sembuzz-api
# If ecosystem broken:
cd /var/www/Sembuzz/backend
pm2 delete sembuzz-api
pm2 start dist/main.js --name sembuzz-api
pm2 save
```

## 3. Database migrations

Prisma migrations are **append-only**. Roll back **application code** to match schema; do not `migrate reset` on production.

If a migration must be reverted, ship a **new** forward migration that undoes the change — never delete applied migration files.

## 4. Nginx (Phase 9)

```bash
sudo cp /etc/nginx/sites-available/sembuzz.com.conf.bak /etc/nginx/sites-available/sembuzz.com.conf  # if you backed up
sudo nginx -t && sudo systemctl reload nginx
```

Fallback minimal config is documented in [`DEPLOY_HOSTINGER_VPS.md`](../../DEPLOY_HOSTINGER_VPS.md) history.

**Risk:** public upload `alias` — if broken, protected paths still proxy to Nest; revert to all `/uploads/` → `proxy_pass` temporarily.

## 5. Feature flags / env toggles (fast)

| Flag | Disable behavior |
|------|------------------|
| `IMAGE_VARIANTS_ENABLED=false` | Stop Sharp queue |
| `LOG_HTTP_METRICS_SUMMARY=0` | Less logging overhead |
| `MASTER_ADMIN_OVERVIEW_CACHE_MS=0` | Disable overview TTL (higher DB load) |
| `UNIVERSITY_SYNC_DISABLED=1` | Stop background crawl CPU |

Restart API after `.env` change.

## 6. CDN / Cloudflare

Purge cache for `index.html` and `/assets/*` if users see stale SPA after rollback.

## 7. Validation after rollback

- [`security-smoke.sh`](../../deploy/scripts/security-smoke.sh)
- Phase 10 manual smoke (one school admin + public feed)
- `pm2 show sembuzz-api` — single instance, stable restarts

Document incident in [`PERFORMANCE_TEST_REPORT.md`](PERFORMANCE_TEST_REPORT.md) run log.