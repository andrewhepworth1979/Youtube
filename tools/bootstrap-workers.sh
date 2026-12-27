#!/usr/bin/env bash
# Clone the extra worker engines and agent-skill packs, pinned to tested commits.
# Safe to run again. Does not install Python/Node deps and does not run any worker.
# Every repo is public and MIT or Apache-2.0. No keys are read or written here.
set -euo pipefail
cd "$(dirname "$0")/.."

clone_pin() {
  local dir="$1" url="$2" sha="$3"
  if [ -d "$dir/.git" ]; then
    echo "    $dir already present ($(git -C "$dir" rev-parse --short HEAD 2>/dev/null || echo no-git))"
    return
  fi
  mkdir -p "$(dirname "$dir")"
  echo "==> Cloning $url -> $dir"
  git clone --quiet --depth 1 "$url" "$dir" || return 1
  if [ -n "$sha" ]; then
    local head
    head="$(git -C "$dir" rev-parse HEAD)"
    if [ "$head" != "$sha" ]; then
      git -C "$dir" fetch --quiet --depth 1 origin "$sha" && git -C "$dir" checkout --quiet "$sha"
    fi
  fi
  echo "    at $(git -C "$dir" rev-parse --short HEAD)"
}

echo "==> Video worker engines (vendor/workers)"
clone_pin vendor/workers/rea-video         https://github.com/JuneYaooo/rea-video.git         00bd88621d248bbef7660c76bf4b9f902ab3140e
clone_pin vendor/workers/MoneyPrinterTurbo https://github.com/harry0703/MoneyPrinterTurbo.git 98991622a1cc6d4d8c9edeeee20549311016386e
clone_pin vendor/workers/openshorts        https://github.com/mutonby/openshorts.git          e91d0fb35ecc34b8e7155b947c0c00d2618370eb
clone_pin vendor/workers/VideoLingo        https://github.com/Huanshere/VideoLingo.git        7b0b03476163ca514d534aa3ee30c69bf44268a4

echo "==> Agent skill packs (vendor/skills)"
clone_pin vendor/skills/claude-youtube          https://github.com/AgriciDaniel/claude-youtube.git        6b4b9d94c3b2c0f07058610a7d241fb2cea53c1e
clone_pin vendor/skills/youtube-seo-skills      https://github.com/deeployCO/youtube-seo-skills.git       779b0f130ad18c645730701d7884ef4ed0ec0d73
clone_pin vendor/skills/youtube-data-skills     https://github.com/nikhilbhansali/youtube-data-skills.git efd8a46da51bf7929b81569db414b91356457e2d
clone_pin vendor/skills/claude-video            https://github.com/bradautomates/claude-video.git         03ceb42f7fa2c4439aca01752118044baabffb8f
clone_pin vendor/skills/Outlyr                  https://github.com/aixisstudio/Outlyr.git                 16139f8592864850d014e13c0ad9c864cdea4246
clone_pin vendor/skills/topic-radar             https://github.com/parths301/topic-radar.git              7f46ec4db4d5ab94fa4cf74af29bcbe539dded3a

echo
echo "Already part of the core setup (see tools/bootstrap-vendor.sh):"
echo "  vendor/aya            darkzOGx/youtube-automation-agent (core studio + dashboard)"
echo "  vendor/retention      Jakeschincariol/youtube-agent-skill (hooks, retention, Shorts cutter)"
echo "  vendor/brain/youtube-research-skills  TubeLabHQ/youtube-research-skills"
echo
echo "Worker bootstrap done. See docs/ADI-MEDIA-STUDIO.md for what is wired and what is next."
