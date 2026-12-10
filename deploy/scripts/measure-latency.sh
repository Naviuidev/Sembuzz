#!/usr/bin/env bash
# Phase 9.4 — latency breakdown (run from India and from the VPS for comparison).
# Usage:
#   ./deploy/scripts/measure-latency.sh
#   API_URL=https://api.sembuzz.com WEB_URL=https://sembuzz.com ./deploy/scripts/measure-latency.sh

set -euo pipefail

API_URL="${API_URL:-https://api.sembuzz.com}"
WEB_URL="${WEB_URL:-https://sembuzz.com}"
PUBLIC_PATH="${PUBLIC_PATH:-/events/approved?limit=1}"

FMT=$(mktemp)
cat >"$FMT" <<'EOF'
    time_namelookup:  %{time_namelookup}s  (DNS)
       time_connect:  %{time_connect}s  (TCP)
    time_appconnect:  %{time_appconnect}s  (TLS)
      time_starttransfer:  %{time_starttransfer}s  (TTFB)
          time_total:  %{time_total}s  (download end)
       size_download:  %{size_download} bytes
            http_code:  %{http_code}
EOF

run_one() {
  local label="$1"
  local url="$2"
  echo "=== $label ==="
  echo "$url"
  curl -sS -o /dev/null -w "@$FMT" "$url" || true
  echo
  echo
}

run_one "API (public JSON)" "${API_URL}${PUBLIC_PATH}"
run_one "API health" "${API_URL}/health"
run_one "Web index.html (no-cache shell)" "${WEB_URL}/index.html"
run_one "Web hashed asset sample" "${WEB_URL}/assets/"

rm -f "$FMT"

echo "Interpretation:"
echo "  TTFB ≈ network + TLS + queue + Nest + DB — compare India vs Boston VPS curl to API localhost to split network vs app."
echo "  On VPS: curl -w '%{time_starttransfer}\n' -o /dev/null -s http://127.0.0.1:3000/health"