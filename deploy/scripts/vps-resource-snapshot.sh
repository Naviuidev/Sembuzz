#!/usr/bin/env bash
# Phase 9.3 — quick VPS resource snapshot (run on the server during peak and quiet hours).
set -euo pipefail

echo "=== time ==="
date -uIs

echo "=== load / cpu ==="
uptime
command -v mpstat >/dev/null && mpstat 1 3 || true

echo "=== memory / swap ==="
free -h

echo "=== disk ==="
df -hT / /var/www 2>/dev/null || df -h

echo "=== top processes (rss) ==="
ps aux --sort=-%mem | head -n 12

echo "=== pm2 ==="
command -v pm2 >/dev/null && pm2 jlist 2>/dev/null | head -c 4000 || echo "pm2 not installed"

echo "=== nginx connections ==="
command -v ss >/dev/null && ss -s || true

echo "=== MySQL (local only) ==="
if command -v mysqladmin >/dev/null && mysqladmin ping -h 127.0.0.1 --silent 2>/dev/null; then
  mysqladmin status
else
  echo "MySQL not on this host (likely remote Hostinger DB — use hPanel metrics)."
fi

echo "=== slow query log ==="
echo "Enable on DB host if needed; Hostinger remote: check hPanel → Databases → metrics."