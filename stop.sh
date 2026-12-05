#!/usr/bin/env bash
#
# Stop the Resume Forge server started by ./run.sh.
#
#   ./stop.sh          graceful stop (TERM, then KILL after 8s)
#   ./stop.sh --force  skip the wait
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="$ROOT/.run"
PID_FILE="$RUN_DIR/app.pid"
PORT_FILE="$RUN_DIR/port"
PORT="${PORT:-5178}"

if [[ ! -f "$PID_FILE" ]]; then
  # No pid file: report anything still listening so the user is not confused.
  if ss -ltn 2>/dev/null | grep -q ":${PORT}\b"; then
    echo "No PID file, but something is listening on port ${PORT}:" >&2
    ss -ltnp 2>/dev/null | grep ":${PORT}" >&2 || true
    echo "That was not started by ./run.sh — stop it manually." >&2
    exit 1
  fi
  echo "Not running (no PID file)."
  rm -f "$PORT_FILE"
  exit 0
fi

PID="$(cat "$PID_FILE" 2>/dev/null || true)"
if [[ -z "$PID" ]] || ! kill -0 "$PID" 2>/dev/null; then
  echo "Not running (stale PID file removed)."
  rm -f "$PID_FILE" "$PORT_FILE"
  exit 0
fi

kill "$PID" 2>/dev/null || true

if [[ "${1:-}" != "--force" ]]; then
  for _ in $(seq 1 32); do
    kill -0 "$PID" 2>/dev/null || break
    sleep 0.25
  done
fi

if kill -0 "$PID" 2>/dev/null; then
  echo "Still alive after 8s — sending KILL to ${PID}."
  kill -9 "$PID" 2>/dev/null || true
  sleep 0.5
fi

rm -f "$PID_FILE" "$PORT_FILE"
echo "Stopped Resume Forge (pid ${PID})."
