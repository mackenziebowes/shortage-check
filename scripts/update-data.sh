#!/usr/bin/env bash
# Rebuild site/data/labour.json from the original Statistics Canada tables.
set -euo pipefail
cd "$(dirname "$0")/.."
exec python3 pipeline/fetch_data.py "$@"
