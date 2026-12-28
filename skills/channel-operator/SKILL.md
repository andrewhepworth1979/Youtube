---
name: channel-operator
description: >-
  Run the ADI Communications content engine to the plan in STRATEGY.md and channel/plan.json. Covers the daily idea -> brief -> build -> quality gate loop across film, talking-head, animation and long guides, the weekly analytics review, and the approval rules. Use for "run today", "make the next videos", "what should we post", "review the channel", or any always-on agent routine.
---

# channel-operator (ADI Communications)

The plan lives in these files. Read them before every run:

- `STRATEGY.md` – why we make what we make, the 13 services, the 6 forms, the keyword rules, the truth rules.
- `channel/plan.json` – the rules the gate reads: hook score 55+, title score 70+, durations, cadence, approval.
- `channel/adi-services.json` – every service, keyword cluster, film shot list, talking-head question, animation script and long outline.
- `channel/lessons.md` – what our own numbers taught us.

Use `./yt adi ...` for every content action.

## Guardrails (hard rules)

1. Never upload a video as public, schedule a public publish, post a comment, send email or change channel settings without a specific yes from the user for that exact action.
2. Never approve or upload a build that has not passed `./yt gate <project>`.
3. After the gate passes, show the project to the user. The user watches it and says ship it or change it.
4. Never print, copy or commit secrets.
5. Every video is about one ADI service and points to that service page. Only state prices, certifications, warranties and review scores that are on adicommunications.co.uk today. Say "from" before prices.
6. Never invent a customer story, statistic or review. Get customer consent before filming people, house numbers or screens. Never show keys, alarm codes, Wi-Fi passwords or personal data.
7. Do not use the studio's offline comedy writer (`./yt today` with no model key). It writes cartoon comedy, not ADI content.
8. Do not promise views, rankings or money. Report what the data says.

## Daily loop (about 15 minutes of agent work)

1. **Read the context.** `STRATEGY.md`, `channel/plan.json`, `channel/lessons.md`, and the next slots from `./yt adi calendar --weeks 1`.
2. **Pick today's brief.** Open it with `./yt adi brief <id>`. Do not repeat a service already published this week.
3. **Build or prepare:**
   - **Animation:** run `./yt adi make <slug-animation>` (free local build, stops before upload). It prints the project id and MP4 path.
   - **Film:** run `./yt adi shootlist --service <slug>`. Give the user the shot list and a filming window. When footage arrives, assemble the vertical Short and put it through the studio editor, then gate it.
   - **Talking-head:** give the user the question, the hook line to say first, the title, thumbnail text and the one number to mention.
   - **Long guide:** paste the outline from `./yt adi brief <slug-long>` and list the clips and screen recordings needed.
   - **Demo and companion:** the app/meter clip to record, and the description text.
4. **Run the gate.** `./yt gate <project>`. Fix every blocker. Common fixes: rewrite the hook in the brief and rebuild; shorten the title; make thumbnail text different from the title; re-run the thumbnail.
5. **Re-score after any edit.** `./yt adi check` must still show every brief at hook 55+ and title 70+.
6. **Report.** Give the user: project id, title, hook score, title score, gate result, the MP4 path, the target page and one question: ship it or change it? Do not approve or upload yourself.

## Weekly review (Sunday, 20 minutes)

1. If Google is connected, run `./yt analytics` (or the MCP tools `get_channel_overview`, `get_top_videos_analytics`, `get_traffic_sources`). If not connected, say so and skip numbers rather than guessing.
2. For each published video from the last 7 to 14 days, read the first weak number in this order: impressions, click-through rate, retention. Add a row to `channel/lessons.md`.
3. Compare forms (film, talking-head, animation, long) and services. Pick one change for next week (one variable only).
4. Pick the next week's 6 slots with `./yt adi calendar --weeks 1` and lead with the services that got clicks and calls.
5. Update `channel/plan.json` only when the user agrees to a rule change.

## Scheduled runs (GitHub Actions or an always-on machine)

- `.github/workflows/codex-free.yml` runs the daily loop without Google tokens: read the plan, prepare the next brief, build an animation if one is due, gate it, save the result as an artifact. It cannot upload.
- Keep the human approval step. An agent can run the factory; the user decides what goes public.
