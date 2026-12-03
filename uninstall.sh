#!/bin/sh
set -eu
APP_SUPPORT="$HOME/Library/Application Support/Project Color Manager"
PLUGIN_DIR="$HOME/.explodex/plugins/project-color-manager"
if [ -d "$PLUGIN_DIR" ]; then rm -rf "$PLUGIN_DIR"; fi
if [ -d "$APP_SUPPORT/runtime" ]; then rm -rf "$APP_SUPPORT/runtime"; fi
if [ -d "$APP_SUPPORT/.pnpm-store" ]; then rm -rf "$APP_SUPPORT/.pnpm-store"; fi
rm -f "$APP_SUPPORT/client-path" "$APP_SUPPORT/launch.sh" "$APP_SUPPORT/uninstall.sh" "$APP_SUPPORT/recover.sh"
rmdir "$APP_SUPPORT" 2>/dev/null || true
echo "Project Color Manager plugin and its dedicated Explodex runtime were removed."
echo "Quit ChatGPT/Codex normally and reopen it without the plugin launcher."
echo "Other ~/.explodex plugins and all conversation data were left untouched."
echo "Any installer backups in '$APP_SUPPORT' were preserved."
