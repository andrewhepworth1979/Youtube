# ADI Communications — self-learning YouTube brain

This repo holds the brain for the ADI Communications YouTube channel (adicommunications.co.uk): CCTV, Starlink, alarms, aerials, cabling and home tech fitted across Yorkshire and the North of England.

## The team: coordinator + five workers

The brain is a coordinator that directs five workers with separate jobs. Rule files: `openclaw/agents/*.md`. Run all five locally with `./yt swarm run` (draft only, never uploads).

| Worker | Job | Output |
| --- | --- | --- |
| @Coordinator | Plans the day, enforces quota and approval rules, reports to the owner | `out/swarm/<date>/report.md` |
| @RetentionDoctor | Reads real retention and CTR data, writes binding rules | `RETENTION_RULES.md`, `MEMORY.md`, `channel/lessons.md` |
| @GapHunter | Finds gaps from ADI briefs + real competitor/comment exports | `channel/TOPIC_QUEUE.json` |
| @LongFormStudio | Writes long-guide packs from the queue | `out/swarm/<date>/long-*.md` |
| @ShortsFactory | Writes Short packs; `--build` makes one animation Short and gates it | `out/swarm/<date>/short-*.md` |
| @ChannelArchitect | Publish checklist, playlists, follow-up checks | `out/swarm/<date>/publish-checklist.md` |

Order: @RetentionDoctor and @GapHunter run in parallel, then @LongFormStudio and @ShortsFactory in parallel, then @ChannelArchitect. The coordinator reads the report and asks the owner for any yes.

## Download ADI Studio (Windows)

Get the latest app at https://github.com/andrewhepworth1979/Youtube/releases. Unzip it, run `ADI Studio.exe`, or `Start ADI Studio.bat` if Windows blocks the exe. New versions are published on the same page.

## Read next

1. **`SOUL.md`** — truth rules, safe daily volume and API quota limits, daily loop, approval rules, hard stops.
2. **`openclaw/agents/coordinator.md`** and the five worker role files in `openclaw/agents/`.
3. **`MEMORY.md`** — persistent memory. `./yt learn` appends evidence-based rules from real data only.
4. **`RETENTION_RULES.md`** — binding rules for every writer and editor, rebuilt by @RetentionDoctor.
5. **`TOOLS.md`** — commands and the 56 MCP tools.
6. **`channel/plan.json`** — enforceable numbers (hook 55+, strong 72+, title 70+, approval, truth rules).
7. **`openclaw/README.md`** — run it 24/7 free on an Oracle Cloud Always Free ARM VM with OpenClaw.
8. **`.github/workflows/yt-brain.yml`** — daily cloud run at 08:05 UTC (00:05 Pacific) with no server.

## Coverage: service area, all UK counties, worldwide

- ADI fits across Yorkshire, Lancashire, Greater Manchester, Cheshire, Humberside, Lincolnshire, Nottinghamshire and Teesside. A title that offers ADI's fitting service uses a service-area town or county only.
- `channel/adi-services.json` lists all 108 UK counties and council areas (England, Wales, Scotland, Northern Ireland) for keyword research and UK-wide informational guides only. No local claim outside the service area.
- Camera, satellite, alarm, cabling and Wi-Fi explainers that are not about an ADI visit go worldwide: leave the location out of the title and use the `worldwide_keywords` in each service. The description still says where ADI fits.
- Every service has real installer `field_notes` (practical checks to confirm with Gary, never invented statistics) and `worldwide_keywords`. Run `./yt adi coverage` to see the rules.
- `channel/tech-watch.json` tracks upcoming Wi-Fi 8, Starlink hardware, Ajax devices, AI cameras, video doorbells, Freesat/satellite and phone changes. @GapHunter adds an item to the queue only when it is verified with an official source link and evidence. The rest stay on the check list.

## Real data only

- @GapHunter reads `data/competitors.json` and `data/comments.json` if present. Items need a proof link. Only 3x outliers from the last 14 days are kept. With no files it says so and queues the ADI briefs in calendar order. Never invents data.
- @RetentionDoctor runs `./yt learn` on YouTube Studio retention CSV files and/or analytics JSON. With no export it adds no rule.
- Auto-public is off. Public release needs the owner's yes unless both `channel/plan.json` → `approval.auto_public` is true and `YT_ALLOW_AUTO_PUBLIC=yes` is set. Comments, email and channel changes always need a specific yes.

## Safe volume (not 60 uploads a day)

YouTube's inauthentic content policy (15 July 2025) bars mass-produced, repetitive content. API quota is 10,000 units a day (~1,600 per upload) and new channels have lower daily caps until Advanced Features are unlocked. The plan: 1 Short a day plus 2–3 long guides a week at the start, scaling to at most 3 Shorts + 1 long a day with owner approval. Never more than 5 uploads a day without written owner approval.

## Other tools from the cloned GitHub repos

- Research skills (`vendor/brain/youtube-research-skills`, MIT): outlier detection, comment mining, title formulas. Need TubeLab for live data.
- `youtube-agent-pro` (MIT): 24 skills and 5 subagent roles; `yt-retention` is ported into `./yt learn`.
- `ytstudio` CLI (`vendor/brain/ytstudio-cli`, MIT): bulk metadata edits, playlists, comment moderation. Preview first; `--execute` only with the owner's yes.
- `youtube-channel-manager` (MIT): optional Docker dashboard. Not installed.
- `rafaelgreca/multiagent-youtube` (MIT): LangGraph Shorts pipeline; needs paid keys, reference only.
- Agent hosts: Hive (Apache 2.0), Ruflo, OpenFuse (CopilotKit's OpenMuse, renamed 13 Nov 2026, MIT, needs a CopilotKit key), diggerhq/openmuse (OpenComputer, paid). Optional; not needed for this setup.

## Repo status

This repo carries the brain pack and the ADI production engine: rules, memory, `bin/yt.mjs` and the other `bin/` tools, the `channel/` data, the skill library in `skills/`, the panel in `ui/`, the MCP server in `mcp/`, `codex/`, `tools/`, the Windows app launcher in `desktop/`, the rebrand patch in `patches/` and the workflows in `.github/workflows/`.

Fresh clone setup:

```bash
git clone https://github.com/andrewhepworth1979/Youtube.git
cd Youtube
bash tools/bootstrap-vendor.sh   # clones vendor/ repos and applies the ADI Studio rebrand patch
npm install
./yt help
```

`vendor/` is not stored in the repo; `tools/bootstrap-vendor.sh` restores it at the pinned commits. The Windows app download is on the Releases page. `khaoss85/youtube-autopilot` was studied for ideas only; it has no licence file, so no code was copied.
