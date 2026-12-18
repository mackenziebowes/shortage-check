#!/usr/bin/env bash
# Rebuild site/data/labour.json and site/data/questions.json from the source tables/PUMF.
set -euo pipefail
cd "$(dirname "$0")/.."
exec python3 pipeline/fetch_data.py "$@"
