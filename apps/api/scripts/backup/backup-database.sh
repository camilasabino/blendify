#!/usr/bin/env bash
# Takes a logical backup of the Blendify database and writes its manifest.
#
#   railway run -s postgres -- env PGHOST=127.0.0.1 PGPORT=55432 \
#     apps/api/scripts/backup/backup-database.sh --output-dir "$HOME/Backups/blendify"
#
# Connection settings come from the standard PG* environment variables, never
# from arguments. See docs/deployment.md, section 26.
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PSQL="${PSQL:-psql}"
PG_DUMP="${PG_DUMP:-pg_dump}"
PG_RESTORE="${PG_RESTORE:-pg_restore}"

fail() {
  echo "backup refused: $1" >&2
  exit 1
}

OUTPUT_DIR=""
while [ $# -gt 0 ]; do
  case "$1" in
    --output-dir) OUTPUT_DIR="${2:-}"; shift 2 ;;
    *) fail "unknown argument: $1" ;;
  esac
done
[ -n "$OUTPUT_DIR" ] || fail "--output-dir is required"

mkdir -p "$OUTPUT_DIR"
chmod 700 "$OUTPUT_DIR"

BASE="blendify-$(date -u +%Y%m%dT%H%M%SZ)"
PARTIAL="$OUTPUT_DIR/.$BASE.dump.partial"
ARCHIVE="$OUTPUT_DIR/$BASE.dump"
MANIFEST="$OUTPUT_DIR/$BASE.manifest.json"
cleanup() {
  rm -f "$PARTIAL"
}
trap cleanup EXIT

# Taken from the database clock, the one that stamps the ledger, and before the
# dump starts so it can only be earlier than the snapshot.
FACTS="$("$PSQL" -X -A -t -v ON_ERROR_STOP=1 <<'SQL'
SELECT json_build_object(
  'backupStartedAt', to_char(timezone('utc', clock_timestamp()), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'lineageId', c."lineageId",
  'coverageStartedAt', to_char(c."startedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'migrations', (SELECT json_agg(migration_name ORDER BY migration_name)
                 FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL))
FROM deletion_ledger_coverage c
WHERE NOT EXISTS (SELECT 1 FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL)
SQL
)" || fail "the database could not be read"
[ -n "$FACTS" ] || fail "deletion coverage is not active or a migration is unfinished"

"$PG_DUMP" --format=custom --no-owner --file="$PARTIAL" || fail "pg_dump failed"
[ -s "$PARTIAL" ] || fail "the archive is empty"
"$PG_RESTORE" --list "$PARTIAL" >/dev/null || fail "the archive is not readable"

mv "$PARTIAL" "$ARCHIVE"
if ! printf '%s' "$FACTS" | node "$SCRIPT_DIR/backup-manifest.mjs" create --archive "$ARCHIVE" --out "$MANIFEST"; then
  rm -f "$ARCHIVE" "$MANIFEST"
  fail "the manifest could not be written"
fi

echo "archive:  $ARCHIVE"
echo "manifest: $MANIFEST"
echo "Both hold private data: keep them on the encrypted disk and delete them within 5 days."
