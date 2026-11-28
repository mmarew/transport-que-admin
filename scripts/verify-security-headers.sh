#!/usr/bin/env bash
# Verify the deployed Queue Admin hardening: every add_header in deploy/nginx.conf
# plus the paths that config deliberately blocks.
# Usage: bash scripts/verify-security-headers.sh [base-url]
set -uo pipefail

BASE_URL="${1:-https://queue.dynamicsroute.tech}"
BASE_URL="${BASE_URL%/}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NGINX_CONF="${SCRIPT_DIR}/../deploy/nginx.conf"

PATHS=("/" "/dashboard" "/favicon.svg")
BLOCKED_PATHS=("/.env" "/.git/config" "/server-status" "/assets/index.map" "/package.json")

failed=0

declare -a header_names=()
declare -a header_values=()
while IFS= read -r line; do
  if [[ "$line" =~ ^[[:space:]]*add_header[[:space:]]+([A-Za-z0-9-]+)[[:space:]]+\"([^\"]+)\"[[:space:]]+always ]]; then
    header_names+=("${BASH_REMATCH[1]}")
    header_values+=("${BASH_REMATCH[2]}")
  fi
done < "$NGINX_CONF"

if (( ${#header_names[@]} == 0 )); then
  echo "FAIL: no add_header lines found in ${NGINX_CONF}"
  exit 1
fi

normalize() {
  tr -d '\r' | tr '[:upper:]' '[:lower:]' | sed -E 's/[[:space:]]+/ /g'
}

echo "Expected headers (from deploy/nginx.conf): ${header_names[*]}"
echo

for path in "${PATHS[@]}"; do
  headers="$(curl -sSIL --max-time 20 "${BASE_URL}${path}" || true)"
  normalized_headers="$(normalize <<<"$headers")"
  missing=()
  ok=0

  for i in "${!header_names[@]}"; do
    expected="$(normalize <<<"${header_names[i]}: ${header_values[i]}")"
    if grep -Fq -- "$expected" <<<"$normalized_headers"; then
      ok=$((ok + 1))
    else
      missing+=("${header_names[i]}")
    fi
  done

  printf '%-20s headers: %d/%d' "$path" "$ok" "${#header_names[@]}"
  if (( ${#missing[@]} > 0 )); then
    printf '  MISSING: %s\n' "${missing[*]}"
    failed=1
  else
    printf '  OK\n'
  fi
done

echo
echo "Blocked paths (expected HTTP 403/404):"
for path in "${BLOCKED_PATHS[@]}"; do
  code="$(curl -sSL --max-time 20 -o /dev/null -w '%{http_code}' "${BASE_URL}${path}" || true)"
  if [[ "$code" == "403" || "$code" == "404" ]]; then
    printf '%-20s %s  OK\n' "$path" "$code"
  else
    printf '%-20s %s  EXPOSED\n' "$path" "$code"
    failed=1
  fi
done

echo
if [[ "$failed" -ne 0 ]]; then
  echo "FAIL: security headers or blocked paths do not match deploy/nginx.conf."
  echo "Install deploy/nginx.conf on the host and reload nginx before re-running."
  exit 1
fi

echo "OK: all expected headers present and all sensitive paths blocked."
