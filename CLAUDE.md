# CLAUDE.md

Read `AGENTS.md` first. It holds the hard rules for this workspace. Then read `docs/ADI-MEDIA-STUDIO.md` for the merged build plan (ADI Communications Media Studio).

Quick rules:
- Core studio is `vendor/aya` (darkzOGx/youtube-automation-agent, MIT). Extra workers and skills are pinned clones listed in `channel/workers.json`.
- Do not edit `vendor/`. Put our changes in `bin/`, `tools/`, `skills/`, `openclaw/`, `channel/` and `docs/`.
- No upload, public publish, comment, email, playlist or channel change without the owner's explicit yes for that action. Auto-public needs both `approval.auto_public: true` in `channel/plan.json` and `YT_ALLOW_AUTO_PUBLIC=yes`.
- Every video passes `./yt gate <project>` before it goes forward.
- Never print, copy, commit or use a key pasted in chat. Keys live in `.env` or project secrets only.
- Only facts, prices, warranties and reviews that are on adicommunications.co.uk today. Animated explainers say "Made with AI tools".
- Study competitors only for pacing and packaging. Never reuse their footage, audio, script or branding.
- Safe volume: start 1 Short a day + 2–3 long guides a week. Never more than 5 uploads a day without written owner approval.
- Run `bash tools/verify-all.sh` after changes and say what you did not check.
