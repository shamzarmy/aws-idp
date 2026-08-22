#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUNTIME_DIR="$ROOT_DIR/.run"
LOG_DIR="$RUNTIME_DIR/logs"
COMPOSE_FILE="$ROOT_DIR/ministack/docker-compose.yml"

FRONTEND_PID="$RUNTIME_DIR/frontend.pid"
BACKEND_PID="$RUNTIME_DIR/backend.pid"

usage() {
  echo "Usage: $0 {start|stop|restart|status}"
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Error: required command not found: $1" >&2
    exit 1
  }
}

read_pid() {
  local pid_file="$1"
  if [[ -f "$pid_file" ]]; then
    cat "$pid_file"
  fi
}

process_running() {
  local pid="$1"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}

start_process() {
  local name="$1"
  local pid_file="$2"
  local log_file="$3"
  local command="$4"
  local pid

  pid="$(read_pid "$pid_file")"
  if process_running "$pid"; then
    echo "$name is already running (PID $pid)"
    return
  fi

  rm -f "$pid_file"
  echo "Starting $name..."
  nohup setsid bash -c "$command" >"$log_file" 2>&1 < /dev/null &
  pid=$!
  echo "$pid" >"$pid_file"
  echo "$name started (PID $pid; log: $log_file)"
}

stop_process() {
  local name="$1"
  local pid_file="$2"
  local pid

  pid="$(read_pid "$pid_file")"
  if ! process_running "$pid"; then
    rm -f "$pid_file"
    echo "$name is not running"
    return
  fi

  echo "Stopping $name (PID $pid)..."
  kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid"
  for _ in {1..20}; do
    process_running "$pid" || break
    sleep 0.25
  done
  if process_running "$pid"; then
    kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid"
  fi
  rm -f "$pid_file"
  echo "$name stopped"
}

start() {
  require_command docker
  require_command go
  require_command npm
  require_command setsid

  mkdir -p "$LOG_DIR"
  echo "Starting MiniStack..."
  docker compose -f "$COMPOSE_FILE" up -d

  start_process \
    "backend" \
    "$BACKEND_PID" \
    "$LOG_DIR/backend.log" \
    "cd \"$ROOT_DIR/backend\" && exec go run main.go terraform.go"
  start_process \
    "frontend" \
    "$FRONTEND_PID" \
    "$LOG_DIR/frontend.log" \
    "cd \"$ROOT_DIR/frontend\" && exec npm run dev"
}

stop() {
  require_command docker

  stop_process "frontend" "$FRONTEND_PID"
  stop_process "backend" "$BACKEND_PID"
  echo "Stopping MiniStack..."
  docker compose -f "$COMPOSE_FILE" down
}

status() {
  local pid

  pid="$(read_pid "$FRONTEND_PID")"
  if process_running "$pid"; then
    echo "frontend: running (PID $pid)"
  else
    echo "frontend: stopped"
  fi

  pid="$(read_pid "$BACKEND_PID")"
  if process_running "$pid"; then
    echo "backend: running (PID $pid)"
  else
    echo "backend: stopped"
  fi

  docker compose -f "$COMPOSE_FILE" ps
}

case "${1:-}" in
  start)
    start
    ;;
  stop)
    stop
    ;;
  restart)
    stop
    start
    ;;
  status)
    require_command docker
    status
    ;;
  *)
    usage >&2
    exit 1
    ;;
esac
