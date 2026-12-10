# VPS, nginx, and PM2 optimization

**Full write-up:** [`VPS_NGINX_PM2_OPTIMIZATION.md`](VPS_NGINX_PM2_OPTIMIZATION.md)

Phase 9 templates: `deploy/nginx/`, `deploy/pm2/ecosystem.config.cjs`

## Acceptance (Phase 11)

- `sudo nginx -t` before every reload
- Single PM2 worker; measure RSS before any `max_memory_restart`
- k6 only on staging; watch CPU/swap during runs ([`PERFORMANCE_BASELINE.md`](PERFORMANCE_BASELINE.md))
- Latency: `deploy/scripts/measure-latency.sh` from India + localhost health on VPS