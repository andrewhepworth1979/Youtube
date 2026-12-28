# Run the ADI brain 24/7 for free: Oracle Cloud + OpenClaw

This folder holds the cloud setup. The brain's personality and rules live in the repo root:

- `SOUL.md` — who the brain is, truth rules, safe volume limits, daily and weekly loop.
- `MEMORY.md` — persistent memory. `./yt learn` adds evidence-based rules here.
- `TOOLS.md` — every command the brain may run.
- `channel/plan.json` — enforceable numbers (gate 55/72/70, approval, truth rules).

OpenClaw runs the agent and gives you a chat dashboard on your phone. The OS cron runs the daily learning loop even when OpenClaw is idle. GitHub Actions (`.github/workflows/yt-brain.yml`) is a second, PC-free option that needs no server.

## Cost and limits (honest notes)

- Oracle Cloud **Always Free** includes Arm Ampere A1 capacity (up to 4 OCPUs and 24 GB RAM in total across Always Free resources). Free tier capacity is often full; if you see "Out of host capacity", try another availability domain or a later time. Oracle asks for a card to verify identity; Always Free resources are not charged, but do not upgrade to Pay As You Go by mistake.
- OpenClaw is free and open source (MIT). It needs a model provider key (for example OpenRouter). Free models exist but are slower and rate-limited.
- Google sign-in on a server: run `./yt connect --url-only` on the VM, open the printed link in your own browser, approve, then give the code to `./yt connect --manual` on the VM. Never send your Google password to anyone.
- GitHub secrets: save keys in GitHub → repo → Settings → Secrets and variables → Actions (not in files). For the VM, keys go in `/opt/ytstack/.env` with `chmod 600 .env`.

## Step 1 — Create the free VM (about 10 minutes, you do this)

1. Sign in at https://cloud.oracle.com and open **Compute → Instances → Create instance**.
2. Name: `adi-brain`. Image: **Ubuntu 24.04** (or 22.04).
3. Shape: **Ampere → VM.Standard.A1.Flex**, 2 OCPUs and 12 GB RAM (or 4/24 if offered). This stays in Always Free.
4. Networking: keep the default VCN. Do **not** open ports 80/443/18789 to the world.
5. Add your SSH public key (or let Oracle generate a key pair and download the private key).
6. Create. Note the public IP address. Connect: `ssh -i <key> ubuntu@<public-ip>`.

If the shape is unavailable: try another Availability Domain or a different home region. A small x86 Micro VM (1 OCPU, 1 GB RAM) can run the cron loop, but OpenClaw is tight on 1 GB. Another option: run it on an old PC or Raspberry Pi at home and use GitHub Actions for the daily loop.

## Step 2 — Install the stack on the VM

```bash
sudo apt-get update
sudo apt-get install -y git curl ffmpeg python3-venv python3-pip

# Node 24 (OpenClaw needs Node 22+)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs

# Get the repo
sudo mkdir -p /opt && sudo chown "$USER" /opt
git clone https://github.com/andrewhepworth1979/Youtube.git /opt/ytstack
cd /opt/ytstack

# Vendor repos, npm deps, Python studio, doctor
bash tools/setup.sh
```

## Step 3 — Install OpenClaw and pair your phone

```bash
curl -fsSL https://openclaw.ai/install.sh | bash
# or: npm install -g openclaw@latest --allow-scripts=openclaw

openclaw --version
openclaw onboard --install-daemon
```

`openclaw onboard` walks through choosing a model provider (put the key in when asked) and connecting a chat channel such as Telegram or WhatsApp. Then:

```bash
openclaw gateway status
openclaw dashboard
```

Open the dashboard link it prints, or message the bot from your paired chat app. Do not expose the dashboard to the public internet.

### Give OpenClaw the ADI brain

Copy the workspace files into the workspace folder OpenClaw uses (the onboarding output names it; usually `~/.openclaw/workspace`):

```bash
W=~/.openclaw/workspace
mkdir -p "$W"
cp /opt/ytstack/SOUL.md /opt/ytstack/MEMORY.md /opt/ytstack/TOOLS.md "$W/"
ln -sfn /opt/ytstack/channel "$W/channel"
ln -sfn /opt/ytstack/skills "$W/skills"

# Keep the two MEMORY files in step
crontab -l 2>/dev/null > /tmp/oldcron || true
cat >> /tmp/oldcron <<'EOF'
*/5 * * * * cp /opt/ytstack/MEMORY.md ~/.openclaw/workspace/MEMORY.md 2>/dev/null
EOF
crontab /tmp/oldcron
```

Then message the bot: *"Read SOUL.md, MEMORY.md, TOOLS.md and openclaw/agents/coordinator.md. Run the ADI daily loop and show me the report."*

### The coordinator and five workers

The brain is a coordinator plus five workers. Their role files are in `openclaw/agents/`: `coordinator.md`, `gaphunter.md`, `retentiondoctor.md`, `longformstudio.md`, `shortsfactory.md`, `channelarchitect.md`.

Two ways to run it:

1. **One command (works everywhere):** `./yt swarm run` runs all five roles as real local jobs in stages: @RetentionDoctor and @GapHunter in parallel, then @LongFormStudio and @ShortsFactory in parallel, then @ChannelArchitect. It writes `RETENTION_RULES.md`, `channel/TOPIC_QUEUE.json`, packs and a checklist under `out/swarm/<date>/`. Nothing is uploaded or posted.
2. **Separate OpenClaw agents:** in OpenClaw, create one agent per role (the Agents page or config), and set each agent's instructions to the text of its file in `/opt/ytstack/openclaw/agents/`. Keep the coordinator as your main chat agent. Tell it to spawn at most 5 workers at once on the free VM. Each worker gets one job and reports back; the coordinator checks the report and asks you before anything public.

