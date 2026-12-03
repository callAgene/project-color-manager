#!/bin/sh
set -eu
APP_SUPPORT="$HOME/Library/Application Support/Project Color Manager"
PLUGIN_DIR="$HOME/.explodex/plugins/project-color-manager"
DISABLED_DIR="$APP_SUPPORT/disabled-plugin"
if [ -d "$PLUGIN_DIR" ]; then
  rm -rf "$DISABLED_DIR"
  mkdir -p "$APP_SUPPORT"
  mv "$PLUGIN_DIR" "$DISABLED_DIR"
fi
echo "Plugin disabled on next app launch. Quit ChatGPT/Codex normally, then reopen it without the Project Color Manager launcher."
echo "Plugin files were kept at: $DISABLED_DIR"
