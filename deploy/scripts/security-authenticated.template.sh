#!/usr/bin/env bash
# Optional cross-tenant checks — copy to security-authenticated.local.sh and fill tokens.
# Never commit tokens. Run only on staging.
#
# Usage:
#   cp deploy/scripts/security-authenticated.template.sh /tmp/security-auth.sh
#   # edit tokens
#   bash /tmp/security-auth.sh
set -euo pipefail

API_URL="${API_URL:-https://api.staging.example}"
SCHOOL_A_ADMIN_TOKEN="${SCHOOL_A_ADMIN_TOKEN:-}"
SCHOOL_B_POST_ID="${SCHOOL_B_POST_ID:-}"

if [[ -z "$SCHOOL_A_ADMIN_TOKEN" || -z "$SCHOOL_B_POST_ID" ]]; then
  echo "Set SCHOOL_A_ADMIN_TOKEN and SCHOOL_B_POST_ID"
  exit 1
fi

code=$(curl -sS -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer ${SCHOOL_A_ADMIN_TOKEN}" \
  "${API_URL}/school-admin/posts/${SCHOOL_B_POST_ID}")

if [[ "$code" == "403" || "$code" == "404" ]]; then
  echo "PASS: cross-school post access blocked ($code)"
else
  echo "FAIL: expected 403/404, got $code"
  exit 1
fi