OpenClaw's own scheduler can call the same loop, but the OS cron below is the reliable clock.

## Step 4 — Keys on the VM

```bash
cd /opt/ytstack
cat > .env <<'EOF'
OPENROUTER_API_KEY=
# Optional paid upgrades:
# GEMINI_API_KEY=
# ANTHROPIC_API_KEY=
EOF
chmod 600 .env
```

Google YouTube access (owner does the consent click):

```bash
cd /opt/ytstack
./yt connect --url-only     # prints a Google link (needs YT_CLIENT_SECRET_JSON or Google OAuth client first)
# approve in your own browser, copy the code
./yt connect --manual "<code>"
./yt doctor
```

Save a real data export for the learning loop (optional but this is where real learning comes from):

```bash
mkdir -p /opt/ytstack/data/retention /opt/ytstack/data/analytics
# copy a YouTube Studio audience-retention CSV to data/retention/
# copy an analytics JSON to data/analytics/
./yt learn --days 7
```

## Step 5 — Start the daily clock

```bash
cd /opt/ytstack
mkdir -p logs
crontab openclaw/cron/yt-brain.cron
crontab -l
./yt learn --days 7          # test now
./yt adi check               # briefs still pass
./yt gate 20261227-110233-fbea
```

## What runs when

| Time (UTC) | What | Where |
| --- | --- | --- |
| Daily 08:05 | `./yt swarm run` — @RetentionDoctor + @GapHunter, then @LongFormStudio + @ShortsFactory, then @ChannelArchitect. Writes rules, topic queue, packs and checklist | VM cron, or GitHub Actions `yt-brain.yml` |
| Monday 08:30 | Weekly review (`./yt swarm run --weekly`) | VM cron / workflow |
| Anytime | Chat with the brain, ask for a brief, shot list or build | OpenClaw dashboard / paired chat |
| Owner decides | Public release of a gated video | `./yt approve` + `./yt upload`, or enable auto-public in `channel/plan.json` **and** set `YT_ALLOW_AUTO_PUBLIC=yes` |

## Other tools from the cloned GitHub repos

- **Research skills** (`vendor/brain/youtube-research-skills`, MIT): outlier detection, comment mining, title formulas. They need a TubeLab MCP account for live data. Without it, collect real items with `yt_find_viral_outliers` or the YouTube channel tools, then save `data/competitors.json` and `data/comments.json` for @GapHunter.
- **youtube-agent-pro** (`vendor/brain/youtube-agent-pro`, MIT): 24 creator skills and 5 subagent roles (analyst, editor, packager, producer, strategist); `yt-retention` is already ported into `./yt learn`.
- **ytstudio CLI** (`vendor/brain/ytstudio-cli`, MIT): bulk metadata edits, playlists, comment moderation and analytics from the terminal. Preview commands first; add `--execute` only with the owner's yes.
- **youtube-channel-manager** (`vendor/brain/youtube-channel-manager`, MIT): optional Docker dashboard with a 365-day cadence heatmap. Not installed.
- **rafaelgreca/multiagent-youtube** (MIT): LangGraph Shorts pipeline with ElevenLabs and OpenAI. Reference only; it needs paid keys, so it is not used.
- **Agent hosts** (all optional): Hive (Apache 2.0) and Ruflo run parallel worker swarms. CopilotKit's OpenMuse is now **OpenFuse** (renamed 13 Nov 2026, MIT) and needs a CopilotKit Intelligence key. diggerhq/openmuse runs on OpenComputer, which is a paid service. None is needed for this setup: the five roles here run with `./yt swarm run` on the free VM or GitHub Actions.

## Coverage and tech watch

- `./yt adi coverage` prints the service area, the 41 service-area towns, all 108 UK counties and the worldwide rule.
- A title that offers ADI's fitting service uses a service-area town or county only. Other UK counties are for UK-wide guides with no local claim. Camera, satellite, alarm, cabling and Wi-Fi explainers go worldwide: leave the location out of the title.
- `channel/tech-watch.json` is the release watch list. @GapHunter adds an item to the topic queue only when it has `verified: true`, an official `source_url` and `evidence`. Unverified items stay in `tech_watch_needs_check` for a human to check. Never announce a release date or spec from a rumour.

About the pasted `~/swarm.py`: this project does not use it. It puts an API key in the file, loops every 24 minutes up to 60 uploads a day, and auto-publishes to a live channel. Those three things are unsafe. The safe equivalent is `./yt swarm run` plus the cron in this folder: same five roles, draft only, keys in `.env`, and the owner approves each release.

## Safe volume (not 60 uploads a day)

The pasted prompt asked for up to 60 uploads a day. This setup does not do that, for three reasons:

1. YouTube's inauthentic content policy (15 July 2025) bars mass-produced, repetitive content. A channel that posts 60 templated videos a day is a strike risk, not growth.
2. API quota: 10,000 units a day, about 1,600 per upload; daily cap 100 uploads, and new channels are limited lower until phone and video verification unlock Advanced Features.
3. ADI's edge is Gary's real work and honest prices. That cannot be mass-produced.

Safe plan in `SOUL.md`: 1 Short a day and 2–3 long guides a week at the start, scaling to at most 3 Shorts + 1 long a day once the gate passes consistently and each video has an original angle. Public release stays under your control until you turn on auto-public.

## If something breaks

- `./yt doctor` shows what is missing.
- Cron log: `tail -50 /opt/ytstack/logs/learn.log`.
- OpenClaw: `openclaw gateway status`, then `openclaw dashboard`.
- Never paste keys or tokens into chat. Use `.env` on the VM or GitHub Secrets.
