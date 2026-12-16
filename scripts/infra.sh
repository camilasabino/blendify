#!/usr/bin/env bash
# Manage shared local Postgres/Redis for every Melofuse Git worktree.
# Usage:
#   ./scripts/infra.sh start
#   ./scripts/infra.sh stop
#   ./scripts/infra.sh status
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./_common.sh
source "$SCRIPT_DIR/_common.sh"

usage() {
  echo "Usage: ./scripts/infra.sh <start|stop|status>"
  echo "  Shared Compose project: $MELOFUSE_COMPOSE_PROJECT"
  echo "  start   Create or reuse Postgres/Redis; wait until healthy."
  echo "  stop    Stop containers without deleting volumes."
  echo "  status  Show containers, volumes, and orphan worktree volumes."
  echo "  App lifecycle (npm run start/stop/restart) calls start automatically;"
  echo "  npm run stop leaves this infrastructure running."
}

cmd="${1:-}"
case "$cmd" in
  start)
    echo "==> Starting shared Melofuse infra"
    ensure_infra_up
    echo "✓ Infra is up (127.0.0.1:5432 Postgres, 127.0.0.1:6379 Redis)"
    ;;
  stop)
    echo "==> Stopping shared Melofuse infra"
    stop_infra
    echo "✓ Infra stopped (volumes kept)"
    ;;
  status)
    print_infra_status
    ;;
  -h|--help|help|"")
    usage
    if [[ -z "$cmd" ]]; then
      exit 1
    fi
    ;;
  *)
    echo "✗ Unknown infra command: $cmd"
    usage
    exit 1
    ;;
esac
