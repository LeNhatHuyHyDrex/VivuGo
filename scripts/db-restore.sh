#!/usr/bin/env bash
# VivuGo — Database restore script
# Destructive operation: restore a gzip SQL dump into the target database.
# The operator must explicitly confirm by setting CONFIRM_RESTORE=YES.
#
# Usage:
#   CONFIRM_RESTORE=YES DIRECT_URL='postgresql://...' ./scripts/db-restore.sh backups/file.sql.gz

set -euo pipefail
umask 077

DUMP_FILE="${1:-}"
if [[ -z "${DUMP_FILE}" || ! -f "${DUMP_FILE}" ]]; then
  echo "Usage: CONFIRM_RESTORE=YES DIRECT_URL='...' $0 <backup.sql.gz>" >&2
  exit 2
fi

if [[ "${CONFIRM_RESTORE:-}" != "YES" ]]; then
  echo "ERROR: Restore is destructive. Set CONFIRM_RESTORE=YES explicitly." >&2
  exit 3
fi

if [[ -z "${DIRECT_URL:-}" ]]; then
  echo "ERROR: DIRECT_URL is required." >&2
  exit 4
fi

if ! gzip -t "${DUMP_FILE}"; then
  echo "ERROR: Backup file is not a valid gzip archive." >&2
  exit 5
fi

echo "Restoring ${DUMP_FILE} into the configured database..."
gunzip -c "${DUMP_FILE}" | psql "${DIRECT_URL}" --single-transaction --set ON_ERROR_STOP=1

echo "Restore complete. Run Prisma migrations and health checks before serving traffic."
