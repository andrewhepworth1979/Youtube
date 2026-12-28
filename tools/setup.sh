#!/usr/bin/env bash
# Install every dependency for ytstack. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Vendor repos (cloned on first run)"
if [ ! -d vendor/aya ] || [ ! -d vendor/marketing ] || [ ! -d vendor/retention ] || [ ! -d vendor/studio ]; then
  bash tools/bootstrap-vendor.sh
fi

echo "==> Root Node dependencies (MCP SDK + Google APIs)"
npm install --no-audit --no-fund

echo "==> Aya stack (vendor/aya)"
(cd vendor/aya && npm ci --no-audit --no-fund)

echo "==> YouTube channel MCP (vendor/marketing)"
(cd vendor/marketing && npm install --no-audit --no-fund)

echo "==> Python studio dependencies (.venv)"
if [ ! -x .venv/bin/python ]; then
  python3 -m venv .venv
fi
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r vendor/studio/requirements.txt

echo
echo "==> Running doctor"
./yt doctor || true

echo
echo "Setup complete. Next: ./yt connect --manual"
