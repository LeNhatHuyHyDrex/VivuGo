#!/usr/bin/env bash
# VivuGo — Health check script for post-deploy verification and cron monitoring.
# Checks backend liveness/readiness and web app availability.
#
# Usage:
#   ./scripts/health-check.sh [backend-url] [web-url]
#
# Exit codes: 0 = all healthy, 1 = one or more services unhealthy.

set -euo pipefail

BACKEND_URL="${1:-http://localhost:3000}"
WEB_URL="${2:-http://localhost:3001}"
TIMEOUT=5
FAILURES=0

check_endpoint() {
  local label="$1" url="$2" expected_code="${3:-200}"
  local code
  code="$(curl -L -s -o /dev/null -w '%{http_code}' --max-time "${TIMEOUT}" "${url}" 2>/dev/null || echo "000")"
  if [[ "${code}" == "${expected_code}" ]]; then
    echo "OK   ${label} (${url}) -> ${code}"
  else
    echo "FAIL ${label} (${url}) -> ${code} (expected ${expected_code})"
    FAILURES=$((FAILURES + 1))
  fi
}

echo "=== VivuGo Health Check $(date -Iseconds) ==="

check_endpoint "Backend liveness" "${BACKEND_URL%/}/health/live"
check_endpoint "Backend readiness" "${BACKEND_URL%/}/health/ready"
check_endpoint "Web app" "${WEB_URL%/}/"
check_endpoint "API docs" "${BACKEND_URL%/}/docs" 200

if [[ ${FAILURES} -gt 0 ]]; then
  echo "RESULT: ${FAILURES} service(s) unhealthy."
  exit 1
fi

echo "RESULT: All services healthy."
exit 0
