#!/usr/bin/env bash
# =============================================================================
# db-restore.sh — Restore a PostgreSQL backup produced by db-backup.sh
#
# Usage:
#   ./scripts/db-restore.sh <backup_file.sql.gz>
#
# ⚠️  WARNING: This script DROPS and RECREATES the target database.
#      Only run this if you are certain the target database can be wiped.
#
# Required environment variables:
#   DATABASE_URL — postgresql://user:pass@host:5432/dbname
#
# Optional:
#   RESTORE_DB_NAME — override the database name from DATABASE_URL
# =============================================================================

set -euo pipefail

DUMP_FILE="${1:-}"
if [[ -z "$DUMP_FILE" ]]; then
  echo "Usage: $0 <backup_file.sql.gz>" >&2
  exit 1
fi

if [[ ! -f "$DUMP_FILE" ]]; then
  echo "[ERROR] File not found: ${DUMP_FILE}" >&2
  exit 1
fi

# ── Load env ──────────────────────────────────────────────────────────────────
if [[ -z "${DATABASE_URL:-}" ]]; then
  ENV_FILE="/etc/vn-accounting/.env.production"
  if [[ -f "$ENV_FILE" ]]; then
    # shellcheck disable=SC1090
    set -a; source "$ENV_FILE"; set +a
  fi
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "[ERROR] DATABASE_URL is not set." >&2
  exit 1
fi

# ── Parse DATABASE_URL ────────────────────────────────────────────────────────
DB_URL_NO_PARAMS="${DATABASE_URL%%\?*}"
DB_USER=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_PASS=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_HOST=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*:\([0-9]*\)/.*|\1|p')
DB_NAME="${RESTORE_DB_NAME:-$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*/\([^/?]*\)$|\1|p')}"

echo "========================================================"
echo " RESTORE WARNING"
echo "========================================================"
echo " Target:   ${DB_NAME}@${DB_HOST}:${DB_PORT:-5432}"
echo " Dump:     ${DUMP_FILE}"
echo ""
echo " This will DROP and RECREATE the target database."
echo " All existing data will be PERMANENTLY LOST."
echo "========================================================"
read -r -p "Type 'yes-restore' to confirm: " CONFIRM

if [[ "$CONFIRM" != "yes-restore" ]]; then
  echo "Aborted." >&2
  exit 1
fi

export PGPASSWORD="$DB_PASS"

# ── Drop and recreate database ────────────────────────────────────────────────
echo "[$(date -Iseconds)] Dropping ${DB_NAME}..."
psql \
  --host="$DB_HOST" \
  --port="${DB_PORT:-5432}" \
  --username="$DB_USER" \
  --dbname=postgres \
  --command="DROP DATABASE IF EXISTS \"${DB_NAME}\";"

echo "[$(date -Iseconds)] Creating ${DB_NAME}..."
psql \
  --host="$DB_HOST" \
  --port="${DB_PORT:-5432}" \
  --username="$DB_USER" \
  --dbname=postgres \
  --command="CREATE DATABASE \"${DB_NAME}\";"

# ── Restore dump ──────────────────────────────────────────────────────────────
echo "[$(date -Iseconds)] Restoring from ${DUMP_FILE}..."
gunzip -c "$DUMP_FILE" | psql \
  --host="$DB_HOST" \
  --port="${DB_PORT:-5432}" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --quiet

echo "[$(date -Iseconds)] Restore complete. Verifying row counts..."
psql \
  --host="$DB_HOST" \
  --port="${DB_PORT:-5432}" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --command="SELECT tablename, n_live_tup AS rows FROM pg_stat_user_tables ORDER BY n_live_tup DESC LIMIT 20;"

echo "[$(date -Iseconds)] Done."
