#!/usr/bin/env bash
# Full local reset: stop app, wipe Docker volumes, recreate DB, start again.
# Usage:
#   ./scripts/reset.sh
#   ./scripts/reset.sh --yes   # skip confirmation
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./_common.sh
source "$SCRIPT_DIR/_common.sh"

ASSUME_YES=false
for arg in "$@"; do
  case "$arg" in
    --yes|-y) ASSUME_YES=true ;;
    -h|--help)
      echo "Usage: ./scripts/reset.sh [--yes]"
      echo "  Stops this worktree's app, deletes the shared Postgres/Redis volumes, remigrates, and starts again."
      echo "  Deletes Docker volumes $BLENDIFY_PG_VOLUME and $BLENDIFY_REDIS_VOLUME (Compose project $BLENDIFY_COMPOSE_PROJECT)."
      echo "  That wipe applies to every Git worktree, not only this directory."
      echo "  Contracts, the local env file, and port conflicts are checked after confirmation and before any delete."
      echo "  --yes skips the confirmation prompt (npm run reset -- --yes)."
      echo "  Without --yes, a TTY is required; non-interactive shells abort without deleting anything."
      exit 0
      ;;
  esac
done

if [[ "$ASSUME_YES" != true ]]; then
  if [[ ! -t 0 ]]; then
    echo "✗ Shared infrastructure reset requires explicit confirmation."
    echo "  Run interactively and answer the prompt, or pass --yes deliberately:"
    echo "    npm run reset -- --yes"
    exit 1
  fi

  echo "This will STOP this worktree's app and DELETE the shared local Postgres and Redis volumes:"
  echo "  $BLENDIFY_PG_VOLUME"
  echo "  $BLENDIFY_REDIS_VOLUME"
  echo "Every worktree that uses Compose project $BLENDIFY_COMPOSE_PROJECT loses that data."
  read -r -p "Continue? [y/N] " reply
  case "$reply" in
    y|Y|yes|YES) ;;
    *)
      echo "Cancelled."
      exit 1
      ;;
  esac
fi

echo "==> Resetting Blendify"
preflight_startup

"$SCRIPT_DIR/stop.sh" --infra

echo "→ Removing Docker volumes for Compose project $BLENDIFY_COMPOSE_PROJECT"
compose down -v

echo "→ Starting fresh infra"
ensure_infra_up

echo "→ Prisma generate + migrate reset"
npm run db:generate
npx -w @blendify/api prisma migrate reset --force --skip-seed

echo "→ Starting app"
bring_up false

echo
echo "✓ Reset complete (DB wiped + app running)"
