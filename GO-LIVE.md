# Go live — every step left

The brain, the five workers, the ADI content engine and the 13-service data are built and tested locally. This page lists the few things only you can do (accounts, keys, approvals) and the exact order to do them.

## 1. Security first (do this now)

You pasted live keys in chat on 27 Dec 2026 (two GitHub tokens, OpenAI, Anthropic, Gemini, OpenRouter/Kimi, Dropbox, xAI, Cohere, EdenAI, HuggingFace, WordPress, ProtonVPN and others). Treat every one of them as public. This project did not use or save any of them. Revoke each one at its own dashboard, then make a new one only if you need it. New keys go in Freebuff project secrets or `.env` only.

- [ ] GitHub: https://github.com/settings/tokens → delete both pasted tokens.
- [ ] OpenAI: https://platform.openai.com/api-keys → revoke.
- [ ] Anthropic: https://console.anthropic.com/settings/keys → revoke.
- [ ] Google Gemini: https://aistudio.google.com/app/apikey → delete.
- [ ] OpenRouter: https://openrouter.ai/settings/keys → delete. Kimi key begins `sk-or-`, so it is an OpenRouter key too.
- [ ] Dropbox: https://www.dropbox.com/developers/apps → delete the app or regenerate its secret and tokens.
- [ ] xAI: https://console.x.ai → delete the key.
- [ ] Cohere: https://dashboard.cohere.com/api-keys → revoke.
- [ ] EdenAI: https://app.edenai.run → revoke the API token.
- [ ] HuggingFace: https://huggingface.co/settings/tokens → revoke.
- [ ] WordPress: https://digitalaerialinstallers.co.uk/wp-admin → revoke the theme builder key.
- [ ] ProtonVPN: change the account password.
- [ ] If any key was used for billing, check the bill for charges you do not know.

Do not reuse the pasted `.env` text. It has duplicate Dropbox lines and a broken key name (`OPENROUTER API:`). Copy `.env.example` instead and fill in new keys only.

- [ ] Revoke the GitHub token you pasted in chat: https://github.com/settings/tokens → delete it.
- [ ] Make a new **fine-grained** token: Repository access = **only** `andrewhepworth1979/Youtube`; Permissions → Contents = **Read and write**.
- [ ] Save it in Freebuff: **Settings → Project settings → Secrets → `GITHUB_TOKEN`**. Never paste it in chat or a file.

## 2. Push the rest of the project to GitHub

- [ ] Preview: `bash tools/push-all.sh --dry-run` (shows the files; no token needed).
- [ ] Push: `bash tools/push-all.sh` (runs in the next message after the secret is saved). It adds the engine to the existing repo on `main`.
- [ ] Check: the repo now has `bin/`, `channel/adi-services.json`, `tools/`, `skills/`, `ui/`, `mcp/`, `package.json`. `vendor/` is not pushed; `bash tools/setup.sh` restores it from pinned commits.

## 3. Google Cloud and YouTube (once, your account)

Steps from your pasted guide; do them in your own browser:

- [ ] Google Cloud Console → create a project → enable **YouTube Data API v3** and **YouTube Analytics API**.
- [ ] APIs & Services → OAuth consent screen → User type **External** → complete the form → **Publish app** (Production stops the 7-day token expiry).
- [ ] Credentials → Create credentials → OAuth client ID → **Desktop app** → download the JSON.
- [ ] Save the JSON as the project secret `YT_CLIENT_SECRET_JSON` (or put it at `vendor/aya/data/secrets/client_secret.json` locally). Never paste it in chat.
- [ ] In YouTube Studio → Settings → Channel → Feature eligibility: complete phone verification and video/ID verification (Advanced Features). Without this a new channel has a low daily upload cap.
- [ ] Sign in: `./yt connect --url-only` → open the link in your browser → approve → copy the code → `./yt connect --manual "<code>"` (or save it as the secret `YT_OAUTH_CODE` and run `./yt connect --manual`).
- [ ] Check: `./yt doctor`, then `./yt google status`, then `./yt analytics --days 28`. Real numbers only appear after this works.

## 4. Brain model key (optional, for chat and Codex)

- [ ] Create a free key at https://openrouter.ai/keys and save it as the project secret `OPENROUTER_API_KEY`.
- [ ] Check: `./yt codex exec "Read SOUL.md and MEMORY.md. Run ./yt swarm status and summarise."`
- [ ] The daily learning loop (`./yt learn`, `./yt swarm run`) needs no model key and no Google login.

