#!/usr/bin/env bash
#
# Start Resume Forge in the background.
#
#   ./run.sh              start the dev server on port 5178
#   PORT=8080 ./run.sh    start on another port
#   ./run.sh --prod       build, then serve the production bundle
#
# Logs: .run/app.log   PID: .run/app.pid   Stop with ./stop.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-5178}"
MODE="dev"
[[ "${1:-}" == "--prod" ]] && MODE="prod"

RUN_DIR="$ROOT/.run"
PID_FILE="$RUN_DIR/app.pid"
LOG_FILE="$RUN_DIR/app.log"
PORT_FILE="$RUN_DIR/port"
URL="http://127.0.0.1:${PORT}/"

mkdir -p "$RUN_DIR"

is_running() {
  [[ -f "$PID_FILE" ]] || return 1
  local pid
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  [[ -n "$pid" ]] || return 1
  kill -0 "$pid" 2>/dev/null
}

if is_running; then
  echo "Already running (pid $(cat "$PID_FILE")) at $(cat "$PORT_FILE" 2>/dev/null || echo "$URL")"
  exit 0
fi
rm -f "$PID_FILE" "$PORT_FILE"

# Is something else already listening on the port?
if (exec 3<>"/dev/tcp/127.0.0.1/${PORT}") 2>/dev/null; then
  echo "Port ${PORT} is already in use by another process:" >&2
  ss -ltnp 2>/dev/null | grep ":${PORT}" >&2 || true
  echo "Stop it, or run with a different port: PORT=5179 ./run.sh" >&2
  exit 1
fi

if [[ ! -d "$ROOT/node_modules" ]]; then
  echo "Installing dependencies (first run)…"
  (cd "$ROOT" && npm install --no-audit --no-fund)
fi

# Invoke vite through node directly: `npx` is a wrapper, so the PID we would
# record belongs to the wrapper and the real server survives a stop.
VITE_BIN="$ROOT/node_modules/vite/bin/vite.js"
if [[ ! -f "$VITE_BIN" ]]; then
  echo "vite is not installed. Run: npm install" >&2
  exit 1
fi

if [[ "$MODE" == "prod" ]]; then
  echo "Building production bundle…"
  (cd "$ROOT" && npm run build)
  CMD=(node "$VITE_BIN" preview --port "$PORT" --host 127.0.0.1 --strictPort)
else
  CMD=(node "$VITE_BIN" --port "$PORT" --host 127.0.0.1 --strictPort)
fi

cd "$ROOT"
nohup "${CMD[@]}" >"$LOG_FILE" 2>&1 &
echo $! >"$PID_FILE"
echo "$URL" >"$PORT_FILE"

# Wait for the server to answer before reporting success.
for _ in $(seq 1 60); do
  if ! kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
    echo "Server exited during startup. Last log lines:" >&2
    tail -20 "$LOG_FILE" >&2
    rm -f "$PID_FILE" "$PORT_FILE"
    exit 1
  fi
  if curl -fsS -o /dev/null "$URL" 2>/dev/null; then
    echo "Resume Forge (${MODE}) running at ${URL}"
    echo "  pid $(cat "$PID_FILE") · log ${LOG_FILE} · stop with ./stop.sh"
    exit 0
  fi
  sleep 0.25
done

echo "Timed out waiting for ${URL}. Last log lines:" >&2
tail -20 "$LOG_FILE" >&2
exit 1
