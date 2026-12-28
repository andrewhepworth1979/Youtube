#!/usr/bin/env bash
# Sync the whole ytstack + ADI engine from this folder to GitHub main in one command.
#
# Needs a fine-grained GitHub token in the environment as GITHUB_TOKEN (not in a file):
#   - Repository access: only andrewhepworth1979/Youtube
#   - Permissions: Contents = Read and write
# Save it in Freebuff under Settings -> Project settings -> Secrets as GITHUB_TOKEN.
# Never paste the token into chat, a file or a commit.
#
# Usage:
#   bash tools/push-all.sh --dry-run     # show what would be pushed, needs no token
#   bash tools/push-all.sh               # commit and push to main
#
# What is NOT pushed: vendor/, node_modules/, .venv/, out/, data/, logs/, .git/,
# .env, secrets, tokens, videos. Those stay local; tools/bootstrap-vendor.sh restores vendor/.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

OWNER="${GITHUB_OWNER:-andrewhepworth1979}"
REPO="${GITHUB_REPO:-Youtube}"
BRANCH="${GITHUB_BRANCH:-main}"
DRY=0
[ "${1:-}" = "--dry-run" ] && DRY=1

ITEMS=(README.md SOUL.md MEMORY.md TOOLS.md AGENTS.md CLAUDE.md STRATEGY.md GO-LIVE.md
       PERFORMANCE_LOG.json RETENTION_RULES.md .gitignore .env.example
       package.json package-lock.json yt
       bin channel docs patches tools tools/build-app.sh desktop mcp codex skills ui openclaw .github)
PRESENT=()
for item in "${ITEMS[@]}"; do
  [ -e "$ROOT/$item" ] && PRESENT+=("$item")
done
if [ "${#PRESENT[@]}" -eq 0 ]; then
  echo "Run this from the project folder (the one with ./yt)." >&2
  exit 1
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
tar -C "$ROOT" -cf - --exclude='__pycache__' --exclude='*.pyc' --exclude='.DS_Store' "${PRESENT[@]}" | tar -xf - -C "$WORK"

echo "==> Files to publish (${#PRESENT[@]} top-level items)"
for item in "${PRESENT[@]}"; do
  if [ -d "$ROOT/$item" ]; then
    printf '  %-24s %s files\n' "$item/" "$(find "$WORK/$item" -type f | wc -l | tr -d ' ')"
  else
    printf '  %-24s %s bytes\n' "$item" "$(wc -c < "$ROOT/$item" | tr -d ' ')"
  fi
done
echo "  Total: $(du -sh "$WORK" | cut -f1) (vendor/, node_modules/, .venv/, out/, data/, .env and secrets are excluded)"
if [ "$DRY" = "1" ]; then
  echo
  echo "Dry run only. Nothing was fetched or pushed."
  echo "Next: save GITHUB_TOKEN as a project secret, then run: bash tools/push-all.sh"
  exit 0
fi

if [ -z "${GITHUB_TOKEN:-}" ]; then
  echo
  echo "GITHUB_TOKEN is not set. Save a fine-grained token (only $OWNER/$REPO, Contents read and write)"
  echo "in Freebuff: Settings -> Project settings -> Secrets -> GITHUB_TOKEN."
  echo "Then run this script again in the next message. Never paste the token into chat."
  exit 1
fi

# Askpass keeps the token out of the URL, the command line and .git/config.
ASKPASS="$WORK/askpass.sh"
cat > "$ASKPASS" <<'EOF'
#!/bin/sh
case "$1" in
  *sername*) printf '%s\n' "x-access-token" ;;
  *) printf '%s\n' "$GITHUB_TOKEN" ;;
esac
EOF
chmod +x "$ASKPASS"
export GIT_ASKPASS="$ASKPASS" GIT_TERMINAL_PROMPT=0
unset GIT_CONFIG_GLOBAL GIT_CONFIG_SYSTEM 2>/dev/null || true

CLONE="$WORK/repo"
echo "==> Fetching $OWNER/$REPO ($BRANCH)"
if ! git clone --quiet --branch "$BRANCH" --single-branch "https://github.com/$OWNER/$REPO.git" "$CLONE"; then
  echo "Could not clone $OWNER/$REPO. Check the token has Contents access to this repo." >&2
  exit 1
fi

# Overlay the project files on the clone
for item in "${PRESENT[@]}"; do
  if [ -d "$WORK/$item" ]; then
    rm -rf "$CLONE/$item"
    cp -a "$WORK/$item" "$CLONE/$item"
  else
    cp -a "$WORK/$item" "$CLONE/$item"
  fi
done

cd "$CLONE"
git config user.name "ADI brain"
git config user.email "actions@users.noreply.github.com"
git add -A

# Safety: refuse to push secrets or secret-looking files
BAD="$(git diff --cached --name-only | grep -E '(^|/)\.env$|client_secret|secret.*\.json$|tokens\.json$|credentials.*\.json$|\.pem$|\.key$' || true)"
if [ -n "$BAD" ]; then
  echo "STOP: secret-looking files are staged. Remove them before pushing:" >&2
  echo "$BAD" >&2
  exit 1
fi
if git diff --cached | grep -Eq 'ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-api03-|sk-proj-|AIzaSy[A-Za-z0-9_-]{30,}|hf_[A-Za-z0-9]{20,}|xai-[A-Za-z0-9]{30,}'; then
  echo "STOP: a GitHub token pattern was found in the staged diff. Remove it before pushing." >&2
  exit 1
fi

if git diff --cached --quiet; then
  echo "Already up to date. Nothing to push."
  exit 0
fi
git commit --quiet -m "Sync ADI brain, swarm and production engine"
echo "==> Pushing to $OWNER/$REPO ($BRANCH)"
if ! git push --quiet origin "$BRANCH"; then
  echo "Push failed. Check the token has Contents = Read and write on $OWNER/$REPO." >&2
  exit 1
fi
echo "Pushed: $(git log -1 --format='%h %s')"
echo "Repo: https://github.com/$OWNER/$REPO"
