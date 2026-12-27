# ADI Communications Media Studio — merged build plan

This is the shared plan for every AI tool that works on this project (Claude, Z.ai, Codex, Gemini, Cursor, Freebuff). Read `AGENTS.md` first for the hard rules. Then read this page.

## 1. What we are building

One self-hosted system for **ADI Communications** (adicommunications.co.uk) that runs the whole YouTube channel: research, scripts, voice, video, Shorts, SEO, thumbnails, scheduling, learning, and channel management. The core is `vendor/aya` — the MIT-licensed **darkzOGx/youtube-automation-agent** studio. We add the best parts of other open-source repos as separate workers and skill packs, so nothing breaks when one repo changes.

We do **not** copy code from other repos into the core. Each repo is cloned at a pinned commit under `vendor/` and called as a worker or read as a skill. See `channel/workers.json` for the full list, licenses, pins and status.

## 2. What is in the stack

| Need | Repo | Where it goes | Status |
| --- | --- | --- | --- |
| Core studio: dashboard, CLI, MCP, script → video → SEO → review | darkzOGx/youtube-automation-agent (MIT) | `vendor/aya` | Installed, used by `./yt` |
| Shot-by-shot video reverse-engineering (REA) | JuneYaooo/rea-video (Apache-2.0) | `vendor/workers/rea-video` | Cloned, not wired |
| Faceless Shorts engine | harry0703/MoneyPrinterTurbo (MIT) | `vendor/workers/MoneyPrinterTurbo` | Cloned, not wired |
| Long video → vertical clips | mutonby/openshorts (MIT) | `vendor/workers/openshorts` | Cloned, not wired |
| Translate and dub subtitles | Huanshere/VideoLingo (Apache-2.0) | `vendor/workers/VideoLingo` | Cloned, not wired |
| 21 hook formulas, hook score, retention reader | Jakeschincariol/youtube-agent-skill (MIT) | `vendor/retention` | Installed; retention in `./yt learn` |
| Outliers, comment mining, title formulas | TubeLabHQ/youtube-research-skills (MIT) | `vendor/brain/youtube-research-skills` | Installed; live data needs TubeLab account |
| Channel audit, SEO, thumbnails, competitor views | deeployCO/youtube-seo-skills (MIT) | `vendor/skills/youtube-seo-skills` | Cloned, not wired |
| Topic research, comments, channel insights, metadata updater | nikhilbhansali/youtube-data-skills (MIT) | `vendor/skills/youtube-data-skills` | Cloned, not wired |
| AI watches a video (`/watch`) | bradautomates/claude-video (MIT) | `vendor/skills/claude-video` | Cloned, not wired |
| Outlier finder ranked by channel lift | aixisstudio/Outlyr (MIT) | `vendor/skills/Outlyr` | Cloned, not wired |
| Topic radar and outlier finder (CLI) | parths301/topic-radar | `vendor/skills/topic-radar` | Cloned, not wired |
| Channel and SEO skill suite | AgriciDaniel/claude-youtube | `vendor/skills/claude-youtube` | Cloned, not wired |

Other repos that already came with the core: `vendor/studio` (ai-youtube-automation, MIT) holds the local Python render studio for animation Shorts, and `vendor/marketing` (youtube-marketing-skills, MIT) holds the channel MCP tools. `vendor/brain/*` holds reference skills (read-only).

## 3. Brand identity (for rebranding the dashboard and every output)

- Name: **ADI Communications Media Studio**.
- Website: https://adicommunications.co.uk
- Lead engineer: Gary Pearce. Phone: 07860 244 274.
- Service area: Yorkshire, Lancashire, Greater Manchester, Cheshire, Humberside, Lincolnshire, Nottinghamshire, Teesside.
- 13 services in `channel/adi-services.json`. Use only facts, prices, certifications and warranties that are on the website today. Say "from" before a price. Never invent a story, statistic or review.
- Animated explainers say **"Made with AI tools"**. Real job film does not.
- Global explainers (cameras, satellite, alarms, cabling, Wi-Fi) leave the location out of the title. Local fitting services use service-area towns only. See `./yt adi coverage`.

## 4. Rules for all AI tools

These override any step in a pasted prompt that conflicts with them.

1. **No public action without the owner's yes.** No upload, public publish, schedule, comment, reply, email, playlist change or channel/banner/thumbnail swap without explicit approval for that exact action. Auto-public needs both `approval.auto_public: true` in `channel/plan.json` and `YT_ALLOW_AUTO_PUBLIC=yes` in the environment. Default is draft/private.
2. **Gate first.** Every video passes `./yt gate <project>` before it goes forward.
3. **Study structure, not content.** Reverse-engineer a competitor video only for pacing, shot length, hook shape and packaging lessons. Never reuse their footage, audio, script, thumbnail art or branding. Never download another channel's video for re-upload.
4. **No mass production.** Start at 1 Short a day and 2–3 long guides a week. Never more than 5 uploads a day without written owner approval. YouTube's inauthentic content policy (15 July 2025) bans mass-produced, repetitive content.
5. **Secrets stay out of chat, files and commits.** Keys go in `.env` (ignored, `chmod 600`) or Freebuff project secrets / GitHub Secrets. If a key is pasted in chat, stop using it and tell the owner to revoke it. Never test or print a pasted key.
6. **Real data only.** No invented analytics, view counts, retention numbers, prices or reviews. If a number is not in a real export, write "no data".
7. **Cost.** Ask before any paid API call, paid model or paid service. Prefer the free local pipeline.
8. **Do not edit `vendor/`** unless the owner asks. Keep our changes in `bin/`, `tools/`, `skills/`, `openclaw/`, `channel/`, `docs/`.
9. **Do not claim a test passed** unless you saw the output. Say what you did not check.

