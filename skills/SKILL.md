# ytstack skill router

One library for four open-source YouTube stacks, now running the **ADI Communications** content engine. Read this first, then open the one skill that fits the job. Every playbook uses the same one-command CLI (`./yt ...`) and the same 56-tool MCP server (`mcp/server.mjs`).

## Pick a route

| You want to... | Use | Open |
| --- | --- | --- |
| Make ADI Communications content (all 13 services) | ADI content engine | `./yt adi services`, `./yt adi briefs`, `./yt adi calendar`, `./yt adi keywords`; data: `channel/adi-services.json`; read `STRATEGY.md` and `skills/channel-operator/SKILL.md` |
| Run the full channel strategy and daily loop | Strategy + operator skill | Read `STRATEGY.md`, `channel/plan.json`, `channel/lessons.md`; skill: `channel-operator` |
| Make an ADI animated explainer Short | ADI engine + studio | `./yt adi make <slug-animation>` then `./yt gate <project>` |
| Make a generic faceless video from a topic, with no API keys | Python studio | `./yt today --format short` or `./yt today --format long`; skill: `today` |
| Check a build before the user approves or uploads it | Quality gate | `./yt gate <project>`; fixes blockers and prints the human checklist |
| Get scored video ideas for a niche | Python studio | `./yt ideas -n 10 --hint "niche"`; skill: `yt-ideas` |
| Write a stronger opening hook | Retention pack | `./yt hook "line"` or skill `yt-script` |
| Check a title and thumbnail as one pair | Retention pack | `./yt title-lint --title "..." --thumb "..."` or skill `yt-package` |
| Find where viewers left a video | Retention pack | Export Studio retention CSV, then `./yt retention file.csv --transcript file.srt`; skill `yt-retention` |
| Cut filler and dead air from a transcript | Retention pack | `./yt deadair transcript.srt`; skill `yt-edit` |
| Make valid chapters or Shorts from a long video | Retention pack | `./yt chapters transcript.srt`; skill `yt-chapters` or `yt-shorts` |
| See which niche videos beat their own channel | Retention pack | Collect `collected.json`, then `./yt swipe collected.json --min 2.0`; skill `yt-viral` |
| Turn a GitHub repo, blog or article into a video | Aya (Node studio) | `./yt aya create --from-url <url> --short`; skill `youtube-automation-agent` |
| Render a quick text storyboard offline | Aya (Node studio) | `./yt aya storyboard shots.txt --vertical`; skill `youtube-automation-agent` |
| Read real channel analytics and fix SEO | YouTube channel MCP | MCP tools `get_channel_overview`, `get_top_videos_analytics`, `get_traffic_sources`, `update_video_seo`; skill `youtube-marketing` |
| Diagnose why a video is not ranking | YouTube channel MCP + marketing skills | `get_top_videos_analytics`, `get_traffic_sources`, then `/youtube-analyze`; skill `youtube-marketing` |
| Plan a 30/60/90-day channel strategy | Marketing skills | `youtube-marketing/sub-skills/youtube-strategy` and `youtube-calendar` |
| Publish a companion Google post for double ranking | Marketing skills + Google Docs | `youtube-marketing/sub-skills/youtube-wp-post`; adapt to `docs_create`; add `VideoObject` schema when you publish on the web |
| Publish or schedule a finished studio video | Python studio + YouTube OAuth | `./yt approve <project>` then `./yt upload <project> --privacy private`; public/scheduled needs `--yes-public` |
| Send a report or schedule a publishing reminder | Google Workspace MCP | `gmail_send` (confirm first), `calendar_create`, `sheets_append`, `drive_upload` |
| Run every day without being asked | Python studio autopilot | `./yt autopilot on --time 10:00 --tz America/New_York`; keep the machine on |

## Safety rules

