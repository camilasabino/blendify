#!/usr/bin/env bash
# Stop Blendify processes recorded for this worktree (and optionally Docker infra).
# Usage:
#   ./scripts/stop.sh
#   ./scripts/stop.sh --infra   # also docker compose down
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./_common.sh
source "$SCRIPT_DIR/_common.sh"

STOP_INFRA=false
for arg in "$@"; do
  case "$arg" in
    --infra|-i) STOP_INFRA=true ;;
    -h|--help)
      echo "Usage: ./scripts/stop.sh [--infra]"
      echo "  Stops API, Web, and AI processes recorded in this worktree ($ROOT)."
      echo "  Listeners that belong to another worktree or app are left running."
      echo "  --infra  runs docker compose down for the shared Postgres and Redis containers."
      echo "  That database is not private to this worktree."
      exit 0
      ;;
  esac
done

api_had=false
web_had=false
ai_had=false
[[ -f "$API_PID_FILE" ]] && api_had=true
[[ -f "$WEB_PID_FILE" ]] && web_had=true
[[ -f "$AI_PID_FILE" ]] && ai_had=true

echo "==> Stopping Blendify app"
if ! stop_recorded_processes; then
  echo "✗ Could not stop every recorded process. Listeners that do not belong to this worktree were left running."
  exit 1
fi

[[ "$api_had" == true ]] && note_port_after_stop "$API_PORT" "API"
[[ "$web_had" == true ]] && note_port_after_stop "$WEB_PORT" "Web"
[[ "$ai_had" == true ]] && note_port_after_stop "$AI_PORT" "AI service"

if [[ "$STOP_INFRA" == true ]]; then
  echo "→ Stopping Docker infra (Postgres + Redis)"
  docker compose down
fi

echo "✓ App stopped"
