#!/usr/bin/env bash
#
# Report whether Resume Forge is running, and whether the URL answers.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="$ROOT/.run"
PID_FILE="$RUN_DIR/app.pid"
PORT_FILE="$RUN_DIR/port"
PORT="${PORT:-5178}"

if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  URL="$(cat "$PORT_FILE" 2>/dev/null || echo "http://127.0.0.1:${PORT}/")"
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "$URL" 2>/dev/null || echo 000)"
  echo "running   pid $(cat "$PID_FILE")   ${URL}   HTTP ${CODE}"
  [[ "$CODE" == "200" ]] || exit 1
else
  echo "stopped"
  if ss -ltn 2>/dev/null | grep -q ":${PORT}\b"; then
    echo "note: port ${PORT} is held by another process:" >&2
    ss -ltnp 2>/dev/null | grep ":${PORT}" >&2 || true
  fi
  exit 1
fi
