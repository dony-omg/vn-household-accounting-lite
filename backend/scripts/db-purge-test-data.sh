#!/usr/bin/env bash
# =============================================================================
# db-purge-test-data.sh — Pre-production go-live cleanup
#
# Removes ALL application data (business profiles, transactions, users, etc.)
# while preserving the database schema and Prisma migration history.
#
# Run this ONCE on a fresh production database that was accidentally seeded
# with development/test data before the real go-live.
#
# Usage:
#   ./scripts/db-purge-test-data.sh
#
# Required environment variables:
#   DATABASE_URL — postgresql://user:pass@host:5432/dbname
#
# ⚠️  WARNING: This is irreversible. Take a backup first with db-backup.sh.
# =============================================================================

set -euo pipefail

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
DB_NAME=$(echo "$DB_URL_NO_PARAMS" | sed -n 's|.*/\([^/?]*\)$|\1|p')

echo "========================================================"
echo " PRE-PRODUCTION DATA PURGE"
echo "========================================================"
echo " Target:   ${DB_NAME}@${DB_HOST}:${DB_PORT:-5432}"
echo ""
echo " This will DELETE all business data from every table."
echo " The schema and Prisma migration history are preserved."
echo " THIS ACTION IS IRREVERSIBLE — ensure you have a backup."
echo "========================================================"

# ── Require explicit confirmation ─────────────────────────────────────────────
read -r -p "Type 'purge-all-test-data' to confirm: " CONFIRM
if [[ "$CONFIRM" != "purge-all-test-data" ]]; then
  echo "Aborted." >&2
  exit 1
fi

export PGPASSWORD="$DB_PASS"

PSQL_CMD="psql --host=${DB_HOST} --port=${DB_PORT:-5432} --username=${DB_USER} --dbname=${DB_NAME}"

# ── Show row counts before purge ──────────────────────────────────────────────
echo ""
echo "[$(date -Iseconds)] Row counts BEFORE purge:"
$PSQL_CMD --command="
SELECT tablename, n_live_tup AS rows
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY n_live_tup DESC;"

# ── Perform purge (order respects FK constraints via CASCADE) ─────────────────
echo ""
echo "[$(date -Iseconds)] Purging all application data..."

$PSQL_CMD --command="
-- Disable triggers temporarily to avoid FK constraint ordering issues
SET session_replication_role = replica;

-- Leaf tables first (no FK children)
TRUNCATE TABLE
  e_invoice_audit_logs,
  activity_logs,
  notification_preferences,
  push_subscriptions,
  notifications,
  payroll_entries,
  inventory_movements,
  stock_transfers,
  raw_bank_transactions,
  bank_imports,
  vat_records,
  pit_records,
  vat_invoices,
  e_invoices,
  documents,
  payroll_runs,
  transactions,
  tax_periods,
  inventory_items,
  locations,
  transaction_categories,
  accounts,
  employees,
  customers,
  suppliers,
  users
RESTART IDENTITY CASCADE;

-- Parent table — cascade deletes everything linked
TRUNCATE TABLE business_profiles RESTART IDENTITY CASCADE;

-- Re-enable triggers
SET session_replication_role = DEFAULT;
"

# ── Show row counts after purge ───────────────────────────────────────────────
echo ""
echo "[$(date -Iseconds)] Row counts AFTER purge (all should be 0):"
$PSQL_CMD --command="
SELECT tablename, n_live_tup AS rows
FROM pg_stat_user_tables
WHERE schemaname = 'public'
  AND tablename NOT IN ('_prisma_migrations')
ORDER BY tablename;"

echo ""
echo "[$(date -Iseconds)] Purge complete. Production database is clean."
echo "  Next steps:"
echo "  1. Rotate the DATABASE_URL password (see .env.production.example)"
echo "  2. Verify the app starts cleanly and the /api/health endpoint returns 200"
echo "  3. Register the first real business account through the application UI"
