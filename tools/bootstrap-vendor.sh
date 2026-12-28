#!/usr/bin/env bash
# Clone the upstream repos that make ./yt work. Safe to run again.
# Core four must be at the pinned commits the project was built and tested against.
set -euo pipefail
cd "$(dirname "$0")/.."

clone_pin() {
  local dir="$1" url="$2" sha="$3"
  if [ -d "$dir/.git" ]; then
    echo "    $dir already present ($(git -C "$dir" rev-parse --short HEAD 2>/dev/null || echo no-git))"
    return
  fi
  echo "==> Cloning $url -> $dir"
  git clone --quiet "$url" "$dir"
  if [ -n "$sha" ]; then
    git -C "$dir" checkout --quiet "$sha"
  fi
}

echo "==> Core vendor repos (pinned)"
clone_pin vendor/aya       https://github.com/darkzOGx/youtube-automation-agent.git 81e0d5474d734f2fca85d297756c4b9db259d3a7
clone_pin vendor/marketing https://github.com/adityaarsharma/youtube-marketing-skills.git ccf3985b05f5a5b48c1c593658501bce88ed4aa4
clone_pin vendor/retention https://github.com/Jakeschincariol/youtube-agent-skill.git a2feb2104981a375ffd4f87ee04f4f5344ac43c6
clone_pin vendor/studio    https://github.com/shoaibriazdev/ai-youtube-automation.git 8b938e1437f94449c5d37cfc3040508d8d106ef2

echo "==> Brain reference repos (read-only skills, not needed to run ./yt)"
mkdir -p vendor/brain
clone_pin vendor/brain/youtube-agent-pro        https://github.com/ahmedsakri/youtube-agent-pro.git 45e8e2603d4bf8e17c1147ba870a4ea00eaecbc5 || true
clone_pin vendor/brain/youtube-research-skills  https://github.com/TubeLabHQ/youtube-research-skills.git 9573e36cdaa06bb0cf9c2a53aa473d214f992c8f || true
clone_pin vendor/brain/openclaw-youtube-pipeline https://github.com/marco77x/openclaw-youtube-pipeline.git 76d4f46ea2c2be3687c1df9b9db684df69419dac || true
clone_pin vendor/brain/youtube-channel-manager  https://github.com/meibraransari/youtube-channel-manager.git b1bd6e96f2008d43e690f7f1864b7f9a5e390c83 || true
clone_pin vendor/brain/ytstudio-cli             https://github.com/jdwit/ytstudio-cli.git c31499ead4209a672cfcaa4f2895d7f49a94cd7d || true

echo "==> Apply ADI Studio rebrand patch to vendor/aya"
PATCH="$(pwd)/patches/adi-studio-rebrand.patch"
if [ -f "$PATCH" ] && [ -d vendor/aya/.git ]; then
  if git -C vendor/aya apply --check --reverse "$PATCH" 2>/dev/null; then
    echo "    Rebrand already applied."
  elif git -C vendor/aya apply --check "$PATCH" 2>/dev/null; then
    git -C vendor/aya apply "$PATCH"
    echo "    Rebrand applied."
  else
    echo "    WARN: could not apply $PATCH to vendor/aya (tree changed?). Build still works; see patches/README.md." >&2
  fi
fi

echo "Vendor bootstrap done. Next: bash tools/setup.sh"
