#!/usr/bin/env bash
# Manual drill of the real backup and restore scripts against a disposable
# PostgreSQL 18 container with synthetic data. Never touches production: it
# uses its own port and credentials and ignores any inherited PG* variables.
# Run from the repository root. Requires docker, node, psql and pg_dump /
# pg_restore of major version 18 or newer (override with PSQL, PG_DUMP, PG_RESTORE).
set -euo pipefail
umask 077

ROOT="$(git rev-parse --show-toplevel)"
SCRIPTS="$ROOT/apps/api/scripts/backup"
PSQL="${PSQL:-psql}"
PG_DUMP="${PG_DUMP:-pg_dump}"
PG_RESTORE="${PG_RESTORE:-pg_restore}"
NAME="melofuse-restore-drill"
PORT=55433
WORK="$(mktemp -d)"
RESTORE_TMP="$WORK/restore-tmp"; mkdir -p "$RESTORE_TMP"
export PG_DUMP PG_RESTORE PSQL

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  rm -rf "$WORK"
  unset PGPASSWORD
  echo "cleanup: container and $WORK removed"
}
trap cleanup EXIT

step() { echo; echo "== $1"; }
check() { # check "description" expected actual
  if [ "$2" = "$3" ]; then echo "ok   - $1"; else echo "FAIL - $1 (expected '$2', got '$3')"; exit 1; fi
}
expect_failure() { # expect_failure "description" command...
  local what="$1"; shift
  if "$@" >"$WORK/out.txt" 2>&1; then echo "FAIL - $what unexpectedly succeeded"; exit 1; fi
  echo "ok   - $what refused: $(grep -m1 -E 'aborted|refused' "$WORK/out.txt" || tail -n1 "$WORK/out.txt")"
}

for tool in docker node "$PSQL" "$PG_DUMP" "$PG_RESTORE"; do
  command -v "$tool" >/dev/null || { echo "missing tool: $tool"; exit 1; }
done
for tool in "$PG_DUMP" "$PG_RESTORE"; do
  major="$("$tool" --version | sed -E 's/.* ([0-9]+)[.0-9]*.*/\1/')"
  [ "$major" -ge 18 ] || { echo "$tool is version $major; 18 or newer is required"; exit 1; }
done
if lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then echo "port $PORT is busy"; exit 1; fi

