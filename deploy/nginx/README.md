# Nginx configs (Phase 9)

Production templates for **Hostinger KVM 1** (`/var/www/Sembuzz`).

## One-time install (VPS)

1. Add rate-limit zones inside `http { }` in `/etc/nginx/nginx.conf`:

   ```nginx
   include /etc/nginx/snippets/sembuzz-rate-limit.conf;
   ```

2. Run:

   ```bash
   sudo bash /var/www/Sembuzz/deploy/scripts/nginx-install.sh
   sudo systemctl reload nginx
   ```

3. **Always validate:** `sudo nginx -t` before every reload.

4. TLS: `certbot --nginx -d sembuzz.com -d www.sembuzz.com -d api.sembuzz.com`

## Files

| File | Role |
|------|------|
| `sembuzz.com.conf` | SPA `web/dist`, hashed `/assets/` cache, `index.html` no-cache |
| `api.sembuzz.com.conf` | API proxy, public `/uploads` alias, rate limits |
| `snippets/sembuzz-*` | gzip, security headers, proxy, uploads |

Full checklist: [`docs/performance/VPS_NGINX_PM2_OPTIMIZATION.md`](../../docs/performance/VPS_NGINX_PM2_OPTIMIZATION.md).