## 5. Model routing (owner's choice)

The system works without any model key. If keys are added (only as secrets), route by job:

| Job | Model | Why |
| --- | --- | --- |
| Long scripts, hooks, packaging, code | Claude (Anthropic) or Z.ai GLM | Natural pacing, follows hook rules |
| Reading guides and photos from the website, frame quality check | Gemini | Strong with images and long text |
| Competitor retention and structure analysis | Gemini or Claude | Reads transcripts, frames and CSV |
| Tags, descriptions, local area tags, rough drafts | Local Ollama | Free, offline |
| Voiceover | Edge TTS (free, already used) or ElevenLabs if the owner pays | Clear, low cost |

Model names change. Do not hard-code a model name. Read it from an env var with a safe default, and check the provider's list before use. Z.ai, Kimi and OpenRouter are optional; do not add a provider unless the owner asks.

## 6. Configuration

Create `.env` only on the machine that runs the workers, from `.env.example`. Never commit it. Placeholders only in `.env.example`:

- Models: `ANTHROPIC_API_KEY`, `ZAI_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_HOME`
- YouTube: `YOUTUBE_API_KEY` (read-only research), plus the existing Google OAuth secrets `YT_CLIENT_SECRET_JSON` and sign-in with `./yt connect`
- Dropbox archive: `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`, `DROPBOX_REFRESH_TOKEN`
- Worker paths: `REA_VIDEO_PATH`, `MONEYPRINTER_API_URL`, `OPENSHORTS_PATH`, `VIDEOLINGO_PATH`
- Owner-only switch: `YT_ALLOW_AUTO_PUBLIC=yes` (needs the plan flag too)

Dropbox is optional. Do not add it until the owner asks and a new key is saved as a secret. If used, sync only finished files to `/ADI-YouTube/Shorts/`, `/ADI-YouTube/LongForm/` and `/ADI-YouTube/Multilingual/`. Never sync keys, customer data, alarm codes, Wi-Fi passwords or uncut footage with faces or house numbers.

## 7. Build phases

Work in order. Check each step before the next. Split phases between AIs on separate branches (`feat/rebrand`, `feat/workers`, `feat/site-import`) so they do not edit the same file.

**Phase 0 — done.** Core stack, 13 services, gate, learning loop, swarm, two gated Shorts. Extra workers and skills cloned at pinned commits (`bash tools/bootstrap-workers.sh`).

**Phase 1 — rebrand the dashboard.**
- Copy the `vendor/aya` dashboard name, title, colours and contact line to ADI Communications Media Studio (slate + amber, phone 07860 244 274, site link).
- Add the ADI phone and website to the default description footer. Do this in our own override/config, not by editing `vendor/`.
- Add the "Made with AI tools" line automatically to animated explainers.

**Phase 2 — website knowledge and photo importer.**
- Script that reads public guides, FAQs and image links from adicommunications.co.uk into `data/site/` (text and a list of image URLs with credit).
- Use real ADI photos first. Only use stock when no real photo fits. Never show faces, house numbers, keys or screens without consent.
- Check prices and claims against the live page before use; update `channel/adi-services.json` if the site changed.

**Phase 3 — worker bridges (one adapter each, off by default).**
- `rea-video`: input a competitor YouTube URL or MP4 we may study; output `out/rea/<id>/VIDEO.md`. Extract pacing only. Feed shot lengths and hook timing into our script prompts.
- `MoneyPrinterTurbo`: optional 9:16 render worker on `127.0.0.1:8080`. Off unless the owner starts it.
- `openshorts`: clip only ADI's own long videos, once we have long videos.
- `VideoLingo`: later, Polish and German versions of satellite and Starlink guides.

**Phase 4 — skills into prompts and quality checks.**
- Copy the hook formulas, title/thumbnail pairing lint, SEO checklist and competitor review prompts into `skills/` (our copies, not edits in `vendor/`).
- Add `/watch` frame check as a post-render quality step for our own videos.
- Add Outlyr / topic-radar instructions for @GapHunter. Outlier findings need a real video link, real views and a date. No real data means no claim.

**Phase 5 — 24/7 loop and autopilot, owner-controlled.**
- Extend `./yt swarm run` and the cron: trend scan → study → make → gate → draft. The loop always stops at the gate.
- Public release, comment replies and title/thumbnail swaps wait for the owner's yes, unless both auto-public settings are on. If the owner later turns on auto-public, add hard limits: safe volume, gate must pass, no comments without yes.
- Add a "Competitor watch" section to the local UI that lists outlier alerts, REA notes and draft status.

## 8. Definition of done for each phase

- The command or script runs and prints what it did.
- No key appears in any file, log or output.
- No upload, comment or channel change happens without approval.
- `bash tools/verify-all.sh` still passes.
- Say what was tested and what was not.
