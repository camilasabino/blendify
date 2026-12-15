#!/usr/bin/env bash
# Start Blendify infra + API + Web (+ optional AI service) in the background.
# Usage:
#   ./scripts/start.sh
#   ./scripts/start.sh --no-migrate
# Exits non-zero unless every service required by this run is actually ready.
# Processes that do not belong to this worktree are left running.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=./_common.sh
source "$SCRIPT_DIR/_common.sh"

RUN_MIGRATE=true
for arg in "$@"; do
  case "$arg" in
    --no-migrate) RUN_MIGRATE=false ;;
    -h|--help)
      echo "Usage: ./scripts/start.sh [--no-migrate]"
      echo "  Builds @blendify/contracts, starts Docker (Postgres/Redis), migrates, then API + Web."
      echo "  Optional AI service starts when uv is installed and apps/ai/.env exists."
      echo "  API_PORT, WEB_PORT, and AI_PORT (currently $API_PORT, $WEB_PORT, $AI_PORT) only select health checks and port checks."
      echo "  They do not retarget Vite (5173), Nest (PORT in .env), uvicorn (8000), CORS, VITE_API_URL, or SPOTIFY_REDIRECT_URI."
      echo "  Postgres and Redis are shared across worktrees (Compose project blendify)."
      echo "  They listen on 127.0.0.1:5432 and 127.0.0.1:6379. Manage with npm run infra:*."
      echo "  Readiness timeout: STARTUP_TIMEOUT_SECONDS (default $STARTUP_TIMEOUT_SECONDS)."
      echo "  Does not stop processes from another worktree. Exits non-zero if startup fails."
      exit 0
      ;;
  esac
done

echo "==> Starting Blendify"
preflight_startup
bring_up "$RUN_MIGRATE"
