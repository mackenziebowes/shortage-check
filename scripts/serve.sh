#!/usr/bin/env bash
# Preview the built Astro site locally at http://127.0.0.1:8080
set -euo pipefail
cd "$(dirname "$0")/.."
exec bun run preview
