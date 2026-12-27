# ADI Communications — self-learning YouTube brain

This repo holds the brain for the ADI Communications YouTube channel (adicommunications.co.uk): CCTV, Starlink, alarms, aerials, cabling and home tech fitted across Yorkshire and the North of England.

Read the brain in this order:

1. **`SOUL.md`** — who the brain is: truth rules, safe daily volume and API quota limits, the daily diagnostic loop, the workflow for each slot, approval rules and hard stops.
2. **`MEMORY.md`** — persistent memory. `./yt learn` appends evidence-based rules here from real retention and click-through data only.
3. **`TOOLS.md`** — every command the brain may run.
4. **`channel/plan.json`** — the enforceable numbers (hook 55+, strong 72+, title 70+, cadence, approval, truth rules).
5. **`channel/lessons.md`** — weekly log. **`PERFORMANCE_LOG.json`** — one row per produced video.
6. **`openclaw/README.md`** — how to run it 24/7 for free on an Oracle Cloud Always Free ARM VM with OpenClaw. `openclaw/cron/yt-brain.cron` is the daily clock.
7. **`.github/workflows/yt-brain.yml`** — runs the learning loop in GitHub Actions every day at 08:05 UTC (00:05 Pacific), Monday weekly review, optional gated animation build, commits memory back.

## The loop

plan → brief → build → gate → publish (with permission) → measure → learn → plan

- `.github/workflows/yt-brain.yml` runs `./yt learn --days 7` (or `node bin/learn.mjs` here).
- Put real exports in `data/retention/` (YouTube Studio retention CSV) and `data/analytics/` (JSON with `videos: [{title, ctr, avg_view_pct, views}]`).
- Retention method follows the MIT-licensed `yt-retention` skill in `ahmedsakri/youtube-agent-pro`.
- With no data, the brain says "no fresh data" and invents nothing. It lists the next unbuilt briefs and writes a report.
- Auto-public is off. Public release needs the owner's yes unless both `channel/plan.json` → `approval.auto_public` is true and `YT_ALLOW_AUTO_PUBLIC=yes` is set.

## Safe volume

This does not run 60 uploads a day. YouTube's inauthentic content policy (15 July 2025) bars mass-produced, repetitive content; API quota is 10,000 units a day (~1,600 per upload) and new channels have lower daily caps until Advanced Features are unlocked. `SOUL.md` starts at 1 Short a day plus 2–3 long guides a week and caps at 5 uploads a day without written owner approval. Every piece must pass the quality gate and carry an original, specific ADI angle.

## Repo status

This repo currently carries the brain pack (rules, memory, learning loop, cloud setup, workflow). The full ADI production engine — `bin/yt.mjs`, `bin/adi.mjs`, `bin/gate.mjs`, `channel/adi-services.json`, `tools/adi_frames.py`, `tools/adi_make.py`, the studio and the skill library — lives in the project workspace and is pushed with git once a fine-grained token is saved as the `GITHUB_TOKEN` project secret. `tools/bootstrap-vendor.sh` clones the upstream repos the engine needs at pinned commits.

Borrowed skills (read-only, MIT) sit in the workspace at `vendor/brain/`: `youtube-agent-pro` (yt-retention, yt-analytics, yt-audit), `youtube-research-skills`, `ytstudio-cli`, `openclaw-youtube-pipeline`, `youtube-channel-manager`. `khaoss85/youtube-autopilot` was studied for ideas only; it has no licence file, so no code was copied.
