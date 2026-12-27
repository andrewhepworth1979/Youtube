#!/usr/bin/env bash
# One-command check that the ADI brain and engine work on this machine.
# Cheap, read-mostly: runs the quality checks, a draft-only swarm run and the sample gate.
set -uo pipefail
cd "$(dirname "$0")/.."
FAIL=0
step() { echo; echo "==> $1"; }
run() { "$@" || { echo "FAILED: $*"; FAIL=1; }; }

step "Core doctor"
run ./yt doctor

step "ADI briefs (65 hooks 55+ and titles 70+)"
run ./yt adi check

step "Coverage and worldwide rules"
run ./yt adi coverage >/dev/null && echo "ok: coverage"

step "Swarm run (draft only, no uploads)"
run ./yt swarm run --shorts 2 --long 1

step "Sample Short gate (20261227-110233-fbea, if present)"
if [ -d vendor/studio/projects/20261227-110233-fbea ]; then
  run ./yt gate 20261227-110233-fbea
else
  echo "Sample project not present (vendor/studio/projects is not cloned). Skipped."
fi

echo
if [ "$FAIL" = "0" ]; then
  echo "All checks passed. Start the daily clock with: crontab openclaw/cron/yt-brain.cron"
else
  echo "Some checks failed. Read the FAILED lines above."
  exit 1
fi
