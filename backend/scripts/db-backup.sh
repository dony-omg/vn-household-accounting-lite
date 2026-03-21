#!/usr/bin/env bash
# =============================================================================
# db-backup.sh — Production PostgreSQL daily backup
#
# Usage:
#   ./scripts/db-backup.sh
#
# Required environment variables (set in /etc/vn-accounting/.env.production or
# export them before running):
#   DATABASE_URL     — postgresql://user:pass@host:5432/dbname
#   BACKUP_S3_BUCKET — e.g. s3://my-company-db-backups/vn-accounting
#                      (leave blank to keep backups locally only)
#
# Optional:
#   BACKUP_RETAIN_DAYS — how many days of backups to keep locally (default: 14)
#   BACKUP_DIR         — local directory to store dumps (default: /var/backups/vn-accounting)
#
# Scheduling (add to crontab -e on the production server):
#   0 2 * * * /opt/vn-accounting/scripts/db-backup.sh >> /var/log/vn-accounting-backup.log 2>&1
# =============================================================================

set -euo pipefail

# ── Config ────────────────────────────────────────────────────────────────────
BACKUP_DIR="${BACKUP_DIR:-/var/backups/vn-accounting}"
RETAIN_DAYS="${BACKUP_RETAIN_DAYS:-14}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DUMP_FILE="${BACKUP_DIR}/backup_${TIMESTAMP}.sql.gz"

# ── Validate DATABASE_URL ─────────────────────────────────────────────────────
if [[ -z "${DATABASE_URL:-}" ]]; then
  # Attempt to load from production env file
  ENV_FILE="/etc/vn-accounting/.env.production"
  if [[ -f "$ENV_FILE" ]]; then
    # shellcheck disable=SC1090
    set -a; source "$ENV_FILE"; set +a
  fi
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "[ERROR] DATABASE_URL is not set. Aborting." >&2
  exit 1
fi

# Parse DATABASE_URL: postgresql://user:pass@host:port/dbname[?params]
# Strip query string first
DB_URL_NO_PARAMS="${DATABASE_URL%%\?*}"
DB_USER=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_PASS=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_HOST=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*:\([0-9]*\)/.*|\1|p')
DB_NAME=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*/\([^/?]*\)$|\1|p')

if [[ -z "$DB_HOST" || -z "$DB_NAME" ]]; then
  echo "[ERROR] Could not parse DATABASE_URL. Ensure it follows postgresql://user:pass@host:port/dbname" >&2
  exit 1
fi

# ── Create backup directory ───────────────────────────────────────────────────
mkdir -p "$BACKUP_DIR"

echo "[$(date -Iseconds)] Starting backup of ${DB_NAME}@${DB_HOST}:${DB_PORT} → ${DUMP_FILE}"

# ── Run pg_dump ───────────────────────────────────────────────────────────────
PGPASSWORD="$DB_PASS" pg_dump \
  --host="$DB_HOST" \
  --port="${DB_PORT:-5432}" \
  --username="$DB_USER" \
  --format=plain \
  --no-owner \
  --no-acl \
  --verbose \
  "$DB_NAME" \
  | gzip -9 > "$DUMP_FILE"

DUMP_SIZE=$(du -sh "$DUMP_FILE" | cut -f1)
echo "[$(date -Iseconds)] Dump complete — size: ${DUMP_SIZE}"

# ── Upload to S3/GCS (optional) ───────────────────────────────────────────────
if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
  echo "[$(date -Iseconds)] Uploading to ${BACKUP_S3_BUCKET}..."
  # Works with AWS CLI (s3://) and gsutil (gs://)
  if [[ "$BACKUP_S3_BUCKET" == s3://* ]]; then
    aws s3 cp "$DUMP_FILE" "${BACKUP_S3_BUCKET}/$(basename "$DUMP_FILE")" \
      --storage-class STANDARD_IA \
      --sse AES256
  elif [[ "$BACKUP_S3_BUCKET" == gs://* ]]; then
    gsutil cp "$DUMP_FILE" "${BACKUP_S3_BUCKET}/$(basename "$DUMP_FILE")"
  else
    echo "[WARN] BACKUP_S3_BUCKET prefix not recognised (expected s3:// or gs://). Skipping upload."
  fi
  echo "[$(date -Iseconds)] Upload complete."
fi

# ── Rotate old local backups ──────────────────────────────────────────────────
echo "[$(date -Iseconds)] Removing local backups older than ${RETAIN_DAYS} days..."
find "$BACKUP_DIR" -name "backup_*.sql.gz" -mtime "+${RETAIN_DAYS}" -delete

echo "[$(date -Iseconds)] Backup finished successfully: ${DUMP_FILE}"
