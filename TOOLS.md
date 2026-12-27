# TOOLS.md — how the brain acts

All actions go through `./yt` in the repo root, or through the `ytstack` MCP server (56 tools). OpenClaw agents read this file to know what they can call.

## Daily brain commands

| Command | What it does |
| --- | --- |
| `./yt swarm run [--weekly] [--shorts N] [--long N] [--build]` | Coordinator + 5 workers: @RetentionDoctor and @GapHunter in parallel, then @LongFormStudio and @ShortsFactory in parallel, then @ChannelArchitect. Writes `RETENTION_RULES.md`, `channel/TOPIC_QUEUE.json`, packs and `publish-checklist.md` under `out/swarm/<date>/`. `--build` builds one animation Short and gates it. Never uploads |
| `./yt swarm agents` / `./yt swarm status` | List worker roles (`openclaw/agents/*.md`) / show queue and last run |
| `./yt learn --days 7` | Diagnostic loop (@RetentionDoctor core). Reads retention/analytics exports if present, appends evidence-based rules to `MEMORY.md` and `channel/lessons.md`, lists the next unbuilt briefs, writes `out/adi/learning-report.md` |
| `./yt learn --retention file.csv --transcript file.srt --duration 34` | Analyse a YouTube Studio audience-retention export (Short: add `--hook-seconds 3`) |
| `./yt learn --analytics file.json` | Read CTR/views/average-view data and flag weak titles |
| `./yt adi calendar --weeks 1` | Next 6 slots (film, talking-head, animation, film, talking-head, long). A different service each day |
| `./yt adi brief <id>` | Full brief: hook, title, thumb, keywords, beats, description with UTM link |
| `./yt adi shootlist --service <slug>` | On-site shot list and on-camera questions |
| `./yt adi make <slug-animation>` | Build a branded animated Short with free local tools. Stops before upload |
| `./yt gate <project>` | Quality gate. PASS is required before any approval or upload |
| `./yt adi check` | Re-score all 65 briefs (hook 55+, title 70+) |
| `./yt adi export` | Write `out/adi/{briefs.json,keywords.csv,calendar.md}` |
| `./yt analytics --days 28` | Channel and per-video analytics (needs Google sign-in) |
| `./yt connect --url-only` / `./yt connect --manual` | Google OAuth sign-in (owner does the consent click) |
| `./yt approve <project>` / `./yt upload <project> --privacy private` | Owner-approved release steps |
| `./yt codex exec "<task>"` | Codex agent through OpenRouter (needs `OPENROUTER_API_KEY`) |
| `./yt mcp` | Start the 56-tool MCP server (`ytstack`) |

## Swarm worker files (also usable as OpenClaw or Codex agent instructions)

- `openclaw/agents/coordinator.md` — @Coordinator: directs the five workers, enforces quota and approval rules.
- `openclaw/agents/gaphunter.md` — @GapHunter: reads `data/competitors.json` and `data/comments.json` (real data only) plus the 65 briefs; writes `channel/TOPIC_QUEUE.json`.
- `openclaw/agents/retentiondoctor.md` — @RetentionDoctor: runs `./yt learn`, writes `RETENTION_RULES.md` from plan + memory rules only.
- `openclaw/agents/longformstudio.md` — @LongFormStudio: long-form packs from the queue.
- `openclaw/agents/shortsfactory.md` — @ShortsFactory: Short packs; `--build` builds one animation.
- `openclaw/agents/channelarchitect.md` — @ChannelArchitect: publish checklist, playlists, follow-up checks. Never acts without the owner's yes.

## Data files

- `SOUL.md` — who the brain is, truth rules, volume limits, daily loop.
- `MEMORY.md` — persistent memory and learned rules.
- `RETENTION_RULES.md` — binding rules for writers and editors, rebuilt by @RetentionDoctor.
- `channel/TOPIC_QUEUE.json` — ranked queue of unbuilt briefs and matched real leads, rebuilt by @GapHunter.
- `TOOLS.md` — this file.
- `channel/plan.json` — enforceable rules (gate thresholds, cadence, approval, truth rules).
- `channel/adi-services.json` — 13 services, keywords, briefs, shot lists, animation scripts.
- `channel/lessons.md` — weekly learning log.
- `PERFORMANCE_LOG.json` — one row per produced video.
- `STRATEGY.md` — the strategy in full.
- `skills/channel-operator/SKILL.md` — the operating playbook.

## Borrowed skills (read-only reference in `vendor/brain/`)

- `vendor/brain/youtube-agent-pro/skills/yt-retention/` — MIT. Retention CSV reader with transcript alignment. `./yt learn` uses the same hook/cliff/slide method, ported to Node.
- `vendor/brain/youtube-agent-pro/skills/yt-analytics/`, `yt-audit`, `yt-funnel` — MIT. Analytics and funnel workflows.
- `vendor/brain/youtube-research-skills/skills/` — MIT. Outlier, comment mining, title formulas, trend report. Needs a TubeLab account for live data.
- `vendor/brain/ytstudio-cli/skills/ytstudio/` — MIT. Bulk metadata edits, playlists, comments through `ytstudio` CLI.
- `vendor/brain/openclaw-youtube-pipeline/` — MIT. OpenClaw multi-agent stage pattern (scout → scripter → metadata → publisher).
- `vendor/brain/youtube-channel-manager/` — MIT. Docker dashboard for multi-channel metrics (not installed).
- `khaoss85/youtube-autopilot` — studied only, no licence file, so no code copied. Its idea (multi-agent editorial loop → KPI feedback → next plan) is what `./yt learn` implements on top of our own stack.

## MCP tools (same as `./yt tools`)

56 tools in five groups: studio (12), retention (6), Aya (11), YouTube channel (15), Google Workspace (12). Use the MCP server in agents; use `./yt` in scheduled scripts.

Useful for workers:

- @GapHunter: `yt_find_viral_outliers`, `get_video_comments`, Aya `list_opportunities`; research skills in `vendor/brain/youtube-research-skills/skills/` (`comment-mining`, `video-ideation`, `trend-report`, `title-formulas`).
- @RetentionDoctor: `yt_analyze_retention`, `get_top_videos_analytics`, `get_all_videos`, Aya `check_retention`.
- @LongFormStudio / @ShortsFactory: `./yt adi brief`, `./yt adi make`, `./yt gate`, Aya `propose_shorts`.
- @ChannelArchitect: `get_channel_overview`, `get_traffic_sources`, `add_video_to_playlist`, `set_video_thumbnail`, `get_video_comments`; `ytstudio` CLI in `vendor/brain/ytstudio-cli` for bulk metadata edits, playlists and comment moderation (preview first).
- Optional dashboard: `vendor/brain/youtube-channel-manager` (Docker, not installed).

All live tools need Google sign-in (`./yt connect`) or their own account (TubeLab for the research skills, `ytstudio` login). If not connected, the worker says so and asks for a real export. Never guesses.

## What not to call

- `./yt today` (offline comedy writer) — wrong niche.
- Any publish, comment, email or channel-setting change without the owner's yes (unless the owner enabled auto-public in `channel/plan.json` and `YT_ALLOW_AUTO_PUBLIC=yes`).
