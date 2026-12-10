# Performance-aware deployment guide

Consolidates deploy steps with perf validation hooks.  
**Routine deploy:** [`DEPLOY_QUICK.md`](../../DEPLOY_QUICK.md) · **First-time VPS:** [`DEPLOY_HOSTINGER_VPS.md`](../../DEPLOY_HOSTINGER_VPS.md)

## Pre-deploy (laptop)

```bash
git pull && git status
cd web && npm run measure-bundle    # record in PERFORMANCE_BASELINE.md
cd ../backend && npm run build
cd ../mobile && npm run typecheck   # if mobile changed
```

## Deploy (VPS)

```bash
cd /var/www/Sembuzz && git pull origin main

cd backend
npm install
npx prisma generate && npx prisma migrate deploy
NODE_OPTIONS="--max-old-space-size=4096" npm run build
pm2 start /var/www/Sembuzz/deploy/pm2/ecosystem.config.cjs   # first time
# or: pm2 restart sembuzz-api
pm2 save

cd ../web
npm install
NODE_OPTIONS="--max-old-space-size=4096" npm run build

# Optional Phase 9 nginx (after nginx-install.sh once):
sudo nginx -t && sudo systemctl reload nginx
```

### Recommended `.env` additions (backend, optional)

```env
LOG_HTTP_METRICS_SUMMARY=1
REQUEST_METRICS_INTERVAL_MS=120000
SLOW_REQUEST_MS=1000
IMAGE_VARIANT_CONCURRENCY=1
PM2_INSTANCES=1
```

Do not commit `.env`.

## Post-deploy verification

| Step | Command |
|------|---------|
| Health | `curl -s https://api.sembuzz.com/health` (200 after Phase 9 backend) |
| Security smoke | `API_URL=https://api.sembuzz.com ./deploy/scripts/security-smoke.sh` |
| Logs | `pm2 logs sembuzz-api --lines 80` |
| Metrics | Look for `http_metrics_summary` if enabled |
| Web shell | Hard refresh `https://sembuzz.com` — new `index-*.js` hash |

## Phase 8 media

- New uploads get WebP variants asynchronously
- Optional backfill: `cd backend && npm run media:backfill-variants` (dry-run first; off-peak IST)

## Phase 9 nginx one-time

See [`deploy/nginx/README.md`](../../deploy/nginx/README.md).

## Load testing

**Staging only** — [`deploy/load-tests/k6-public-reads.js`](../../deploy/load-tests/k6-public-reads.js)

## Sign-off

Record run in [`PERFORMANCE_TEST_REPORT.md`](PERFORMANCE_TEST_REPORT.md) and [`SECURITY_REGRESSION_VALIDATION.md`](SECURITY_REGRESSION_VALIDATION.md) when perf-related files changed.