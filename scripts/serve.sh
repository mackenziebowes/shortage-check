#!/usr/bin/env bash
# Preview the static site locally at http://127.0.0.1:4173
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-4173}"
echo "The Shortage Check → http://127.0.0.1:${PORT}"
exec python3 -m http.server "${PORT}" --bind 127.0.0.1 --directory site