## 5. Pick where the 24/7 brain runs

**A. GitHub Actions (free, no server).** Push the repo (step 2). On GitHub open Actions → **ADI brain (daily learning loop)** → Run workflow (task `learn`). It runs daily at 08:05 UTC and commits memory, rules and the topic queue back. To learn from real numbers, export a retention CSV into `data/retention/` or an analytics JSON into `data/analytics/` first. To let the workflow upload, add Google secrets there only when you are ready; until then it is draft only.

**B. Oracle Cloud Always Free VM + OpenClaw (always on, phone chat).** Follow `openclaw/README.md` steps 1–5. Summary:
- Create Ubuntu 24.04 Ampere A1 VM (2 OCPU / 12 GB or 4/24 if offered; Always Free). Card is for identity only; do not upgrade to Pay As You Go.
- Install Node 24, git, ffmpeg; clone the repo to `/opt/ytstack`; run `bash tools/setup.sh`, then `bash tools/verify-all.sh`.
- Install OpenClaw: `curl -fsSL https://openclaw.ai/install.sh | bash`; `openclaw onboard --install-daemon`; `openclaw dashboard`. Never open the dashboard or gateway port to the public internet.
- Copy `SOUL.md`, `MEMORY.md`, `TOOLS.md` to the OpenClaw workspace; use the six files in `openclaw/agents/` as worker instructions.
- Put keys only in `/opt/ytstack/.env` (`chmod 600`). Run `./yt connect --url-only` on the VM and approve on your own browser.
- Start the clock: `crontab openclaw/cron/yt-brain.cron` (daily `./yt swarm run`, Monday weekly).

## 6. First week of videos

- [ ] See the plan: `./yt adi calendar --weeks 1`.
- [ ] Build the next animation Short: `./yt swarm run --shorts 1 --build` (or `./yt adi make <animation-id>`), then `./yt gate <project>`.
- [ ] Film/talking-head slots: use the shot list in the pack (`./yt adi shootlist --service <slug>`). Film real ADI jobs with customer consent; never show keys, alarm codes, faces without consent, postcodes or screens.
- [ ] Approve only after you watch it: `./yt approve <project>`, upload private first, then public only when you are happy.
- [ ] Export retention and analytics to `data/` after the first uploads and run `./yt learn --retention data/retention/<file>.csv --duration <seconds>`. The rules will start coming from your real numbers.
- [ ] Auto-public stays **off** until you choose otherwise. To turn it on later you must do both: set `"approval": { "auto_public": true }` in `channel/plan.json` **and** set `YT_ALLOW_AUTO_PUBLIC=yes` on the machine or workflow. Until both are set, every public release waits for your yes.

## 6b. App releases (download link for anyone)

Every new ADI Studio build goes on GitHub Releases with the zip attached.

- [ ] Download page: https://github.com/andrewhepworth1979/Youtube/releases (latest: `v0.1.0`).
- [ ] To publish a new version: change `desktop/APP_VERSION` (for example `v0.1.1`) and push to `main`, or push a tag `v0.1.1`. The `.github/workflows/release-app.yml` workflow builds `ADI-Studio-win64.zip` and attaches it to the release.
- [ ] Manual way: `bash tools/build-app.sh`, then create a release for the new tag and upload `dist/ADI-Studio-win64.zip`.
- [ ] Check the zip is on the Releases page before you share the link.

## 7. Weekly rhythm (15 minutes)

- Monday: `./yt swarm run --weekly`, read `out/swarm/<date>/report.md`, check `out/swarm/<date>/publish-checklist.md`.
- Check the 7 items in `channel/tech-watch.json`: only set `verified: true` with an official link and evidence; otherwise leave them unverified. @GapHunter ignores unverified items.
- If a price, certification or warranty changed on adicommunications.co.uk, update `channel/adi-services.json` before making new videos.

## Guardrails that stay on

- No upload, public release, comment, email, playlist or channel change without your yes, unless both auto-public settings above are set by you.
- Every video passes `./yt gate` before it goes forward.
- Only prices, reviews and facts on adicommunications.co.uk today; say "from" before prices. No invented statistics or stories.
- Animated explainers say "Made with AI tools". Real job film does not.
- Safe volume, not 60 uploads a day: start at 1 Short a day plus 2–3 long guides a week; never more than 5 uploads a day without your written approval.
