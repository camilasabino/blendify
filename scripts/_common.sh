#!/usr/bin/env bash
# Shared helpers for Melofuse lifecycle scripts.
# ROOT follows this file's worktree. Recorded processes are stopped only when
# their start time and working directory still match this tree. Zombies count
# as gone: kill -0 succeeds for them, which is what left Vite locks behind.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
RUNTIME_DIR="$ROOT/.melofuse"
LOG_DIR="$RUNTIME_DIR/logs"
PID_DIR="$RUNTIME_DIR/pids"
API_PID_FILE="$PID_DIR/api.pid"
WEB_PID_FILE="$PID_DIR/web.pid"
AI_PID_FILE="$PID_DIR/ai.pid"
API_PORT="${API_PORT:-3000}"
WEB_PORT="${WEB_PORT:-5173}"
AI_PORT="${AI_PORT:-8000}"
STARTUP_TIMEOUT_SECONDS="${STARTUP_TIMEOUT_SECONDS:-60}"
POSTGRES_TIMEOUT_SECONDS="${POSTGRES_TIMEOUT_SECONDS:-20}"
REDIS_TIMEOUT_SECONDS="${REDIS_TIMEOUT_SECONDS:-20}"
VITE_LOCK_DIR="$ROOT/apps/web/node_modules/.vite/lock"
# Fixed Compose project for every worktree. Matches top-level `name:` in docker-compose.yml.
MELOFUSE_COMPOSE_PROJECT="melofuse"
MELOFUSE_PG_VOLUME="melofuse_melofuse_pg18_data"
MELOFUSE_REDIS_VOLUME="melofuse_melofuse_redis_data"
MELOFUSE_LEGACY_PG_CONTAINER="blendify-postgres"
MELOFUSE_LEGACY_REDIS_CONTAINER="blendify-redis"

mkdir -p "$LOG_DIR" "$PID_DIR"
cd "$ROOT"
_MELOFUSE_TREE_SEEN=" "

compose() {
  # -p wins over COMPOSE_PROJECT_NAME and directory basename.
  docker compose -p "$MELOFUSE_COMPOSE_PROJECT" --project-directory "$ROOT" "$@"
}

trim() {
  local value="$1"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  printf '%s' "$value"
}

process_state() {
  local pid="$1"
  local stat
  stat="$(ps -p "$pid" -o stat= 2>/dev/null || true)"
  stat="$(trim "$stat")"
  if [[ -z "$stat" ]]; then
    printf 'missing'
  elif [[ "$stat" == Z* ]]; then
    printf 'zombie'
  else
    printf 'alive'
  fi
}

process_lstart() {
  local value
  value="$(ps -p "$1" -o lstart= 2>/dev/null | sed 's/^[[:space:]]*//;s/[[:space:]]*$//' || true)"
  printf '%s' "$value"
}

process_cwd() {
  local cwd
  cwd="$(lsof -a -nP -p "$1" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -1 || true)"
  printf '%s' "$cwd"
}

