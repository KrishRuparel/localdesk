#!/bin/sh
# Copyright © 2026 Krish Ruparel. All rights reserved.
set -eu
cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:/Applications/Ollama.app/Contents/Resources:$PATH"

if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'; then
  printf '%s\n' 'Install Node.js LTS from https://nodejs.org/en/download, then start LocalDesk again.'
  if [ "$(uname)" = Darwin ]; then open 'https://nodejs.org/en/download'; fi
  exit 1
fi

exec node scripts/launch.mjs
