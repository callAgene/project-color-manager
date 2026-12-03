#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
APP_SUPPORT="$HOME/Library/Application Support/Project Color Manager"
RUNTIME_DIR="$APP_SUPPORT/runtime"
PLUGIN_DIR="$HOME/.explodex/plugins/project-color-manager"
BACKUP_DIR="$APP_SUPPORT/backups"

if [ "$(uname -s)" != "Darwin" ]; then
  echo "Project Color Manager requires macOS." >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Install Node.js 22 or newer, then run install.sh again." >&2
  exit 1
fi
NODE_MAJOR=$(node -p 'Number(process.versions.node.split(".")[0])')
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "Node.js 22 or newer is required; found $(node --version)." >&2
  exit 1
fi

APP_PATH=${CODEX_APP_PATH:-}
if [ -z "$APP_PATH" ]; then
  for candidate in /Applications/ChatGPT.app /Applications/Codex.app "$HOME/Applications/ChatGPT.app" "$HOME/Applications/Codex.app"; do
    if [ -d "$candidate" ]; then APP_PATH=$candidate; break; fi
  done
fi
if [ -z "$APP_PATH" ] || [ ! -d "$APP_PATH" ]; then
  echo "Could not find ChatGPT.app or Codex.app. Set CODEX_APP_PATH and retry." >&2
  exit 1
fi
BUNDLE_ID=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP_PATH/Contents/Info.plist" 2>/dev/null || true)
if [ "$BUNDLE_ID" != "com.openai.codex" ]; then
  echo "The selected app has bundle ID '$BUNDLE_ID'; expected com.openai.codex." >&2
  exit 1
fi

mkdir -p "$APP_SUPPORT" "$RUNTIME_DIR" "$BACKUP_DIR" "$HOME/.explodex/plugins"
printf '%s\n' "$APP_PATH" > "$APP_SUPPORT/client-path"
cat > "$RUNTIME_DIR/package.json" <<'JSON'
{
  "name": "project-color-manager-runtime",
  "private": true,
  "dependencies": { "explodex": "0.2.2" }
}
JSON

if command -v pnpm >/dev/null 2>&1; then
  pnpm --dir "$RUNTIME_DIR" install --prod --ignore-scripts
elif command -v npm >/dev/null 2>&1; then
  npm install --prefix "$RUNTIME_DIR" --omit=dev --ignore-scripts
elif command -v bun >/dev/null 2>&1; then
  bun install --cwd "$RUNTIME_DIR" --production
elif command -v yarn >/dev/null 2>&1; then
  yarn --cwd "$RUNTIME_DIR" install --production=true --ignore-scripts
else
  echo "Install pnpm, npm, bun, or yarn, then run install.sh again." >&2
  exit 1
fi

if [ -d "$PLUGIN_DIR" ]; then
  STAMP=$(date '+%Y%m%d-%H%M%S')
  mv "$PLUGIN_DIR" "$BACKUP_DIR/project-color-manager-$STAMP"
fi
mkdir -p "$PLUGIN_DIR"
cp "$SCRIPT_DIR/plugin.json" "$SCRIPT_DIR/index.js" "$SCRIPT_DIR/README.md" "$SCRIPT_DIR/THIRD-PARTY-NOTICES.md" "$PLUGIN_DIR/"
cp "$SCRIPT_DIR/launch.sh" "$SCRIPT_DIR/uninstall.sh" "$SCRIPT_DIR/recover.sh" "$APP_SUPPORT/"
chmod 700 "$APP_SUPPORT/launch.sh" "$APP_SUPPORT/uninstall.sh" "$APP_SUPPORT/recover.sh"

echo "Installed Project Color Manager for: $APP_PATH"
echo "Quit ChatGPT/Codex, then start it with:"
echo "  \"$APP_SUPPORT/launch.sh\""
