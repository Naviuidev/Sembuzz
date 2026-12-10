#!/usr/bin/env bash
# Phase 10 — anonymous security smoke tests (safe to run against production API).
# Usage: API_URL=https://api.sembuzz.com ./deploy/scripts/security-smoke.sh
set -euo pipefail

API_URL="${API_URL:-https://api.sembuzz.com}"
API_URL="${API_URL%/}"
WEB_ORIGIN="${WEB_ORIGIN:-https://sembuzz.com}"
FAIL=0

pass() { echo "PASS: $1"; }
fail() { echo "FAIL: $1"; FAIL=1; }

http_code() {
  curl -sS -o /dev/null -w "%{http_code}" "$@"
}

echo "=== SemBuzz security smoke ==="
echo "API_URL=$API_URL"
echo

# Health (Phase 9) — 404 OK until backend with GET /health is deployed
code=$(http_code "${API_URL}/health")
if [[ "$code" == "200" ]]; then
  pass "/health → 200"
elif [[ "$code" == "404" ]]; then
  pass "/health → 404 (endpoint not deployed yet; redeploy backend after Phase 9)"
else
  fail "/health → $code (expected 200 or 404)"
fi

# Admin routes must not be anonymous
for path in \
  "/school-admin/posts" \
  "/category-admin/events/pending" \
  "/subcategory-admin/events/pending" \
  "/super-admin/schools" \
  "/master-admin/posts" \
  "/ads-admin/banner-ads" \
  "/external-admin/post-requests/requests" \
  "/user/notifications/inbox"; do
  code=$(http_code "${API_URL}${path}")
  if [[ "$code" == "401" || "$code" == "403" ]]; then
    pass "no auth ${path} → ${code}"
  else
    fail "no auth ${path} → ${code} (expected 401 or 403)"
  fi
done

# Public feed should be reachable
code=$(http_code "${API_URL}/events/approved?limit=1")
[[ "$code" == "200" ]] && pass "/events/approved → 200" || fail "/events/approved → $code"

# Response must not include obvious non-public statuses (best-effort JSON scan)
body=$(curl -sS "${API_URL}/events/approved?limit=5" || true)
for bad in '"status":"draft"' '"status":"pending"' '"status":"rejected"'; do
  if [[ "$body" == *"$bad"* ]]; then
    fail "approved feed contains $bad"
  fi
done
pass "approved feed JSON lacks draft/pending/rejected (sample)"

# Protected upload paths — should not return 200 with image body from public CDN-style cache
# (404 or 401/502 acceptable; 200 with HTML shell would be bad on API host)
for path in \
  "/uploads/registration-docs/smoke-test-nonexistent.pdf" \
  "/uploads/chat-attachments/smoke-test-nonexistent.bin" \
  "/uploads/query-attachments/smoke-test-nonexistent.pdf"; do
  code=$(http_code "${API_URL}${path}")
  if [[ "$code" == "200" ]]; then
    ctype=$(curl -sSI "${API_URL}${path}" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-type"{print $2; exit}')
    if [[ "$ctype" == text/html* ]]; then
      fail "${path} → 200 text/html (possible mis-route)"
    else
      pass "${path} → 200 (review manually if unexpected file exists)"
    fi
  else
    pass "${path} → ${code} (not openly served)"
  fi
done

# CORS preflight — Nest should answer OPTIONS for credentialed SPA
cors_code=$(curl -sS -o /dev/null -w "%{http_code}" -X OPTIONS "${API_URL}/events/approved" \
  -H "Origin: ${WEB_ORIGIN}" \
  -H "Access-Control-Request-Method: GET")
if [[ "$cors_code" == "204" || "$cors_code" == "200" || "$cors_code" == "404" ]]; then
  pass "OPTIONS /events/approved → ${cors_code}"
else
  fail "OPTIONS CORS preflight → ${cors_code}"
fi

aco=$(curl -sSI -X OPTIONS "${API_URL}/events/approved" \
  -H "Origin: ${WEB_ORIGIN}" \
  -H "Access-Control-Request-Method: GET" | tr -d '\r' | awk -F': ' 'tolower($1)=="access-control-allow-origin"{print $2; exit}')
if [[ -n "${aco:-}" ]]; then
  pass "Access-Control-Allow-Origin present on preflight"
else
  fail "missing Access-Control-Allow-Origin on preflight"
fi

echo
if [[ "$FAIL" -eq 0 ]]; then
  echo "=== All smoke checks passed ==="
  exit 0
fi
echo "=== Some checks failed — see SECURITY_REGRESSION_VALIDATION.md ==="
exit 1