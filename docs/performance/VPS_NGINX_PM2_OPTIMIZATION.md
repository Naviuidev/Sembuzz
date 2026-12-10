# Phase 9 — Nginx, PM2, and VPS optimization

Spec index: [`VPS_OPTIMIZATION.md`](VPS_OPTIMIZATION.md)

**Target:** Hostinger **KVM 1** — 1 vCPU, 4 GB RAM, Boston; audience primarily **India** ([NET-001](PERFORMANCE_AUDIT.md)).

Configs live in [`deploy/nginx/`](../../deploy/nginx/) and [`deploy/pm2/ecosystem.config.cjs`](../../deploy/pm2/ecosystem.config.cjs). **Do not apply on production without `nginx -t`.**

---

## 9.1 Nginx

### Topology

| Host | Serves |
|------|--------|
| `sembuzz.com` | `root /var/www/Sembuzz/web/dist`; SPA `try_files` → `index.html` |
| `www.sembuzz.com` | 301 → `https://sembuzz.com` |
| `api.sembuzz.com` | Reverse proxy → `127.0.0.1:3000`; public `/uploads/*` from disk |

### Implemented in repo templates

| Requirement | How |
|-------------|-----|
| HTTPS + HTTP/2 | TLS server blocks (certbot paths) + `:443 ssl http2` |
| SPA fallback | `try_files $uri $uri/ /index.html` |
| Vite hashed assets | `location /assets/` → `Cache-Control: immutable`, 1y |
| `index.html` | `no-cache, must-revalidate` (not immutable) |
| Public media | Allowlisted `alias` under `api.sembuzz.com` (see Phase 8) |
| Protected uploads | Remaining `/uploads/` → proxy to Nest (`no-store` on API) |
| Gzip | Text/JSON/JS/SVG only — **not** JPEG/PNG/WebP/video |
| Keep-alive | `upstream` + `keepalive 16`; `proxy_http_version 1.1` |
| Proxy timeouts | `15s` connect, `120s` read/send (uploads + slow scrapes) |
| Upload size | `client_max_body_size 12m` on API (10 MB post images + overhead) |
| Security headers | `snippets/sembuzz-security-headers.conf` |
| Rate limit | `20r/s` general API, `30r/m` on `*/auth/` paths |
| API caching | `Cache-Control: no-store`, `proxy_no_cache` — **no CDN cache for API** |
| CORS | Unchanged — Nest `CORS_ORIGIN` + credentials; nginx forwards `Origin` |

### Install (VPS)

```bash
# 1) Rate limit zones — once in /etc/nginx/nginx.conf inside http { }:
include /etc/nginx/snippets/sembuzz-rate-limit.conf;

# 2) Copy configs
cd /var/www/Sembuzz && sudo bash deploy/scripts/nginx-install.sh
sudo nginx -t && sudo systemctl reload nginx
```

### Cloudflare (optional)

- **Cache:** only `sembuzz.com` static assets (`/assets/*`) and public `api.sembuzz.com/uploads/…` allowlist.
- **Bypass cache:** all `api.sembuzz.com` JSON except explicit upload GET rules.
- **Polish / Mirage:** OK for images; do not cache authenticated responses.

---

## 9.2 PM2

### Current vs recommended

| Topic | Today (`DEPLOY_QUICK.md`) | Phase 9 |
|-------|---------------------------|---------|
| Start | `pm2 start dist/main.js --name sembuzz-api` | Use [`ecosystem.config.cjs`](../../deploy/pm2/ecosystem.config.cjs) |
| Workers | **1** (implicit) | **`instances: 1`, `fork`** — do not cluster on 1 vCPU |
| Graceful shutdown | Nest `enableShutdownHooks()` | `kill_timeout: 15000` ms |
| Logs | Default | `/var/log/pm2/sembuzz-api-*.log`, `pm2-logrotate` |
| Memory cap | — | **None** until you measure steady-state RSS |
| Health | `curl /` | `GET /health` (no DB) |

### Migrate PM2 on VPS

```bash
mkdir -p /var/log/pm2
cd /var/www/Sembuzz/backend && npm run build
pm2 delete sembuzz-api 2>/dev/null || true
pm2 start /var/www/Sembuzz/deploy/pm2/ecosystem.config.cjs
pm2 save
```