1. **Nothing is public by default.** Studio uploads are private. Public or scheduled publishing needs the explicit `--yes-public` flag or `confirmPublic: true` after the user agrees.
2. **Email needs confirmation.** `gmail_send` refuses to send unless `confirm: true` is set after the user approves recipient, subject and body.
3. **Paid providers need cost approval.** The free providers are default. A paid model run pauses for `approve-cost` before spending.
4. **No guarantee of rankings or views.** These tools apply evidence-based practice. YouTube and Google decide rankings. Never promise virality or monetization.
5. **Respect platform rules.** YouTube requires disclosure of realistic synthetic media. Do not mass-produce repetitive content or copy other creators. Use content you have rights to.

## Library map

- `channel-operator/` — the ADI Communications content plan and daily/weekly loop (see `STRATEGY.md`, `channel/plan.json`, `channel/adi-services.json`).
- `youtube-automation-agent/` — Aya stack playbook: recipes, source-to-video, storyboards, review packs, run receipts.
- `yt-*/` — 20 playbooks from the Python studio. This includes the original 11-skill retention pack (`yt-script`, `yt-package`, `yt-retention`, `yt-edit`, `yt-chapters`, `yt-shorts`, `yt-viral`, `yt-plan`, `yt-seo`, `yt-comment`, `yt-audit`) and 9 production playbooks (`yt-ideas`, `yt-characters`, `yt-generate`, `yt-voice`, `yt-thumbnail`, `yt-upload`, `yt-schedule`, `yt-analytics`, `yt-today`).
- `youtube-marketing/` — 21 strategy, SEO, analytics and growth commands plus references and channel templates from the marketing MCP repo.

## One agent, one server

Give any MCP-capable agent this config (use the absolute path to this folder):

```json
{
  "mcpServers": {
    "ytstack": {
      "command": "node",
      "args": ["/absolute/path/to/mcp/server.mjs"]
    }
  }
}
```

The server exposes 56 tools in five groups: 12 studio, 6 retention, 11 Aya, 15 YouTube channel, 12 Google Workspace. Start with `./yt tools` to see them, and `./yt connect` to give the YouTube and Workspace tools a token.

## ADI self-learning brain

The brain is a coordinator plus five workers: @RetentionDoctor, @GapHunter, @LongFormStudio, @ShortsFactory and @ChannelArchitect. Run them with `./yt swarm run`; role files are in `openclaw/agents/`. Read `SOUL.md`, `MEMORY.md`, `TOOLS.md` and `RETENTION_RULES.md` before producing ADI content. The loop is: pick a brief from `channel/adi-services.json` → build → `./yt gate <project>` → owner approval → publish → 48-hour and 7-day checks in `PERFORMANCE_LOG.json` → `./yt learn` → new rules in `MEMORY.md` and `channel/lessons.md` → next brief.

- Retention: `./yt learn --retention <studio.csv> [--transcript <file.srt>] [--duration 34] [--hook-seconds 3]`. Opening leak (first 3s for Shorts, 30s for long), cliffs of 8% or more in 10s (with the spoken line), steady slide. A drop is a place to inspect, not proof of cause.
- Analytics: `./yt learn --analytics <file.json>` with a `videos` array of `{title, ctr, avg_view_pct, views}`. Flags titles under 80% of median CTR and top performers.
- Never invent analytics numbers. With no export, `./yt learn` says so and only lists the next unbuilt briefs.
- Extra reference skills (read-only, MIT) live in `vendor/brain/`: `youtube-agent-pro/skills/yt-retention` and `yt-analytics`, `youtube-research-skills/skills/*` (outliers, comment mining, title formulas), `ytstudio-cli/skills/ytstudio`, `openclaw-youtube-pipeline` (stage pattern), `youtube-channel-manager`.
- Cloud: `.github/workflows/yt-brain.yml` runs the loop daily. `openclaw/README.md` covers Oracle Cloud Always Free + OpenClaw. Public release stays with the owner unless both `approval.auto_public` and `YT_ALLOW_AUTO_PUBLIC=yes` are set.
