#!/usr/bin/env bash
# VivuGo — Database backup script
# Dumps the Supabase Postgres database using pg_dump via the session pooler.
#
# Required environment variables (read from backend/.env.local or export manually):
#   DIRECT_URL — session-mode pooler connection string (port 5432)
#
# Usage:
#   ./scripts/db-backup.sh [output-dir]
#
# Output: gzip-compressed SQL dump with timestamp, e.g. backups/vivugo-2026-09-19T160000.sql.gz

set -euo pipefail
umask 077

if [[ -z "${DIRECT_URL:-}" ]]; then
  if [[ -f "backend/.env.local" ]]; then
    # shellcheck disable=SC1091
    DIRECT_URL="$(grep -E '^DIRECT_URL=' backend/.env.local | head -1 | cut -d'=' -f2- | tr -d '"' | tr -d "'")"
  fi
fi

if [[ -z "${DIRECT_URL:-}" ]]; then
  echo "ERROR: DIRECT_URL is not set and backend/.env.local does not provide it." >&2
  exit 1
fi

OUTPUT_DIR="${1:-backups}"
TIMESTAMP="$(date +%Y-%m-%dT%H%M%S)"
OUTPUT_FILE="${OUTPUT_DIR}/vivugo-${TIMESTAMP}.sql.gz"

mkdir -p "${OUTPUT_DIR}"

echo "Dumping database to ${OUTPUT_FILE}..."
pg_dump "${DIRECT_URL}" --no-owner --no-privileges | gzip > "${OUTPUT_FILE}"

SIZE=$(du -h "${OUTPUT_FILE}" | cut -f1)
echo "Backup complete: ${OUTPUT_FILE} (${SIZE})"

# Retention: keep the 14 most recent backups
cd "${OUTPUT_DIR}"
ls -1t vivugo-*.sql.gz 2>/dev/null | tail -n +15 | while read -r old; do
  echo "Removing old backup: ${old}"
  rm -- "${old}"
done
