#!/usr/bin/env bash
# Rebuild public/data/labour.json and public/data/questions.json from the source tables/PUMF.
set -euo pipefail
cd "$(dirname "$0")/.."
exec bun scripts/data/fetch.ts "$@"
