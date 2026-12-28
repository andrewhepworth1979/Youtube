#!/usr/bin/env node
/**
 * ADI Communications content engine.
 *
 *   ./yt adi services
 *   ./yt adi keywords [--service <slug>] [--json]
 *   ./yt adi briefs [--service <slug>] [--format film|talking-head|animation|long] [--json]
 *   ./yt adi brief <id> [--json]
 *   ./yt adi calendar [--weeks 4] [--json]
 *   ./yt adi shootlist --service <slug>
 *   ./yt adi export                      write out/adi/{keywords.csv,briefs.json,calendar.md}
 *   ./yt adi make <brief-id> [--image-dir DIR]   build an animation Short (stops before upload)
 *
 * The data lives in channel/adi-services.json: every service, keyword cluster,
 * film idea, talking-head answer, animation script and long-form outline.
 * Every hook and title in that file is checked with the bundled scorers
 * (hook 55+, title 70+) before it is saved. Re-check with: ./yt adi check
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "channel", "adi-services.json");
const OUT = path.join(ROOT, "out", "adi");
const VENV_PY = process.platform === "win32"
  ? path.join(ROOT, ".venv", "Scripts", "python.exe")
  : path.join(ROOT, ".venv", "bin", "python");
const PYTHON = fs.existsSync(VENV_PY) ? VENV_PY : process.platform === "win32" ? "python" : "python3";
const HOOK = path.join(ROOT, "vendor", "retention", "skills", "yt-script", "hookscore.py");
const TITLE = path.join(ROOT, "vendor", "retention", "skills", "yt-package", "title.py");

const data = JSON.parse(fs.readFileSync(DATA, "utf8"));
const args = process.argv.slice(2);
const cmd = args[0] || "help";
const flag = (name, fallback = null) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback;
};
const has = (name) => args.includes(name);
const serviceFilter = flag("--service");
const formatFilter = flag("--format");

function serviceBySlug(slug) {
  const s = data.services.find((x) => x.slug === slug);
  if (!s) {
    console.error(`Unknown service "${slug}". Run ./yt adi services`);
    process.exit(1);
  }
  return s;
}

function keywordsOf(s) {
  return [...s.keywords.primary, ...s.keywords.secondary, ...s.keywords.questions];
}

function briefId(s, fmt, i = 1) {
  if (fmt === "film") return `${s.slug}-film`;
  if (fmt === "animation") return `${s.slug}-animation`;
  if (fmt === "long") return `${s.slug}-long`;
  return `${s.slug}-talking-head-${i}`;
}

function cta(service) {
  return `Call or text Gary Pearce on ${data.brand.phone}. ${service.name} from ${service.price}. More at ${service.url}`;
}

function description(service, hook, extra, campaign = service.slug) {
  const link = `${service.url}?utm_source=youtube&utm_medium=video&utm_campaign=${campaign}`;
  return [
    hook,
    "",
    extra,
    "",
    `ADI Communications LTD fits ${service.name.toLowerCase()} across ${data.brand.area}. ${service.price}.`,
    "Trading since 1999. 9.98/10 from 84+ verified reviews. Zero monthly fees where stated.",
    `Call or text Gary Pearce on ${data.brand.phone}. More at ${link}`,
  ].join("\n");
}

function buildBriefs() {
  const out = [];
  for (const s of data.services) {
    const base = { service: s.slug, service_name: s.name, target_url: s.url, price: s.price, keywords: keywordsOf(s), worldwide_keywords: s.worldwide_keywords || [], field_notes: s.field_notes || [], phone: data.brand.phone };
    for (const f of s.films) {
      out.push({ ...base, id: briefId(s, "film"), format: "film", title: f.title, hook: f.hook, thumb: f.thumb, shots: f.shots, outline: f.shots, description: description(s, f.hook, "On-site film from a real ADI job. Film vertical clips for a Short and horizontal footage for a long video.", briefId(s, "film")) });
    }
    s.questions.forEach((q, i) => {
      out.push({ ...base, id: briefId(s, "talking-head", i + 1), format: "talking-head", question: q.q, title: q.title, hook: q.hook, thumb: q.thumb, outline: ["Answer in the first sentence, the same way as the hook.", "Give one concrete example from a real job (model, number, fault).", "Say the price or the next step, then point to the service page."], description: description(s, q.hook, `${q.q} Gary Pearce answers from 25+ years on the tools.`, briefId(s, "talking-head", i + 1)) });
    });
    const a = s.animation;
    out.push({ ...base, id: briefId(s, "animation"), format: "animation", title: a.title, hook: a.hook, thumb: a.thumb, scenes: a.scenes, outline: a.scenes.map((x) => x.line), description: description(s, a.hook, "Short animated explainer. Made with AI tools. Facts checked by Gary Pearce.", briefId(s, "animation")) });
    const l = s.long;
    out.push({ ...base, id: briefId(s, "long"), format: "long", title: l.title, hook: l.hook, thumb: "", outline: l.outline, description: description(s, l.hook, l.outline.join(" "), briefId(s, "long")) });
  }
  return out;
}

function selectedBriefs() {
  let rows = buildBriefs();
  if (serviceFilter) rows = rows.filter((b) => b.service === serviceFilter);
  if (formatFilter) rows = rows.filter((b) => b.format === formatFilter);
  return rows;
}

function scoreBrief(text, kind) {
  const a = kind === "hook" ? [HOOK, "--hook", text, "--json"] : [TITLE, "--title", text, "--json"];
  const r = spawnSync(PYTHON, a, { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) return null;
  try {
    return JSON.parse(r.stdout)[0];
  } catch {
    return null;
  }
}

function cmdServices() {
  console.log(`ADI Communications content engine: ${data.services.length} services, ${buildBriefs().length} ready briefs.\n`);
  for (const s of data.services) {
    console.log(`${s.slug.padEnd(20)} ${s.name}`);
    console.log(`${"".padEnd(20)} ${s.price}`);
    console.log(`${"".padEnd(20)} ${keywordsOf(s).length} keywords · ${s.films.length} film · ${s.questions.length} talking-head · 1 animation · 1 long · ${s.url}`);
  }
  console.log(`\nService area: ${data.brand.area}`);
  console.log("Next: ./yt adi briefs | ./yt adi calendar | ./yt adi make <id>");
}

function cmdKeywords() {
  const services = serviceFilter ? [serviceBySlug(serviceFilter)] : data.services;
  if (has("--json")) {
    console.log(JSON.stringify(services.map((s) => ({ service: s.slug, name: s.name, target_url: s.url, price: s.price, ...s.keywords, worldwide_keywords: s.worldwide_keywords || [] })), null, 2));
    return;
  }
  for (const s of services) {
    console.log(`\n## ${s.name} (${s.slug}) -> ${s.url}`);
    console.log(`   price: ${s.price}`);
    for (const [kind, list] of Object.entries(s.keywords)) {
      console.log(`   ${kind}: ${list.join("; ")}`);
    }
    if (s.worldwide_keywords && s.worldwide_keywords.length) console.log(`   worldwide: ${s.worldwide_keywords.join("; ")}`);
  }
  const cov = data.coverage || {};
  console.log(`\nService-area towns for local titles: ${data.locations.join(", ")}.`);
  if (cov.uk_counties) console.log(`UK counties and council areas for informational guides (${cov.uk_counties.length}): run ./yt adi coverage`);
  if (cov.worldwide_rule) console.log(`Worldwide rule: ${cov.worldwide_rule}`);
  console.log(`${data.services.length} services, ${data.services.reduce((n, s) => n + keywordsOf(s).length, 0)} base keywords, plus ${data.locations.length} service-area towns and ${(cov.uk_counties || []).length} UK counties.`);
}

function cmdBriefs() {
  const rows = selectedBriefs();
  if (has("--json")) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  console.log(`${rows.length} briefs${serviceFilter ? ` for ${serviceFilter}` : ""}${formatFilter ? ` (${formatFilter})` : ""}:\n`);
  for (const b of rows) {
    console.log(`${b.id.padEnd(32)} [${b.format}] ${b.title}`);
    console.log(`${"".padEnd(32)} hook: ${b.hook}`);
    if (b.thumb) console.log(`${"".padEnd(32)} thumb: ${b.thumb}`);
  }
  console.log("\nFull brief: ./yt adi brief <id> --json   |   Build an animation: ./yt adi make <id>");
}

function cmdBrief() {
  const id = args[1];
  if (!id) {
    console.error("Usage: ./yt adi brief <id>");
    process.exit(1);
  }
  const b = buildBriefs().find((x) => x.id === id);
  if (!b) {
    console.error(`No brief with id "${id}". Run ./yt adi briefs`);
    process.exit(1);
  }
  if (has("--json")) {
    console.log(JSON.stringify(b, null, 2));
    return;
  }
  const keys = ["film", "talking-head"].includes(b.format) ? (b.shots || []) : b.outline;
  console.log(`\n# ${b.title}\n`);
  console.log(`ID       : ${b.id}  (${b.format})`);
  console.log(`Service  : ${b.service_name}`);
  console.log(`Hook     : ${b.hook}`);
  if (b.question) console.log(`Question : ${b.question}`);
  if (b.thumb) console.log(`Thumb    : ${b.thumb}`);
  console.log(`Target   : ${b.target_url}`);
  console.log(`Price    : ${b.price}`);
  console.log(`Keywords : ${b.keywords.slice(0, 8).join(", ")}`);
  if (b.worldwide_keywords && b.worldwide_keywords.length) console.log(`Worldwide: ${b.worldwide_keywords.join(", ")}`);
  if (b.field_notes && b.field_notes.length) {
    console.log("\nField notes (practical checks, confirm with Gary before stating as fact):");
    b.field_notes.forEach((n) => console.log(`  - ${n}`));
  }
  console.log(`\n${["film", "talking-head"].includes(b.format) ? "Shots" : "Beats"}:`);
  keys.forEach((k, i) => console.log(`  ${i + 1}. ${k}`));
  console.log(`\nDescription:\n${b.description}\n`);
}

function cmdCalendar() {
  const weeks = Number(flag("--weeks", "4"));
  const rows = buildBriefs();
  const slots = [
    { day: "Mon", format: "film" },
    { day: "Tue", format: "talking-head" },
    { day: "Wed", format: "animation" },
    { day: "Thu", format: "film" },
    { day: "Fri", format: "talking-head" },
    { day: "Sat", format: "long" },
  ];
  const start = new Date();
  const monday = new Date(start);
  monday.setDate(start.getDate() + (((8 - start.getDay()) % 7) || 7)); // next Monday
  const talkCount = {};
  const plan = [];
  for (let w = 0; w < weeks; w++) {
    slots.forEach((slot, i) => {
      const n = w * slots.length + i;
      const service = data.services[n % data.services.length];
      const pick = (fmt) => rows.find((b) => b.service === service.slug && b.format === fmt);
      let brief;
      if (slot.format === "talking-head") {
        const k = talkCount[service.slug] || 0;
        talkCount[service.slug] = k + 1;
        brief = rows.filter((b) => b.service === service.slug && b.format === "talking-head")[k % 2];
      } else {
        brief = pick(slot.format);
      }
      const d = new Date(monday);
      d.setDate(monday.getDate() + w * 7 + i);
      plan.push({ date: d.toISOString().slice(0, 10), day: slot.day, ...brief });
    });
  }
  if (has("--json")) {
    console.log(JSON.stringify(plan, null, 2));
    return;
  }
  console.log(`ADI content calendar: ${weeks} week(s), 6 slots a week. Each day is a different service; the 13 services rotate in order.\n`);
  for (const p of plan) {
    console.log(`${p.date} ${p.day}  [${p.format.padEnd(12)}] ${p.service.padEnd(19)} ${p.title}`);
  }
  console.log("\nSlot rules: Mon/Thu film Shorts (vertical on-site), Tue/Fri talking-head Shorts (one question, one answer), Wed animation Short, Sat long-form (16:9 guide).");
  console.log("Adjust the days in channel/plan.json if needed. Every slot still needs ./yt gate before upload.");
}

function cmdShootlist() {
  if (!serviceFilter) {
    console.error("Usage: ./yt adi shootlist --service <slug>");
    process.exit(1);
  }
  const s = serviceBySlug(serviceFilter);
  console.log(`\n# Shoot list: ${s.name} (${s.slug})\n`);
  console.log("Film on a phone in landscape at 4K if you can. Hold each shot still for 5 seconds. Film vertical clips too for the Short.\n");
  console.log("Shots for this service:");
  s.shots.forEach((x, i) => console.log(`  ${i + 1}. ${x}`));
  console.log("\nOn-camera questions for a talking-head clip (answer each in 20 to 40 seconds):");
  for (const q of s.questions) console.log(`  - ${q.q}`);
  console.log("\nRules:");
  for (const r of [
    "Get the customer's OK before filming people, house numbers, postcodes or screens.",
    "Show the before shot first, then the same angle after. Keep them matched.",
    "Film the phone app screen and the meter or test result. Proof beats talk.",
    "Do not show keys, alarm codes, Wi-Fi passwords or personal data.",
    "Do not claim a price, certification or warranty that is not on adicommunications.co.uk.",
    "Say the phone number once at the end: " + data.brand.phone,
  ]) console.log(`  - ${r}`);
}

function cmdCoverage() {
  const cov = data.coverage || {};
  if (has("--json")) {
    console.log(JSON.stringify({ brand_area: data.brand.area, ...cov, service_area_towns: data.locations }, null, 2));
    return;
  }
  console.log("\nADI coverage and targeting\n");
  console.log(`Service area: ${data.brand.area}`);
  if (cov.service_area_counties) console.log(`Service-area counties: ${cov.service_area_counties.join("; ")}`);
  console.log(`Service-area towns (${data.locations.length}): ${data.locations.join(", ")}`);
  if (cov.uk_counties) {
    console.log(`\nAll UK counties and council areas (${cov.uk_counties.length}) for informational guides only:`);
    console.log(`  ${cov.uk_counties.join(", ")}`);
  }
  if (cov.uk_counties_note) console.log(`\nRule: ${cov.uk_counties_note}`);
  if (cov.worldwide_rule) console.log(`\nWorldwide: ${cov.worldwide_rule}`);
  console.log("\nTech watch file: channel/tech-watch.json (verified items only enter the queue).");
  console.log("Next: ./yt adi keywords --service <slug> | ./yt swarm run\n");
}

function cmdExport() {
  fs.mkdirSync(OUT, { recursive: true });
  const rows = buildBriefs();
  fs.writeFileSync(path.join(OUT, "briefs.json"), JSON.stringify(rows, null, 2) + "\n");
  const csv = [["service", "keyword", "type", "target_url"]];
  for (const s of data.services) {
    for (const [type, list] of Object.entries(s.keywords)) for (const k of list) csv.push([s.slug, k, type, s.url]);
    for (const k of s.worldwide_keywords || []) csv.push([s.slug, k, "worldwide", s.url]);
  }
  fs.writeFileSync(path.join(OUT, "keywords.csv"), csv.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n") + "\n");
  const calArgs = ["calendar", "--weeks", String(flag("--weeks", "4"))];
  const cal = spawnSync(process.execPath, [path.join(ROOT, "bin", "adi.mjs"), ...calArgs], { cwd: ROOT, encoding: "utf8" });
  fs.writeFileSync(path.join(OUT, "calendar.md"), "# ADI content calendar\n\n```\n" + cal.stdout + "```\n");
  console.log(`Wrote out/adi/briefs.json (${rows.length} briefs), out/adi/keywords.csv (${csv.length - 1} keywords), out/adi/calendar.md`);
}

function cmdMake() {
  const id = args[1];
  if (!id || id.startsWith("--")) {
    console.error("Usage: ./yt adi make <animation-brief-id> [--image-dir DIR]");
    process.exit(1);
  }
  const b = buildBriefs().find((x) => x.id === id);
  if (!b) {
    console.error(`No brief with id "${id}". Run ./yt adi briefs`);
    process.exit(1);
  }
  if (b.format !== "animation") {
    console.error(`Brief ${id} is a ${b.format} brief. Only animation briefs build a video here. Film and talking-head briefs need you to shoot footage (./yt adi shootlist --service ${b.service}).`);
    process.exit(1);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const briefFile = path.join(OUT, `brief-${id}.json`);
  fs.writeFileSync(briefFile, JSON.stringify(b, null, 2) + "\n");
  const pyArgs = [path.join(ROOT, "tools", "adi_make.py"), briefFile];
  const imageDir = flag("--image-dir");
  if (imageDir) pyArgs.push("--image-dir", path.resolve(imageDir));
  const r = spawnSync(PYTHON, pyArgs, { cwd: ROOT, stdio: "inherit" });
  process.exit(r.status ?? 1);
}

function cmdCheck() {
  const rows = buildBriefs();
  let bad = 0;
  for (const b of rows) {
    const h = scoreBrief(b.hook, "hook");
    const t = scoreBrief(b.title, "title");
    const problems = [];
    if (!h || h.verdict < 55) problems.push(`hook ${h ? h.verdict : "error"}`);
    if (!t || t.score < 70) problems.push(`title ${t ? t.score : "error"}`);
    if (b.thumb && t && (t.issues || []).some((i) => i[0] === "duplicate")) problems.push("title repeats thumbnail");
    if (problems.length) {
      bad++;
      console.log(`FAIL ${b.id}: ${problems.join(", ")}`);
    }
  }
  console.log(`${rows.length} briefs checked: ${rows.length - bad} pass hook 55+ and title 70+${bad ? `, ${bad} fail` : ""}.`);
  process.exit(bad ? 1 : 0);
}

const HELP = `ADI Communications content engine

  ./yt adi services                 List all services and brief counts
  ./yt adi keywords [--service s]   Keyword clusters, questions, worldwide keywords and target page per service
  ./yt adi coverage [--json]        Service area, all UK counties, worldwide rule and tech watch file
  ./yt adi briefs [--service s] [--format film|talking-head|animation|long]
  ./yt adi brief <id> [--json]      Full brief: hook, title, thumb, keywords, beats, description
  ./yt adi calendar [--weeks 4]     6-slot weekly calendar across services and formats
  ./yt adi shootlist --service s    On-site shot list and on-camera questions for filming
  ./yt adi export                   Write out/adi/{briefs.json,keywords.csv,calendar.md}
  ./yt adi check                    Re-score every hook (55+) and title (70+)
  ./yt adi make <animation-id> [--image-dir DIR]   Build an animated Short, then ./yt gate <project>

Data: channel/adi-services.json. Plan: channel/plan.json and STRATEGY.md.`;

if (cmd === "services") cmdServices();
else if (cmd === "keywords") cmdKeywords();
else if (cmd === "coverage") cmdCoverage();
else if (cmd === "briefs") cmdBriefs();
else if (cmd === "brief") cmdBrief();
else if (cmd === "calendar") cmdCalendar();
else if (cmd === "shootlist") cmdShootlist();
else if (cmd === "export") cmdExport();
else if (cmd === "check") cmdCheck();
else if (cmd === "make") cmdMake();
else console.log(HELP);
