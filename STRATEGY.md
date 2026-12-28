# ADI Communications content strategy (December 2026)

This is the working plan for the ADI Communications YouTube channel and every other screen it feeds. The goal is simple: turn Gary Pearce's 25 years on the tools into search-friendly content that brings the right local customer to **adicommunications.co.uk** and to the phone: **07860 244 274**.

Every video is about one ADI service, uses the words people actually search, and points to that service page. Nothing goes public without Gary's yes.

Read `channel/plan.json` for the rules the gate enforces and `channel/adi-services.json` for every service, keyword, brief and script.

## 1. Why search-first video, not viral comedy

- **The website already ranks for thousands of service + location searches.** The sitemaps cover 13 services plus location pages (for example `cctv-installation-leeds`, `starlink-internet-installation/york`) and 60+ news guides. Video should mirror that map, one page per video.
- **These are high-intent searches.** "Why does my Freeview pixelate", "Ajax alarm no subscription", "Starlink chimney mount cost" come from someone with a problem and money to fix it. A video that answers the question sells the survey.
- **Video shows proof that a page cannot.** The app in full colour at night, the meter reading after alignment, the 0.15 second photo alert, the speed test in the garden office. Proof is what separates a quote from a phone call.
- **Each video earns several places.** YouTube search, YouTube Shorts feed, Google video results, and embeds on the matching site page (the site already has `/watch/` pages). One shoot, many shelf spaces.
- **We do not chase random trends.** Animated comedy with pets was the old plan. It is dropped. Every clip must be relevant to ADI's job or it does not get made.

## 2. What ADI Communications does (content mirrors this)

| # | Service | Target page | From price on site |
| --- | --- | --- | --- |
| 1 | 4K/8K CCTV, ColorVu, Dahua TiOC, AI detection | `/cctv-installation/` | £199 + VAT (fit your kit), £299 + VAT supplied |
| 2 | SpaceX Starlink roof and chimney mounts, mesh wifi | `/starlink-internet-installation/` | £199 + VAT, £249 + VAT with chimney cradle |
| 3 | Ajax Grade 2 intruder alarms, MotionCam photo alerts | `/ajax-alarm/` | £545 to £599 supplied and fitted |
| 4 | Wireless fire and life safety (BS 5839-6, EN 54) | `/wireless-fire-alarms/` | £495 complete |
| 5 | Cat6a/Cat7 data cabling, garden offices, PoE | `/data-cabling/` | £129 + VAT per point, Cat6a £149 + VAT |
| 6 | Whole-home wifi, hardwired access points | `/wifi-installation/` | £149 + VAT per access point |
| 7 | TV wall mounting, hidden cables, plasterboard | `/tv-wall-mounting/` | £89.99 + VAT |
| 8 | Digital TV aerials, Freeview, 4G/5G filter, storm repair | `/tv-aerial-installation/` | £129 + VAT fitted |
| 9 | Freesat and European satellite (Hotbird, Astra) | `/european-satellite-installation/` | Survey and quote |
| 10 | Communal TV and IRS for blocks of flats | `/communal-aerial-installation/` | £145 + VAT B2B survey or fix |
| 11 | Cut cable repair and precision jointing | `/cable-repairs/` | Same-day, priced per job |
| 12 | Telephone engineer, master socket relocation | `/telephone-engineer-leeds/` | £79 + VAT |
| 13 | Smart video doorbells and transformers | `/video-doorbell-installation/` | £85 + VAT fitted |

Supporting proof to use on screen and in descriptions: trading since 1999, 9.98/10 from 84+ verified reviews, £10 million public liability insurance, one lead engineer, £0 monthly fees where stated. The site also has 20+ free calculators and tools (`/tools/`) and 60+ guides (`/news/`). Each tool and guide is a video topic.

## 3. Every content form (all 13 services, six formats)

| Form | What it is | Length and shape | Why it is in the mix | How it gets made |
| --- | --- | --- | --- | --- |
| **Film** | Real footage from a job: before, work, proof, after | 25–45 s vertical Short; horizontal clips reused for long | Proof and trust. Shows the van, the finish, the app | `./yt adi shootlist --service <slug>` then film on a phone |
| **Talking-head** | Gary answers one real customer question to camera | 25–45 s vertical or 1–3 min horizontal | Builds authority and answers the exact question searched | `./yt adi brief <slug-talking-head-1>` |
| **Animation** | Simple animated explainer of one mechanism | 25–45 s vertical Short | Makes invisible things visible: signal, radio, cable, heat. Easy to make on repeat | `./yt adi make <slug-animation>` (free local build) |
| **Long guide** | Proper 6–12 min walkthrough: prices, options, mistakes | 16:9, 6–15 min | Carries search and watch time. Sits on the service page | Use the long brief outline and film/voice it |
| **Demo** | Screen recording of the app, tool or meter | 20–60 s clip inside any form | Shows the phone view, the calculator, the Fluke or signal meter | Phone screen record on site |
| **Companion** | Description, blog/news post, Google Business post, social caption | Text | Same keyword on the website and Google Business Profile | Copy from the brief description |

