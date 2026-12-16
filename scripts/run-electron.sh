#!/usr/bin/env bash
set -e

# Under WSL, prefer Windows-native Electron so alwaysOnTop stays above all Windows apps.
# Pass --no-sandbox because Windows Chromium sandbox rejects launching from \\wsl.localhost UNC paths (error_code=18).
if [ -n "$WSL_DISTRO_NAME" ] && [ -f ".electron-win/electron.exe" ]; then
  WIN_DIR="$(wslpath -w "$(pwd)")"
  exec .electron-win/electron.exe --no-sandbox "$WIN_DIR" "$@"
fi

exec ./node_modules/.bin/electron . "$@"
