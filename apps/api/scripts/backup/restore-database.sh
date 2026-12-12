#!/usr/bin/env bash
# Restores a manifest-checked backup into an explicitly named database, as one
# transaction that reconciles it with the live deletion ledger. See
# docs/deployment.md, section 26. It never drops the database, never starts the
# API and never rotates secrets.
#
#   railway run -s postgres -- env PGHOST=127.0.0.1 PGPORT=55432 \
#     apps/api/scripts/backup/restore-database.sh --archive A.dump \
#       --manifest A.manifest.json --target-database railway --confirm-writers-stopped
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
MAINTENANCE_DIR="$API_DIR/prisma/maintenance"
PSQL="${PSQL:-psql}"
PG_RESTORE="${PG_RESTORE:-pg_restore}"
MAX_BACKUP_AGE_DAYS=5

fail() {
  echo "restore aborted: $1" >&2
  echo "The database was not modified." >&2
  exit 1
}

ARCHIVE="" MANIFEST="" TARGET="" CONFIRMED="no"
while [ $# -gt 0 ]; do
  case "$1" in
    --archive) ARCHIVE="${2:-}"; shift 2 ;;
    --manifest) MANIFEST="${2:-}"; shift 2 ;;
    --target-database) TARGET="${2:-}"; shift 2 ;;
    --confirm-writers-stopped) CONFIRMED="yes"; shift ;;
    *) fail "unknown argument: $1" ;;
  esac
done
[ -n "$ARCHIVE" ] && [ -n "$MANIFEST" ] || fail "--archive and --manifest are required"
[ -n "$TARGET" ] || fail "--target-database is required"
[ "$CONFIRMED" = "yes" ] || fail "confirm that the API, background jobs and every other writer are stopped with --confirm-writers-stopped"
if [ -n "${PGDATABASE:-}" ] && [ "$PGDATABASE" != "$TARGET" ]; then
  fail "PGDATABASE does not match --target-database"
fi
export PGDATABASE="$TARGET"

WORK_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

BACKUP_STARTED_AT="" LINEAGE_ID="" COVERAGE_STARTED_AT="" MIGRATIONS="" PENDING_MIGRATIONS=""
FACTS="$(node "$SCRIPT_DIR/backup-manifest.mjs" verify --manifest "$MANIFEST" --archive "$ARCHIVE" \
  --migrations-dir "$API_DIR/prisma/migrations")" || fail "the manifest was rejected"
while IFS='=' read -r key value; do
  case "$key" in
    backup_started_at) BACKUP_STARTED_AT="$value" ;;
    lineage_id) LINEAGE_ID="$value" ;;
    coverage_started_at) COVERAGE_STARTED_AT="$value" ;;
    migrations) MIGRATIONS="$value" ;;
    pending_migrations) PENDING_MIGRATIONS="$value" ;;
  esac
done <<<"$FACTS"
[ -n "$BACKUP_STARTED_AT" ] && [ -n "$LINEAGE_ID" ] && [ -n "$COVERAGE_STARTED_AT" ] && [ -n "$MIGRATIONS" ] \
  || fail "the manifest facts are incomplete"

VARIABLES=(
  -v "target_database=$TARGET"
  -v "backup_started_at=$BACKUP_STARTED_AT"
  -v "lineage_id=$LINEAGE_ID"
  -v "coverage_started_at=$COVERAGE_STARTED_AT"
  -v "migrations=$MIGRATIONS"
  -v "max_backup_age_days=$MAX_BACKUP_AGE_DAYS"
  -v "check_sessions=on"
)

"$PG_RESTORE" --list "$ARCHIVE" >/dev/null || fail "the archive is not readable"

"$PSQL" -X -q --single-transaction -v ON_ERROR_STOP=1 "${VARIABLES[@]}" \
  -f "$MAINTENANCE_DIR/restore-preconditions.sql" || fail "a restore precondition failed"

# SQL goes to a file and is checked before any transaction starts: a failed or
# truncated pg_restore can never reach a transaction that commits.
RESTORED_SQL="$WORK_DIR/restored.sql"
"$PG_RESTORE" --no-owner --no-privileges --no-comments --file="$RESTORED_SQL" "$ARCHIVE" \
  || fail "pg_restore could not produce the SQL"
grep -q '^-- PostgreSQL database dump complete$' "$RESTORED_SQL" \
  || fail "the SQL produced by pg_restore is incomplete"
# restore-prepare.sql already recreates the empty public schema.
TOLERANT_SQL="$WORK_DIR/restored-tolerant.sql"
sed 's/^CREATE SCHEMA public;$/CREATE SCHEMA IF NOT EXISTS public;/' "$RESTORED_SQL" > "$TOLERANT_SQL" \
  || fail "the SQL could not be prepared"
rm -f "$RESTORED_SQL"
RESTORED_SQL="$TOLERANT_SQL"

if ! "$PSQL" -X -q --single-transaction -v ON_ERROR_STOP=1 "${VARIABLES[@]}" \
  -f "$MAINTENANCE_DIR/restore-prepare.sql" \
  -f "$RESTORED_SQL" \
  -f "$MAINTENANCE_DIR/restore-reconcile.sql"; then
  rm -f "$RESTORED_SQL"
  fail "the restore transaction failed and was rolled back"
fi
rm -f "$RESTORED_SQL"

"$PSQL" -X -A -t -v ON_ERROR_STOP=1 -c \
  "SELECT count(*) FROM users u JOIN account_deletions d ON d.\"userId\" = u.\"id\"" \
  | grep -qx '0' || { echo "restore committed but its final check failed: do NOT start the API" >&2; exit 2; }

echo "Restore committed. Credentials are quarantined and deleted accounts were removed."
if [ -n "$PENDING_MIGRATIONS" ]; then
  echo "Pending migrations to deploy before the API starts: $PENDING_MIGRATIONS"
fi
echo "Next: rotate JWT_SECRET, apply any pending migrations, then start the API."