The library holds **65 ready briefs**: 13 film, 26 talking-head, 13 animation, 13 long. Every hook scores 55+ on `./yt hook` and every title scores 70+ on `./yt title-lint`. Check with `./yt adi check`.

## 4. Keyword system (every keyword that brings value and traffic)

`channel/adi-services.json` holds **237 base keywords** across the 13 services:

- **Primary** (money keywords): `cctv installation yorkshire`, `starlink installer near me`, `ajax alarm installation`, `cat6a installation`, `hmo fire alarm installation`.
- **Secondary** (product and problem terms): `colourvu cctv`, `dahua tioc`, `starlink chimney mount`, `motioncam alarm`, `bs 5839-6`, `pure copper vs cca cable`, `4g 5g aerial filter`, `swa cable joint`, `dante` style brand terms.
- **Questions** (the exact words people ask): `why does my freeview picture break up`, `will my dog set off the alarm`, `is cat6a worth it for home`, `who pays to fix a communal aerial`.
- **Location terms**: 41 towns and cities from Leeds and Bradford to Manchester, Hull, Nottingham and Middlesbrough.

How to use them, every time:

1. **One service and one target page per video.** Open `./yt adi brief <id>` and it is already set.
2. **Put the primary keyword in the first 40 characters of the title** and say it out loud in the first 5 seconds.
3. **Add a location to about one title in three** when the job is local (Leeds, York, Harrogate, Hull). Do not stuff a list of towns into one title.
4. **Description:** hook line, target page link with `?utm_source=youtube&utm_medium=video&utm_campaign=<brief-id>`, the "from" price, the phone number, then 8–15 tags taken from the keyword list.
5. **On screen:** show the keyword as on-screen text (for example "NO SUBSCRIPTION"). The thumbnail text is 2–4 words and must not repeat the title.
6. **On the site:** embed the video on the matching service page and link the service page in the video. The `/watch/` pages already show the pattern. Add the video to the matching Google Business Profile post.

`./yt adi keywords [--service <slug>]` prints the full clusters. `./yt adi export` writes `out/adi/keywords.csv` for a spreadsheet.

## 5. Truth rules (non-negotiable)

- Only state prices, certifications, warranties and review scores that are on adicommunications.co.uk today. Say "from" before every price and include VAT where the site does.
- Never invent a customer story, review number, statistic or "5 star" quote.
- Get the customer's OK before filming people, house numbers, postcodes or phone screens. Never show keys, alarm codes, Wi-Fi passwords or personal data.
- Animated explainers are labelled "Made with AI tools" in the description. Real job film is our own footage and needs no AI label.
- No keyword stuffing, no misleading titles, no copied footage or music.
- Never publish, comment, email or change channel settings without a specific yes for that action.

## 6. Recipes

**Film Short (25–45 s).** 0–2 s: the hook line over the problem shot. 2–10 s: what is wrong or what the job is. 10–25 s: the work in 3–4 quick clips. 25–35 s: proof (app view, test result, customer reaction). Close: "Call or text Gary on 07860 244 274." Vertical 9:16, captions on, music low.

**Talking-head Short (25–45 s).** Answer the question in the first sentence, the same words as the hook. One concrete example from a real job. One number or price. Point to the service. No "welcome back to the channel".

**Animation Short (25–45 s).** 4–6 scenes, 5–8 seconds each. One idea: how it works, or why the cheap option fails. Last scene shows the ADI name and the phone number. Build with `./yt adi make <slug-animation>`.

**Long guide (6–12 min).** Use the long brief outline: what it is, what it costs from ADI, the options, mistakes, a real job, how to book. Chapters at 0:00 and every 1–2 minutes. 16:9.

## 7. Weekly rhythm