### Log rotation

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 20M
pm2 set pm2-logrotate:retain 14
pm2 set pm2-logrotate:compress true
```

### Monitoring (no arbitrary restart thresholds)

```bash
pm2 monit                    # live CPU/RAM
pm2 show sembuzz-api         # restarts, uptime, script path
LOG_HTTP_METRICS_SUMMARY=1   # in backend .env — tail slow routes
```

Record **baseline RSS** after 24h (`pm2 show` → memory) before setting any `max_memory_restart`.

---

## 9.3 MySQL and VPS resources

### Architecture note

Production `.env` typically uses **remote Hostinger MySQL**, not MariaDB on the VPS. The 4 GB RAM budget is mainly **Node + nginx + OS**, not `innodb_buffer_pool`.

| Resource | On VPS | Remote DB |
|----------|--------|-----------|
| Connection pool | `connection_limit=3` in `DATABASE_URL` | `max_connections` / hourly caps in hPanel |
| Slow queries | — | Enable slow log in hPanel if available |
| Indexes | — | `npx prisma migrate deploy` (Phase 3) |

### VPS snapshot script

```bash
bash /var/www/Sembuzz/deploy/scripts/vps-resource-snapshot.sh
```

Run during **IST peak** (evening) and **IST night** (low traffic). Watch **swap** — sustained swap on 4 GB means reduce concurrency or move heavy jobs.

### Background work (1 vCPU)

| Job | Default cadence | Tuning |
|-----|-----------------|--------|
| Scheduled publish | Every 1 min (`ScheduledPublishService`) | Light; keep |
| Deferred email/push | Queue concurrency 2 (`DEFERRED_WORK_CONCURRENCY`) | Set to **1** if CPU pegged |
| Image variants | Post-upload queue | `IMAGE_VARIANT_CONCURRENCY=1` |
| University sync | Every 6h + job tick | `UNIVERSITY_JOB_SOURCE_PARALLEL=1`, avoid sync + backfill same hour |
| Image backfill | Manual | Run in **IST 02:00–05:00** only |
| Playwright scrape | On demand | Avoid overlapping with sync |

**Rule:** do not run `media:backfill-variants --execute`, bulk university sync, and `npm run build` simultaneously on the VPS.

### MySQL (if ever co-located on VPS)

Not recommended on KVM 1. If local MySQL exists, start with `innodb_buffer_pool_size=512M` and monitor; prefer remote managed DB.

---

## 9.4 Network latency (Boston VPS ↔ India)

Network dominates perceived speed for Indian users ([NET-001](PERFORMANCE_AUDIT.md)). Measure components separately:

| Segment | Tool |
|---------|------|
| DNS | `measure-latency.sh` → `time_namelookup` |
| TCP + TLS | `time_connect`, `time_appconnect` |
| TTFB | `time_starttransfer` |
| API app only | On VPS: `curl -w '%{time_starttransfer}\n' -o /dev/null -s http://127.0.0.1:3000/health` |
| DB time | `LOG_HTTP_METRICS_SUMMARY=1` + Prisma query duration logs |
| Download | `time_total` − TTFB; CDN on `/assets/` and public WebP |

```bash
chmod +x deploy/scripts/measure-latency.sh
# From India (laptop / mobile network):
API_URL=https://api.sembuzz.com WEB_URL=https://sembuzz.com ./deploy/scripts/measure-latency.sh
```

**Mitigations (product / infra backlog):** Cloudflare CDN on static + public media, edge caching for **public** GETs only, consider closer region or Anycast later — not required to apply in this phase.

---

## Validation checklist

- [ ] `sudo nginx -t` passes after any nginx edit
- [ ] `https://sembuzz.com` loads; hard refresh picks up new `index.html`
- [ ] `https://api.sembuzz.com/health` → `{"ok":true,...}`
- [ ] Public image URL under allowlist serves from nginx (check `Server` / response time)
- [ ] Protected upload path still works via API proxy
- [ ] `pm2 show sembuzz-api` → 1 instance, stable restarts
- [ ] Latency script run from India + localhost health curl compared

---

## Related

- [`DEPLOY_QUICK.md`](../../DEPLOY_QUICK.md) · [`DEPLOY_HOSTINGER_VPS.md`](../../DEPLOY_HOSTINGER_VPS.md)
- [`MEDIA_OPTIMIZATION.md`](MEDIA_OPTIMIZATION.md) · [`DATABASE_OPTIMIZATION.md`](DATABASE_OPTIMIZATION.md) §3.3
- [`CACHING_ARCHITECTURE.md`](CACHING_ARCHITECTURE.md)