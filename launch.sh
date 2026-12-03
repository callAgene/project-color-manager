#!/bin/sh
set -eu

APP_SUPPORT="$HOME/Library/Application Support/Project Color Manager"
RUNTIME_DIR="$APP_SUPPORT/runtime"
APP_PATH=$(cat "$APP_SUPPORT/client-path")
PORT=${PROJECT_COLOR_MANAGER_DEBUG_PORT:-9333}
INJECTOR="$RUNTIME_DIR/node_modules/explodex/bin/explodex.mjs"

if [ ! -d "$APP_PATH" ] || [ ! -f "$INJECTOR" ]; then
  echo "Project Color Manager is not installed. Run install.sh first." >&2
  exit 1
fi

owner_pid() {
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null | head -1
}

verify_owner() {
  pid=$1
  [ -n "$pid" ] || return 1
  command_line=$(ps -p "$pid" -o command= 2>/dev/null || true)
  case "$command_line" in
    *"$APP_PATH/Contents/MacOS/"*) return 0 ;;
    *) return 1 ;;
  esac
}

PID=$(owner_pid || true)
if [ -n "$PID" ]; then
  if ! verify_owner "$PID"; then
    echo "Port $PORT is owned by another process; no injection was performed." >&2
    exit 1
  fi
else
  executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$APP_PATH/Contents/Info.plist")
  if pgrep -f "$APP_PATH/Contents/MacOS/$executable" >/dev/null 2>&1; then
    echo "ChatGPT/Codex is already running without the plugin launcher. Quit it normally, then run this script again." >&2
    exit 1
  fi
  open -a "$APP_PATH" --args "--remote-debugging-port=$PORT"
  ready=0
  attempt=0
  while [ "$attempt" -lt 120 ]; do
    PID=$(owner_pid || true)
    if [ -n "$PID" ] && curl --silent --fail "http://127.0.0.1:$PORT/json/version" >/dev/null 2>&1; then
      if verify_owner "$PID"; then ready=1; break; fi
      echo "Port $PORT became available for a different process; no injection was performed." >&2
      exit 1
    fi
    attempt=$((attempt + 1))
    sleep 0.5
  done
  if [ "$ready" -ne 1 ]; then
    echo "The app did not open a DevTools endpoint. Quit it and retry; see the README recovery section." >&2
    exit 1
  fi
fi

EXPLODEX_PLUGINS="$HOME/.explodex/plugins/project-color-manager" node "$INJECTOR" inject
open -a "$APP_PATH"
echo "Project Color Manager injected into $APP_PATH."