| When | Task | Command |
| --- | --- | --- |
| Sunday, 20 min | Review numbers, update `channel/lessons.md`, pick next week's 6 slots | `./yt adi calendar --weeks 1`, `./yt analytics` (after Google sign-in) |
| Monday, 30 min | Build the week's animation Short and check it | `./yt adi make <slug-animation>` then `./yt gate <project>` |
| Monday | Print shot lists and questions for the week's film and talking-head slots | `./yt adi shootlist --service <slug>`, `./yt adi brief <id>` |
| Tue–Fri | Film on real jobs. Edit vertical Shorts. Run the gate on each finished video | `./yt gate <project>` |
| Sat | Long guide: film, voice or screen-record from the long brief | `./yt adi brief <slug-long>` |
| Day 2 and day 7 | Read the numbers and log one lesson | `./yt analytics` |

For an agent, the same loop is in `skills/channel-operator/SKILL.md`.

## 8. Quality gate (before every upload)

`./yt gate <project>` blocks when the video file is missing or the shape is wrong, the duration is outside limits, the hook scores under 55, the title scores under 70, the thumbnail is missing, or title and thumbnail share words.

The gate cannot judge these. A person must:
1. Watch the whole video. Would a customer keep watching?
2. Check every fact, price, certification and claim against adicommunications.co.uk.
3. Confirm customer consent and that no personal data or codes are shown.
4. Confirm one service page and the phone number are in the description.
5. Set the AI note correctly (animated explainers only).

## 9. Measure and learn

For each published video, check after 48 hours and after 7 days, in this order:
1. **Impressions** – is YouTube showing it for the searches?
2. **Click-through rate** – do people click the title and thumbnail?
3. **Retention / average view duration** – do they stay? On Shorts, check where they swipe.
4. **What viewers did next** – clicks to the service page (look for the UTM campaign in site analytics), calls, subscribers.

Fix only the first weak number. Change one variable per upload (topic, hook, title, length, form). Log every test in `channel/lessons.md`. Keep formats that beat the channel median. If a format fails four times, change the approach or drop it. Compare forms: film vs animation vs talking-head. No one can promise views or rankings.

## 10. First 30 days

- **Week 1:** Connect Google and (optionally) OpenRouter. Check the channel name, handle, banner, and that the phone number and website are on the banner. Build the first animation with `./yt adi make` and watch it. Film one real job for a film Short and one talking-head answer. Publish the first 2–3 only after they pass the gate.
- **Week 2:** 5 Shorts (2 film, 2 talking-head, 1 animation) plus the first long guide. Pick the two services with the most enquiries and lead with those. Log real numbers.
- **Week 3:** Same rhythm. Test two thumbnail-text styles and two hooks on the same service. Add one location keyword to a title.
- **Week 4:** Review. Keep the best form per service. Add embeds of the best videos on the matching service pages. Plan the next month around the services that get clicks and calls.

The 30-day goal is a working loop: 20+ Shorts and 2 long guides, every one about a real ADI service and every one passed by the gate. No one can promise views, subscribers or money.

## 11. Tools and budget

- **Zero cost today:** `./yt adi ...` content engine, free local studio for animated Shorts, Edge voice, GitHub Actions for scheduled drafts, your phone for filming.
- **Useful next keys:** `OPENROUTER_API_KEY` for `./yt codex` and better scripts (free models have limits; paid models cost per use). `GEMINI_API_KEY` (free tier) for Aya text, images and voice.
- **Not needed yet:** paid image, video or voice providers.
- Keys go in project secrets or `.env`. Never in chat, files or git.

## 12. What I need from you

1. **Facts and prices check.** Confirm the 13 services, "from" prices, the review score and the guarantee wording in `channel/adi-services.json` are current. I took them from the website on 27 December 2026.
2. **Google sign-in.** Create a Google Cloud project, enable the seven APIs, download the Desktop app OAuth client JSON. Save the JSON as the project secret `YT_CLIENT_SECRET_JSON`. Then I run `./yt connect --url-only`, you approve and save the redirect URL as `YT_OAUTH_CODE`, and I finish sign-in. This unlocks upload and analytics.
3. **OpenRouter key (optional).** Save it as the project secret `OPENROUTER_API_KEY` for the agent and stronger scripts.
4. **Filming.** About 30–45 minutes on one real job each week to capture the shots for the film slots. Vertical on a phone is enough. Customer consent comes first.
5. **Channel details.** Is this an existing ADI channel or a new one? Name, handle, banner with the phone number and website.
6. **Approval style.** Recommended: Gary watches every video and says "ship it" or "change it" before upload.
