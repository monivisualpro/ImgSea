#!/usr/bin/env bash
# ImgSea | Local AI Image Studio: start the app on macOS or Linux (double-click is not needed: run  ./START-HERE.sh  in a terminal).
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20 or newer is required: https://nodejs.org"; exit 1
fi
MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$MAJOR" -lt 20 ]; then
  echo "Node.js 20 or newer is required (you have $(node -v)): https://nodejs.org"; exit 1
fi

if [ ! -d node_modules ]; then
  echo "First start: installing the app's parts (this takes a few minutes)..."
  npm install --legacy-peer-deps
fi

# Some Linux desktops (containers, some Ubuntu setups) block Electron's sandbox. Set IMGSEA_NO_SANDBOX=1 if the window does not open.
if [ "$(uname -s)" = "Linux" ] && [ "${IMGSEA_NO_SANDBOX:-0}" = "1" ]; then
  export ELECTRON_DISABLE_SANDBOX=1
  echo "Starting without the Electron sandbox (IMGSEA_NO_SANDBOX=1)."
fi

npm run electron:dev
