#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
umask 077
export LH_DATA_DIR="$PWD/.adaptive/data"
export LH_AUTH_FILE="$PWD/.adaptive/auth.json"
export LH_IGNORE_ENV_KEYS=1
export NEXT_TELEMETRY_DISABLED=1
mkdir -p "$LH_DATA_DIR"
exec npm run dev -- --port "${PORT:-3117}"
