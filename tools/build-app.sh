#!/usr/bin/env bash
# Build the ADI Communications Studio Windows package (zip with ADI Studio.exe).
# Runs on Linux. Needs Node 22+, npm and network access. Uses no keys.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
NODE_VER="v24.24.0"
OUT="$ROOT/dist/ADI-Studio-win64"
ZIP="$ROOT/dist/ADI-Studio-win64.zip"

echo "==> Clean output"
rm -rf "$OUT" "$ZIP"
mkdir -p "$OUT/runtime" "$OUT/app"

echo "==> Copy studio app (rebranded vendor/aya)"
tar -C vendor/aya -cf - \
  --exclude='.git' --exclude='node_modules' --exclude='data' --exclude='logs' \
  --exclude='tests' --exclude='reports' --exclude='.env' . | tar -xf - -C "$OUT/app"
mkdir -p "$OUT/app/data" "$OUT/app/logs"

# Apply the ADI Studio rebrand if vendor/aya does not have it yet (fresh clone).
if ! grep -q 'ADI Communications Studio' "$OUT/app/dashboard/index.html" 2>/dev/null; then
  echo "==> Apply ADI Studio rebrand patch"
  (cd "$OUT/app" && git apply "$ROOT/patches/adi-studio-rebrand.patch")
fi

echo "==> Install Windows modules (win32-x64)"
WINTMP="$(mktemp -d)"
trap 'rm -rf "$WINTMP"' EXIT
cp vendor/aya/package.json vendor/aya/package-lock.json "$WINTMP/"
(cd "$WINTMP" && npm ci --os=win32 --cpu=x64 --no-audit --no-fund --ignore-scripts >/dev/null 2>&1)
# sqlite3 v6 has no Windows prebuild in npm; use the official v5.1.7 napi-v6 win32-x64 prebuild.
mkdir -p "$WINTMP/sqlpre"
curl -fsSL -o "$WINTMP/sqlpre/sq.tgz" \
  https://github.com/TryGhost/node-sqlite3/releases/download/v5.1.7/sqlite3-v5.1.7-napi-v6-win32-x64.tar.gz
tar -xzf "$WINTMP/sqlpre/sq.tgz" -C "$WINTMP/sqlpre"
mkdir -p "$WINTMP/node_modules/sqlite3/build/Release"
cp "$WINTMP/sqlpre/build/Release/node_sqlite3.node" "$WINTMP/node_modules/sqlite3/build/Release/"
mv "$WINTMP/node_modules" "$OUT/app/node_modules"

echo "==> Download portable Node $NODE_VER for Windows"
curl -fsSL -o "$WINTMP/node.zip" "https://nodejs.org/dist/$NODE_VER/node-$NODE_VER-win-x64.zip"
unzip -q -j "$WINTMP/node.zip" "node-$NODE_VER-win-x64/node.exe" -d "$OUT/runtime"

echo "==> Build launcher exe (Windows x64)"
# --no-bytecode: pkg bytecode built on Linux is rejected by V8 on Windows, so the
# launcher must be packed as plain source with --public-packages "*" --public.
npx --yes @yao-pkg/pkg@6.27.0 --target node22-win-x64 --no-bytecode --public-packages "*" --public --output "$OUT/ADI Studio.exe" desktop/launcher.js >/dev/null
# Fallback launcher (no packed exe): runs launcher.js with the bundled node.exe.
cp desktop/launcher.js "$OUT/launcher.js"
cp desktop/start-adi-studio.bat "$OUT/Start ADI Studio.bat"

cat > "$OUT/README.txt" <<'EOF'
ADI Communications Studio
========================
1. Unzip this folder anywhere you like.
2. Double-click "ADI Studio.exe".
3. Your browser opens http://127.0.0.1:3456 with the studio dashboard.
4. Keep the black window open while you use it. Close it to stop the studio.

If "ADI Studio.exe" does nothing:
- Double-click "Start ADI Studio.bat" instead. It uses the same app and shows any error.
- Windows may block the .exe because it is unsigned (SmartScreen or antivirus).
  Click "More info" then "Run anyway", or check Windows Security > Virus & threat
  protection > Protection history and allow the file or folder.
- A log file named ADI-Studio.log is saved next to ADI Studio.exe. Read it for errors.

Notes
- The studio runs on your PC only (127.0.0.1). It is not open to the internet.
- No keys are included. AI keys and Google sign-in are optional; add them in the app's
  Settings page or in app\.env (see app\.env.example). Never share keys.
- Nothing is uploaded or published without your approval.
- Keep "ADI Studio.exe", the "app" folder and the "runtime" folder together.
- Your data is stored in the app\data folder.
EOF
cp .env.example "$OUT/app/.env.example" 2>/dev/null || true

echo "==> Zip package"
(cd "$ROOT/dist" && zip -q -r "ADI-Studio-win64.zip" "ADI-Studio-win64")
du -sh "$OUT" "$ZIP"
echo "Done: $ZIP"