cwd_is_in_worktree() {
  case "$1" in
    "$ROOT"|"$ROOT"/*) return 0 ;;
    *) return 1 ;;
  esac
}

listener_pids() {
  lsof -nP -ti tcp:"$1" -sTCP:LISTEN 2>/dev/null || true
}

describe_listeners() {
  local port="$1"
  local pid args cwd
  for pid in $(listener_pids "$port"); do
    args="$(ps -p "$pid" -o args= 2>/dev/null | sed 's/^[[:space:]]*//' || true)"
    cwd="$(process_cwd "$pid")"
    if [[ ${#args} -gt 160 ]]; then
      args="${args:0:157}..."
    fi
    echo "  pid $pid  cwd ${cwd:-unknown}  ${args:-unknown command}"
  done
}

assert_port_free() {
  local port="$1"
  local label="$2"
  local port_var="$3"
  local pids
  pids="$(listener_pids "$port")"
  if [[ -z "$pids" ]]; then
    return 0
  fi

  echo "✗ $label port $port is already in use. This worktree will not stop that process."
  echo "  Worktree → $ROOT"
  echo "  Set $port_var to a free port, or stop the process yourself:"
  describe_listeners "$port"
  return 1
}

refuse_foreign_port() {
  local port="$1"
  local label="$2"
  local port_var="$3"
  if port_is_foreign "$port"; then
    assert_port_free "$port" "$label" "$port_var" || return 1
  fi
}

note_port_after_stop() {
  local port="$1"
  local label="$2"
  local pids
  pids="$(listener_pids "$port")"
  if [[ -z "$pids" ]]; then
    return 0
  fi

  echo "! $label port $port is still in use after stopping this worktree's recorded process:"
  describe_listeners "$port"
}

write_pid_file() {
  local file="$1"
  local pid="$2"
  local started
  started="$(process_lstart "$pid")"
  printf '%s\n%s\n' "$pid" "$started" >"$file"
}

read_pid_file() {
  local file="$1"
  RECORDED_PID="$(sed -n '1p' "$file" | tr -d '[:space:]')"
  RECORDED_LSTART="$(sed -n '2p' "$file" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
}

kill_tree() {
  local root="$1"
  local pids=()
  local pid
  local index
  _MELOFUSE_TREE_SEEN=" "
  while IFS= read -r pid; do
    [[ -n "$pid" ]] && pids+=("$pid")
  done < <(tree_pids "$root")

  for ((index = ${#pids[@]} - 1; index >= 0; index--)); do
    pid="${pids[$index]}"
    if [[ "$pid" -eq $$ || "$pid" -eq "${PPID:-0}" ]]; then
      continue
    fi
    kill -CONT "$pid" 2>/dev/null || true
    kill "$pid" 2>/dev/null || true
  done

  sleep 0.3

  for ((index = ${#pids[@]} - 1; index >= 0; index--)); do
    pid="${pids[$index]}"
    if [[ "$pid" -eq $$ || "$pid" -eq "${PPID:-0}" ]]; then
      continue
    fi
    if [[ "$(process_state "$pid")" == alive ]]; then
      kill -KILL "$pid" 2>/dev/null || true
    fi
  done

  sleep 0.2

  if [[ ${#pids[@]} -eq 0 ]]; then
    return 0
  fi

  for pid in "${pids[@]}"; do
    if [[ "$(process_state "$pid")" == alive ]]; then
      return 1
    fi
  done
}

tree_pids() {
  local pid="$1"
  local child
  local children
  if [[ "$pid" -le 1 ]]; then
    return 0
  fi
  case "$_MELOFUSE_TREE_SEEN" in
    *" $pid "*) return 0 ;;
  esac
  _MELOFUSE_TREE_SEEN="$_MELOFUSE_TREE_SEEN$pid "
  if [[ "$pid" -eq $$ || "$pid" -eq "${PPID:-0}" ]]; then
    return 0
  fi
  printf '%s\n' "$pid"
  children="$(pgrep -P "$pid" 2>/dev/null || true)"
  for child in $children; do
    tree_pids "$child"
  done
}

recorded_identity() {
  local pid="$1"
  local stored_lstart="$2"
  local state current_lstart cwd
  if [[ ! "$pid" =~ ^[0-9]+$ ]]; then
    printf 'invalid'
    return 0
  fi

  state="$(process_state "$pid")"
  if [[ "$state" != alive ]]; then
    printf 'stale'
    return 0
  fi

  if [[ "$pid" -eq $$ || "$pid" -eq "${PPID:-0}" ]]; then
    printf 'protected'
    return 0
  fi

  current_lstart="$(process_lstart "$pid")"
  if [[ -n "$stored_lstart" && "$current_lstart" != "$stored_lstart" ]]; then
    printf 'reused'
    return 0
  fi

  cwd="$(process_cwd "$pid")"
  if ! cwd_is_in_worktree "$cwd"; then
    printf 'foreign'
    return 0
  fi

  printf 'ours'
}

pid_in_recorded_tree() {
  local target="$1"
  local file recorded identity pid
  for file in "$API_PID_FILE" "$WEB_PID_FILE" "$AI_PID_FILE"; do
    [[ -f "$file" ]] || continue
    read_pid_file "$file"
    recorded="$RECORDED_PID"
    identity="$(recorded_identity "$recorded" "$RECORDED_LSTART")"
    if [[ "$identity" != "ours" ]]; then
      continue
    fi
    _MELOFUSE_TREE_SEEN=" "
    while IFS= read -r pid; do
      if [[ "$pid" == "$target" ]]; then
        return 0
      fi
    done < <(tree_pids "$recorded")
  done
  return 1
}

port_is_foreign() {
  local port="$1"
  local pid
  for pid in $(listener_pids "$port"); do
    if ! pid_in_recorded_tree "$pid"; then
      return 0
    fi
  done
  return 1
}

stop_pidfile() {
  local file="$1"
  local label="$2"
  local pid identity
  if [[ ! -f "$file" ]]; then
    return 0
  fi

  read_pid_file "$file"
  pid="$RECORDED_PID"
  identity="$(recorded_identity "$pid" "$RECORDED_LSTART")"
  case "$identity" in
    invalid)
      rm -f "$file"
      echo "→ Removed invalid $label pid file"
      ;;
    stale)
      rm -f "$file"
      echo "→ Removed stale $label pid file (pid $pid is $(process_state "$pid"))"
      ;;
    reused)
      echo "→ $label pid $pid belongs to a different process than the one Melofuse started. Leaving it running."
      rm -f "$file"
      ;;
    protected)
      echo "✗ Refusing to stop $label pid $pid because it is the lifecycle script."
      return 1
      ;;
    foreign)
      echo "✗ $label pid $pid is still running, but its working directory is not this worktree."
      echo "  Worktree → $ROOT"
      echo "  cwd → $(process_cwd "$pid")"
      echo "  Leaving it running."
      return 1
      ;;
    ours)
      echo "→ Stopping $label (pid $pid)"
      if ! kill_tree "$pid"; then
        echo "✗ $label (pid $pid) did not exit. See $LOG_DIR."
        return 1
      fi
      rm -f "$file"
      ;;
  esac
}

stop_recorded_processes() {
  local failed=0
  stop_pidfile "$API_PID_FILE" "API" || failed=1
  stop_pidfile "$WEB_PID_FILE" "Web" || failed=1
  stop_pidfile "$AI_PID_FILE" "AI service" || failed=1
  return "$failed"
}

vite_lock_pid() {
  local pid
  pid="$(sed -n 's/.*"pid"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$1" | head -1 || true)"
  printf '%s' "$pid"
}

report_live_vite_lock() {
  local file="$1"
  local pid="$2"
  echo "✗ Web dev lock is held by live process $pid. Not removing it."
  echo "  Lock → $file"
  echo "  cwd → $(process_cwd "$pid")"
  ps -p "$pid" -o pid=,args= 2>/dev/null || true
}

foreign_vite_lock_present() {
  local file pid state present=1
  if [[ ! -d "$VITE_LOCK_DIR" ]]; then
    return 1
  fi

  for file in "$VITE_LOCK_DIR"/*.json; do
    [[ -f "$file" ]] || continue
    pid="$(vite_lock_pid "$file")"
    [[ -n "$pid" ]] || continue
    state="$(process_state "$pid")"
    if [[ "$state" != alive ]]; then
      continue
    fi
    if pid_in_recorded_tree "$pid"; then
      continue
    fi
    report_live_vite_lock "$file" "$pid"
    present=0
  done

  return "$present"
}

release_stale_vite_locks() {
  local file pid state held=0
  if [[ ! -d "$VITE_LOCK_DIR" ]]; then
    return 0
  fi

  for file in "$VITE_LOCK_DIR"/*.json; do
    [[ -f "$file" ]] || continue
    pid="$(vite_lock_pid "$file")"
    if [[ -z "$pid" ]]; then
      continue
    fi

    state="$(process_state "$pid")"
    if [[ "$state" == alive ]]; then
      report_live_vite_lock "$file" "$pid"
      held=1
      continue
    fi

    rm -f "$file"
    echo "→ Removed stale Vite lock for $state pid $pid"
  done

  return "$held"
}

launch_service() {
  local label="$1"
  local npm_script="$2"
  local pid_file="$3"
  local log_file="$4"
  local pid
  echo "→ $label (logs: $log_file)"
  nohup npm run "$npm_script" >"$log_file" 2>&1 &
  pid=$!
  write_pid_file "$pid_file" "$pid"
}

wait_for_http() {
  local url="$1"
  local label="$2"
  local log_file="$3"
  local pid_file="${4:-}"
  local timeout="$STARTUP_TIMEOUT_SECONDS"
  local deadline pid="" state

  if [[ ! "$timeout" =~ ^[0-9]+$ ]]; then
    echo "✗ STARTUP_TIMEOUT_SECONDS must be a whole number of seconds"
    return 1
  fi

  deadline=$((SECONDS + timeout))
  if [[ -n "$pid_file" && -f "$pid_file" ]]; then
    pid="$(sed -n '1p' "$pid_file" | tr -d '[:space:]')"
  fi

  while true; do
    if curl -sf --max-time 2 "$url" >/dev/null 2>&1; then
      echo "✓ $label is up ($url)"
      return 0
    fi

    if [[ "$pid" =~ ^[0-9]+$ ]]; then
      state="$(process_state "$pid")"
      if [[ "$state" != alive ]]; then
        echo "✗ $label exited before it became ready ($url)"
        echo "  Logs → $log_file"
        return 1
      fi
    fi

    if ((SECONDS >= deadline)); then
      break
    fi
    sleep 0.5
  done

  echo "✗ Timed out waiting for $label ($url) after ${timeout}s"
  echo "  Logs → $log_file"
  return 1
}

can_start_ai_service() {
  command -v uv >/dev/null 2>&1 && [[ -f "$ROOT/apps/ai/.env" ]]
}

wait_for_postgres() {
  local timeout="$POSTGRES_TIMEOUT_SECONDS"
  local deadline
  if [[ ! "$timeout" =~ ^[0-9]+$ ]]; then
    echo "✗ POSTGRES_TIMEOUT_SECONDS must be a whole number of seconds"
    return 1
  fi

  deadline=$((SECONDS + timeout))
  while true; do
    if compose exec -T postgres pg_isready -U melofuse -d melofuse >/dev/null 2>&1; then
      echo "✓ Postgres is ready"
      return 0
    fi
    if ((SECONDS >= deadline)); then
      break
    fi
    sleep 0.5
  done

  echo "✗ Timed out waiting for Postgres after ${timeout}s"
  return 1
}

wait_for_redis() {
  local timeout="$REDIS_TIMEOUT_SECONDS"
  local deadline
  if [[ ! "$timeout" =~ ^[0-9]+$ ]]; then
    echo "✗ REDIS_TIMEOUT_SECONDS must be a whole number of seconds"
    return 1
  fi

  deadline=$((SECONDS + timeout))
  while true; do
    if compose exec -T redis redis-cli ping 2>/dev/null | grep -q PONG; then
      echo "✓ Redis is ready"
      return 0
    fi
    if ((SECONDS >= deadline)); then
      break
    fi
    sleep 0.5
  done

  echo "✗ Timed out waiting for Redis after ${timeout}s"
  return 1
}

container_compose_project() {
  local name="$1"
  docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$name" 2>/dev/null || true
}

container_exists() {
  local name="$1"
  docker inspect "$name" >/dev/null 2>&1
}

describe_legacy_container() {
  local name="$1"
  local project status
  project="$(container_compose_project "$name")"
  status="$(docker inspect -f '{{.State.Status}}' "$name" 2>/dev/null || true)"
  echo "  $name  status=${status:-unknown}  compose.project=${project:-none}"
}

assert_shared_infra_available() {
  local failed=0
  local name project

  if ! command -v docker >/dev/null 2>&1; then
    echo "✗ Docker is required for shared Postgres/Redis."
    return 1
  fi

  if ! docker info >/dev/null 2>&1; then
    echo "✗ Docker is not reachable. Start Docker Desktop (or the daemon) and retry."
    return 1
  fi

  for name in "$MELOFUSE_LEGACY_PG_CONTAINER" "$MELOFUSE_LEGACY_REDIS_CONTAINER"; do
    if ! container_exists "$name"; then
      continue
    fi
    project="$(container_compose_project "$name")"
    if [[ "$project" == "$MELOFUSE_COMPOSE_PROJECT" ]]; then
      continue
    fi
    echo "✗ Legacy container '$name' blocks the shared Melofuse Compose project."
    describe_legacy_container "$name"
    echo "  It was likely created from another Git worktree before the shared project name."
    echo "  Recovery (does not delete volumes): docker rm -f $name"
    echo "  Docs: README.md → Shared local Postgres/Redis."
    failed=1
  done

  assert_infra_port_reusable 5432 "Postgres" || failed=1
  assert_infra_port_reusable 6379 "Redis" || failed=1

  return "$failed"
}

infra_publisher_project() {
  local port="$1"
  local cid
  cid="$(docker ps -q --filter "publish=$port" 2>/dev/null | head -1 || true)"
  if [[ -z "$cid" ]]; then
    return 0
  fi
  docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$cid" 2>/dev/null || true
}

assert_infra_port_reusable() {
  local port="$1"
  local label="$2"
  local pids project
  pids="$(listener_pids "$port")"
  if [[ -z "$pids" ]]; then
    return 0
  fi

  project="$(infra_publisher_project "$port")"
  if [[ "$project" == "$MELOFUSE_COMPOSE_PROJECT" ]]; then
    return 0
  fi

  echo "✗ $label port $port is already in use by something other than Compose project $MELOFUSE_COMPOSE_PROJECT."
  if [[ -n "$project" ]]; then
    echo "  Current Compose project on that port → $project"
  fi
  describe_listeners "$port"
  echo "  Stop that listener, or run: npm run infra:status"
  return 1
}

ensure_infra_up() {
  assert_shared_infra_available
  echo "→ Docker infra (Compose project $MELOFUSE_COMPOSE_PROJECT)"
  if ! compose up -d; then
    echo "✗ docker compose up failed for project $MELOFUSE_COMPOSE_PROJECT"
    return 1
  fi
  wait_for_postgres
  wait_for_redis
}

stop_infra() {
  echo "→ Stopping Docker infra (Compose project $MELOFUSE_COMPOSE_PROJECT; volumes kept)"
  compose down
}

print_infra_status() {
  local pg_state redis_state
  echo "Compose project: $MELOFUSE_COMPOSE_PROJECT"
  echo "Compose file:    $ROOT/docker-compose.yml"
  echo "Postgres volume: $MELOFUSE_PG_VOLUME"
  echo "Redis volume:    $MELOFUSE_REDIS_VOLUME"
  echo
  compose ps
  echo
  pg_state="$(docker volume inspect -f '{{.Name}} created={{.CreatedAt}}' "$MELOFUSE_PG_VOLUME" 2>/dev/null || echo "missing")"
  redis_state="$(docker volume inspect -f '{{.Name}} created={{.CreatedAt}}' "$MELOFUSE_REDIS_VOLUME" 2>/dev/null || echo "missing")"
  echo "Volumes:"
  echo "  $pg_state"
  echo "  $redis_state"

  local orphan
  orphan="$(docker volume ls -q | grep -E '^melofuse-.+_melofuse_(pg18|redis)_data$' || true)"
  if [[ -n "$orphan" ]]; then
    echo
    echo "Orphan worktree volumes (not used by the shared project):"
    printf '%s\n' "$orphan" | sed 's/^/  /'
    echo "  These are left untouched. See README.md → Shared local Postgres/Redis."
  fi
}

build_contracts() {
  echo "→ Building @melofuse/contracts"
  if ! npm run build:contracts; then
    echo "✗ Failed to build @melofuse/contracts. Aborting before launching services or changing data."
    return 1
  fi
}

require_local_env() {
  if [[ -f "$ROOT/apps/api/.env" || -f "$ROOT/.env" ]]; then
    return 0
  fi
  echo "✗ Missing apps/api/.env or .env. Aborting before launching services or changing data."
  return 1
}

preflight_startup() {
  require_local_env
  build_contracts
  refuse_foreign_port "$API_PORT" "API" "API_PORT"
  refuse_foreign_port "$WEB_PORT" "Web" "WEB_PORT"
  if can_start_ai_service; then
    refuse_foreign_port "$AI_PORT" "AI service" "AI_PORT"
  fi
  if foreign_vite_lock_present; then
    return 1
  fi
}

bring_up() {
  local run_migrate="$1"
  if ! stop_recorded_processes; then
    echo "✗ Could not stop this worktree's recorded processes. Startup aborted."
    return 1
  fi

  release_stale_vite_locks

  assert_port_free "$API_PORT" "API" "API_PORT"
  assert_port_free "$WEB_PORT" "Web" "WEB_PORT"

  local ai_started=false
  if can_start_ai_service; then
    assert_port_free "$AI_PORT" "AI service" "AI_PORT"
    ai_started=true
  fi

  ensure_infra_up

  if [[ "$run_migrate" == true ]]; then
    echo "→ Prisma generate + migrate deploy"
    npm run db:generate
    npm run prisma:deploy -w @melofuse/api
  fi

  launch_service "API" "dev:api" "$API_PID_FILE" "$LOG_DIR/api.log"
  launch_service "Web" "dev:web" "$WEB_PID_FILE" "$LOG_DIR/web.log"
  if [[ "$ai_started" == true ]]; then
    launch_service "AI service" "dev:ai" "$AI_PID_FILE" "$LOG_DIR/ai.log"
  else
    echo "→ AI service skipped (optional: install uv and create apps/ai/.env)"
  fi

  wait_for_http "http://127.0.0.1:$API_PORT/api/health" "API" "$LOG_DIR/api.log" "$API_PID_FILE"
  wait_for_http "http://127.0.0.1:$WEB_PORT" "Web" "$LOG_DIR/web.log" "$WEB_PID_FILE"
  if [[ "$ai_started" == true ]]; then
    wait_for_http "http://127.0.0.1:$AI_PORT/health" "AI service" "$LOG_DIR/ai.log" "$AI_PID_FILE"
  fi

  print_running "$ai_started"
}

print_running() {
  local ai_started="$1"
  echo
  echo "✓ Melofuse is running"
  echo "  Web  → http://127.0.0.1:$WEB_PORT"
  echo "  API  → http://127.0.0.1:$API_PORT"
  echo "  Docs → http://127.0.0.1:$API_PORT/api/docs"
  if [[ "$ai_started" == true ]]; then
    echo "  AI   → http://127.0.0.1:$AI_PORT/health"
  fi
  echo "  Logs → $LOG_DIR/"
  echo
  echo "Stop with:  npm run stop   or   ./scripts/stop.sh"
}
