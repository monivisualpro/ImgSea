#!/usr/bin/env bash
# ImgSea | Local AI Image Studio: build an installable app on macOS or Linux.  Run:  ./build.sh
# macOS builds must be made on a Mac, Linux builds on Linux (a Windows installer is made with build-windows-exe.bat).
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then echo "Node.js 20 or newer is required: https://nodejs.org"; exit 1; fi
MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$MAJOR" -lt 20 ]; then echo "Node.js 20 or newer is required (you have $(node -v))."; exit 1; fi

case "$(uname -s)" in
  Darwin) TARGET="mac";   SCRIPT="electron:build:mac";   OUT="output/mac" ;;
  Linux)  TARGET="linux"; SCRIPT="electron:build:linux"; OUT="output/linux" ;;
  *) echo "This script is for macOS and Linux. On Windows run build-windows-exe.bat."; exit 1 ;;
esac

echo "Installing the app's parts..."
npm install --legacy-peer-deps

echo "Building for $TARGET (this takes a few minutes)..."
npm run "$SCRIPT"

echo
echo "Done. The installer is in: $OUT"
ls -1 "$OUT" 2>/dev/null | sed 's/^/  /' || true