unset PGSERVICE PGSERVICEFILE PGPASSFILE
export PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres PGPASSWORD=drill PGDATABASE=drill
q() { "$PSQL" -X -A -t -v ON_ERROR_STOP=1 -c "$1"; }
state() { q "SELECT md5(concat_ws('|',
  (SELECT string_agg(to_jsonb(u)::text, ',' ORDER BY id) FROM users u),
  (SELECT string_agg(to_jsonb(p)::text, ',' ORDER BY id) FROM playlists p),
  (SELECT string_agg(to_jsonb(s)::text, ',' ORDER BY id) FROM seed_usages s),
  (SELECT string_agg(to_jsonb(c)::text, ',' ORDER BY \"userId\") FROM user_usage_stats c),
  (SELECT string_agg(to_jsonb(d)::text, ',' ORDER BY \"userId\") FROM account_deletions d),
  (SELECT string_agg(migration_name, ',' ORDER BY migration_name) FROM _prisma_migrations)))"; }

step "1. Disposable PostgreSQL 18 on port $PORT"
docker run --rm -d --name "$NAME" -e POSTGRES_PASSWORD=drill -e POSTGRES_DB=drill \
  -p "127.0.0.1:$PORT:5432" postgres:18-alpine >/dev/null
for _ in $(seq 1 40); do docker exec "$NAME" pg_isready -U postgres -d drill >/dev/null 2>&1 && break; sleep 1; done
sleep 2
DATABASE_URL="postgresql://postgres:drill@127.0.0.1:$PORT/drill" \
  npm exec -w @melofuse/api -- prisma migrate deploy >/dev/null
check "migrations applied" "7" "$(q 'SELECT count(*) FROM _prisma_migrations')"

step "2. Synthetic data"
user() { # id spotifyId
  q "INSERT INTO users (id,\"spotifyId\",\"displayName\",\"accessToken\",\"refreshToken\",\"tokenExpiresAt\",\"authorizedAt\",\"authorizedClientId\",\"termsVersion\",\"termsAcceptedAt\",\"updatedAt\")
     VALUES ('$1','$2','Synthetic $1','v1.k.access-$1','v1.k.refresh-$1',now(),now(),'client-1','2026-12-11',now(),now());
     INSERT INTO user_usage_stats (\"userId\",\"artistMixCount\",\"genreMixCount\",\"updatedAt\") VALUES ('$1',3,1,now());
     INSERT INTO seed_usages (id,\"userId\",kind,\"seedKey\",name,\"useCount\",\"lastUsedAt\",\"updatedAt\") VALUES ('seed-$1','$1','ARTIST','artist-1','Synthetic Artist',2,now(),now());
     INSERT INTO playlists (id,\"userId\",name,kind,seeds,generation,\"updatedAt\") VALUES ('playlist-$1','$1','Synthetic','artist_mix','[]'::jsonb,'{}'::jsonb,now())" >/dev/null
}
user keep-1 spotify-keep-1
user keep-2 spotify-keep-2
user gone-1 spotify-gone
user early-old spotify-early
q "DELETE FROM users WHERE id = 'early-old'" >/dev/null
user early-new spotify-early
check "accounts before backup" "4" "$(q "SELECT count(*) FROM users")"

step "3. Backup with the real script"
OUT="$WORK/backups"
"$SCRIPTS/backup-database.sh" --output-dir "$OUT" | tee "$WORK/backup.txt"
ARCHIVE="$(sed -n 's/^archive: *//p' "$WORK/backup.txt")"
MANIFEST="$(sed -n 's/^manifest: *//p' "$WORK/backup.txt")"
check "directory mode 700" "700" "$(stat -c %a "$OUT" 2>/dev/null || stat -f %Lp "$OUT")"
check "manifest mode 600" "600" "$(stat -c %a "$MANIFEST" 2>/dev/null || stat -f %Lp "$MANIFEST")"

step "4. After the backup: delete an account, recreate one with the same spotifyId, add another"
q "DELETE FROM users WHERE id = 'gone-1'" >/dev/null
user gone-2 spotify-gone
user late-1 spotify-late
BEFORE="$(state)"

restore() { TMPDIR="$RESTORE_TMP" "$SCRIPTS/restore-database.sh" --archive "$1" --manifest "$2" --target-database drill --confirm-writers-stopped; }

step "5. Refusals leave the database untouched"
cp "$ARCHIVE" "$WORK/corrupt.dump"
printf 'X' | dd of="$WORK/corrupt.dump" bs=1 seek=200 conv=notrunc 2>/dev/null
expect_failure "corrupted archive" restore "$WORK/corrupt.dump" "$MANIFEST"
echo '{not json' > "$WORK/bad.manifest.json"
expect_failure "invalid manifest" restore "$ARCHIVE" "$WORK/bad.manifest.json"
sed 's/"startedAt": "[^"]*"/"startedAt": "2001-01-01T00:00:00.000Z"/' "$MANIFEST" > "$WORK/mismatch.manifest.json"
expect_failure "manifest that fails inside the transaction (rolled back)" restore "$ARCHIVE" "$WORK/mismatch.manifest.json"
check "state unchanged after refusals" "$BEFORE" "$(state)"

step "6. Real restore"
restore "$ARCHIVE" "$MANIFEST"
check "deleted account does not reappear" "0" "$(q "SELECT count(*) FROM users WHERE id = 'gone-1'")"
check "its Library/Stats/seeds are gone" "0" "$(q "SELECT (SELECT count(*) FROM playlists WHERE \"userId\"='gone-1') + (SELECT count(*) FROM user_usage_stats WHERE \"userId\"='gone-1') + (SELECT count(*) FROM seed_usages WHERE \"userId\"='gone-1')")"
check "marker for gone-1 present" "1" "$(q "SELECT count(*) FROM account_deletions WHERE \"userId\"='gone-1'")"
check "accounts after restore" "early-new,keep-1,keep-2" "$(q "SELECT string_agg(id, ',' ORDER BY id) FROM users")"
check "post-backup accounts (gone-2, late-1) are not carried over" "0" "$(q "SELECT count(*) FROM users WHERE id IN ('gone-2','late-1')")"
check "recreated-before-backup account kept (same spotifyId, new id)" "early-new" "$(q "SELECT id FROM users WHERE \"spotifyId\"='spotify-early'")"
check "Library per kept account" "3" "$(q "SELECT count(*) FROM playlists")"
check "Stats per kept account" "3" "$(q "SELECT count(*) FROM user_usage_stats WHERE \"artistMixCount\"=3 AND \"genreMixCount\"=1")"
check "seed usage kept" "3" "$(q "SELECT count(*) FROM seed_usages")"
check "Terms acceptance kept" "3" "$(q "SELECT count(*) FROM users WHERE \"termsVersion\"='2026-12-11' AND \"termsAcceptedAt\" IS NOT NULL")"
check "credentials quarantined" "0" "$(q "SELECT count(*) FROM users WHERE \"accessToken\" IS NOT NULL OR \"refreshToken\" IS NOT NULL OR \"authorizedAt\" IS NOT NULL OR \"credentialsRejectedAt\" IS NULL")"
check "deletion trigger enabled" "1" "$(q "SELECT count(*) FROM pg_trigger WHERE tgname='users_record_deletion' AND tgenabled='O'")"
check "no restore artifacts left in TMPDIR" "0" "$(find "$RESTORE_TMP" -mindepth 1 | wc -l | tr -d ' ')"

step "7. Repeated restore is stable"
restore "$ARCHIVE" "$MANIFEST" >/dev/null
check "accounts after second restore" "early-new,keep-1,keep-2" "$(q "SELECT string_agg(id, ',' ORDER BY id) FROM users")"

echo; echo "DRILL PASSED"
