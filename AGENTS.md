# Agent rules for this workspace (ytstack)

You are working in ytstack: four open-source YouTube automation projects under
one command (`./yt`) and one MCP server (`ytstack`, 56 tools).

## Start here

0. For the merged ADI Communications Media Studio plan (darkzOGx core + rea-video, MoneyPrinterTurbo, openshorts, VideoLingo, SEO and data skills), read `docs/ADI-MEDIA-STUDIO.md` and `channel/workers.json`. `CLAUDE.md` points here too. Extra workers are cloned by `bash tools/bootstrap-workers.sh`.
1. Read `STRATEGY.md`, `channel/plan.json`, `channel/adi-services.json`, `channel/lessons.md` and `skills/channel-operator/SKILL.md`. That is the ADI Communications content plan and the daily loop.
2. Read `skills/SKILL.md` (the skill router), then the skill files it points to.
3. Use `./yt ...` for actions. `./yt help` lists every command. `./yt tools` lists
   all MCP tools. The `ytstack` MCP server exposes the same tools.
4. Keep generated work in `out/` or `vendor/studio/projects/`. Do not edit
   vendored code under `vendor/` unless the user asks.
5. Every build must pass `./yt gate <project>` before the user approves or
   uploads it. Fix blockers first, then ask the user to watch it.
6. Every ADI Studio app release must be on GitHub Releases with
   `ADI-Studio-win64.zip` attached, so the owner or anyone can download it.
   A change to `desktop/APP_VERSION` or a `v*` tag runs
   `.github/workflows/release-app.yml`, which builds the zip and publishes the
   release. If you publish without the workflow, use the
   GitHub release tools or `GITHUB_TOKEN` to attach the zip yourself. Never
   call a build a release until the zip is on the Releases page.

## Guardrails

- Never upload a video as public, schedule a public publish, post a comment,
  send an email, or change channel settings without explicit approval from the
  user for that exact action. Private uploads also need the user's OK.
- Ask before any action that spends money or uses a paid provider key.
- Never print, copy, commit or send secrets. Keys live in environment variables
  or the ignored secret files (`vendor/aya/data/secrets/`, `.env`).
- Do not claim a video, upload, analytics number or test passed unless you saw
  the result. Say clearly what you did not check.
- Prefer the free local pipeline (`./yt adi ...`, `./yt hook`, `./yt title-lint`) unless the user asks for paid providers. Do not use the studio's offline comedy writer (`./yt today` without a model key) for ADI videos; it writes cartoon comedy, not ADI content. Use `./yt adi make <animation-id>` for explainers.
- Follow YouTube policies: no misleading metadata, no reused content you do not have rights to, and disclose realistic synthetic media where required.
- Every video must be about an ADI Communications service and point to that service page on adicommunications.co.uk. Only state prices, certifications, warranties and review scores that are on the site today. Never invent a customer story, statistic or review.
- Get the customer's OK before filming people, house numbers or screens. Never show keys, alarm codes, Wi-Fi passwords or personal data.

## Useful commands

- Status: `./yt status`, `./yt doctor`, `./yt google status`
- ADI services and keywords: `./yt adi services`, `./yt adi keywords [--service s]`
- ADI briefs and calendar: `./yt adi briefs`, `./yt adi brief <id>`, `./yt adi calendar --weeks 4`
- ADI film shot list: `./yt adi shootlist --service <slug>`
- Build an ADI animated Short (stops before upload): `./yt adi make <animation-id>`
- Re-score every ADI hook and title: `./yt adi check`
- Daily swarm loop: `./yt swarm run` (coordinator + @RetentionDoctor, @GapHunter, @LongFormStudio, @ShortsFactory, @ChannelArchitect). Draft only; writes `RETENTION_RULES.md`, `channel/TOPIC_QUEUE.json`, packs and checklist in `out/swarm/<date>/`. Roles: `openclaw/agents/*.md`. `./yt swarm agents | status`.
- Daily brain loop (uses real exports only, never invents numbers): `./yt learn --days 7`, `./yt learn --retention file.csv --transcript file.srt --duration 34`, `./yt learn --analytics file.json`
- Brain files: `SOUL.md` (identity, truth rules, volume limits), `MEMORY.md` (learned rules), `TOOLS.md` (commands), `PERFORMANCE_LOG.json` (one row per video), `openclaw/README.md` (cloud setup)
- Never use `./yt today` for ADI content. Never publish, comment, send email or change channel settings without the owner's yes, unless `channel/plan.json` has `approval.auto_public: true` AND `YT_ALLOW_AUTO_PUBLIC=yes`
- Score: `./yt hook "opening line"`, `./yt title-lint --title "..." --thumb "..."`
- Quality gate: `./yt gate <project>` (hook 55+, title 70+, video shape, human checklist)
- List projects: `./yt projects`, `./yt show <project>`
- Panel: `./yt ui` (http://localhost:8787)
- Google sign-in: `./yt connect --url-only`, then `./yt connect --manual`
