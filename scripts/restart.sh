#!/usr/bin/env bash
# Soft restart: same startup path as start.sh (keeps DB / Redis data).
# Usage:
#   ./scripts/restart.sh
#   ./scripts/restart.sh --no-migrate
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

START_ARGS=()
for arg in "$@"; do
  case "$arg" in
    -h|--help)
      echo "Usage: ./scripts/restart.sh [--no-migrate]"
      echo "  Soft restart of API + Web through scripts/start.sh. Docker volumes are NOT wiped."
      echo "  A failed contracts build leaves the current processes running."
      exit 0
      ;;
    *)
      START_ARGS+=("$arg")
      ;;
  esac
done

echo "==> Restarting Blendify (soft)"
if ((${#START_ARGS[@]})); then
  "$SCRIPT_DIR/start.sh" "${START_ARGS[@]}"
else
  "$SCRIPT_DIR/start.sh"
fi

echo "✓ Restart complete"
