#!/usr/bin/env bash
# Builds the Windows installer (release/AlHiddControl-Setup-<version>.exe).
# 1) builds the renderer, 2) packages the Windows app with electron-builder (dir target, no Wine needed),
# 3) compiles installer/rasd.nsi with makensis.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
npx vite build
npx electron-builder --win dir --x64
MAKENSIS=${MAKENSIS:-$(command -v makensis || true)}
if [ -z "$MAKENSIS" ]; then
  NSIS_DIR=$(ls -d "$HOME"/.cache/electron-builder/nsis-3*/nsis-3* 2>/dev/null | head -1 || true)
  if [ -z "$NSIS_DIR" ]; then echo "makensis not found (install NSIS)"; exit 1; fi
  export NSISDIR="$NSIS_DIR"
  MAKENSIS="$NSIS_DIR/linux/makensis"
fi
"$MAKENSIS" -V2 -DVERSION="$VERSION" installer/rasd.nsi
ls -la release/AlHiddControl-Setup-*.exe
