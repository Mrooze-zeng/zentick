#!/usr/bin/env bash
set -e

VERSION="35.7.5"
DEST=".electron-win"
ZIP="/tmp/electron-win-${VERSION}.zip"
URL="https://npmmirror.com/mirrors/electron/${VERSION}/electron-v${VERSION}-win32-x64.zip"

echo "[ZenTick] 下载 Windows 原生 Electron v${VERSION}（用于真实窗口置顶与透明悬浮）..."
curl -fL "$URL" -o "$ZIP"

rm -rf "$DEST"
mkdir -p "$DEST"
(unzip -q "$ZIP" -d "$DEST" || python3 -m zipfile -e "$ZIP" "$DEST")
chmod +x "$DEST/electron.exe"

echo "[ZenTick] 安装完成: $DEST/electron.exe"
