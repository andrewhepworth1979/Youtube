#!/usr/bin/env bash
# Install dependencies for the brain pack. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Vendor repos (cloned on first run)"
if [ ! -d vendor/retention ]; then
  bash tools/bootstrap-vendor.sh
fi

if [ -f package.json ]; then
  echo "==> Root Node dependencies (MCP SDK + Google APIs)"
  npm install --no-audit --no-fund
else
  echo "==> package.json not in this repo yet; skipping npm install"
fi

echo
echo "Brain pack ready."
echo "  node bin/learn.mjs --days 7        # daily learning loop"
if [ -x ./yt ]; then
  echo "  ./yt doctor                        # full engine status"
else
  echo "  Full ADI engine (./yt, bin/adi.mjs, channel/adi-services.json) is pushed separately."
fi
