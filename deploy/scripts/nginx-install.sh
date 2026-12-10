#!/usr/bin/env bash
# Copy SemBuzz nginx configs to /etc/nginx on the VPS, then validate.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SNIPPETS_SRC="${REPO_ROOT}/deploy/nginx/snippets"
SITES_SRC="${REPO_ROOT}/deploy/nginx"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run as root on the VPS: sudo bash deploy/scripts/nginx-install.sh"
  exit 1
fi

mkdir -p /etc/nginx/snippets
cp -f "${SNIPPETS_SRC}/"*.conf /etc/nginx/snippets/

RATE_LIMIT_BLOCK='include /etc/nginx/snippets/sembuzz-rate-limit.conf;'
if ! grep -q 'sembuzz-rate-limit' /etc/nginx/nginx.conf 2>/dev/null; then
  echo "Add this line inside http { } in /etc/nginx/nginx.conf, then re-run:"
  echo "  ${RATE_LIMIT_BLOCK}"
  exit 1
fi

cp -f "${SITES_SRC}/sembuzz.com.conf" /etc/nginx/sites-available/sembuzz.com.conf
cp -f "${SITES_SRC}/api.sembuzz.com.conf" /etc/nginx/sites-available/api.sembuzz.com.conf
ln -sf /etc/nginx/sites-available/sembuzz.com.conf /etc/nginx/sites-enabled/sembuzz.com.conf
ln -sf /etc/nginx/sites-available/api.sembuzz.com.conf /etc/nginx/sites-enabled/api.sembuzz.com.conf

nginx -t
echo "OK: nginx -t passed. Run: systemctl reload nginx"