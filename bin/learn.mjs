#!/usr/bin/env node
/**
 * ./yt learn — the channel's diagnostic loop.
 *
 * Reads what is available, never invents data:
 *   ./yt learn [--days 7] [--weekly] [--json] [--no-write]
 *   ./yt learn --retention <studio-retention.csv> [--transcript <file.srt|vtt>] [--duration 34] [--hook-seconds 3]
 *   ./yt learn --analytics <analytics.json>
 *
 * Retention method follows the MIT-licensed yt-retention skill
 * (vendor/brain/youtube-agent-pro/skills/yt-retention), ported to Node so it runs anywhere.
 *
 * Outputs: out/adi/learning-report.md, out/adi/learning-report.json
 * Writes learned rules to MEMORY.md (between learn markers) and channel/lessons.md.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "out", "adi");
const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f, d = null) => (args.includes(f) && args.indexOf(f) + 1 < args.length ? args[args.indexOf(f) + 1] : d);
const AS_JSON = has("--json");
const NO_WRITE = has("--no-write");
const DAYS = Number(val("--days", "7")) || 7;
const TODAY = new Date().toISOString().slice(0, 10);

// ---------- helpers ----------
const readJson = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fallback; } };
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const nums = [];
    for (const raw of line.split(/[;,]/)) {
      let c = raw.trim().replace(/%/g, "").replace(/,/g, "");
      if (c.startsWith('"') && c.endsWith('"')) c = c.slice(1, -1);
      const n = Number(c);
      nums.push(c !== "" && Number.isFinite(n) ? n : null);
    }
    const vals = nums.filter((n) => n !== null);
    if (vals.length >= 2 && /[0-9]/.test(line)) rows.push([vals[0], vals[1]]);
  }
  return rows;
}

function parseTranscript(text) {
  // SRT or WebVTT simple cue parser
  const cues = [];
  const blocks = text.replace(/\r/g, "").split(/\n\s*\n/);
  const t = (s) => {
    const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+)[.,](\d+)/);
    if (!m) return null;
    return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
  };
  for (const b of blocks) {
    const lines = b.split("\n").filter((l) => l.trim() !== "");
    const tl = lines.find((l) => l.includes("-->"));
    if (!tl) continue;
    const [a, z] = tl.split("-->");
    const start = t(a), end = t(z);
    const txt = lines.filter((l) => !l.includes("-->") && !/^\d+$/.test(l.trim()) && !l.startsWith("WEBVTT")).join(" ").replace(/<[^>]+>/g, "").trim();
    if (start !== null && end !== null && txt) cues.push({ start, end, txt });
  }
  return cues;
}

function analyseRetention(file, opts) {
  const raw = fs.readFileSync(file, "utf8");
  const rows = parseCsv(raw);
  if (rows.length < 8) return { error: "could not read at least 8 data points from that csv" };
  const xs = rows.map((r) => r[0]), ys = rows.map((r) => r[1]);
  const maxX = Math.max(...xs);
  const dur = opts.duration;
  const header = raw.split(/\r?\n/).find((l) => /[a-z]/i.test(l)) || "";
  let axis = "";
  if (/fraction|watch\s*ratio/i.test(header)) axis = "fraction";
  else if (/percent|%/i.test(header)) axis = "percent";
  else if (/second|elapsed|\btime\b|\bsec\b/i.test(header)) axis = "seconds";
  if (!axis) {
    axis = "seconds";
    if (dur && maxX <= 1.001) axis = "fraction";
    else if (dur && maxX <= 100.5) axis = "percent";
  }
  const toSec = (x) => (axis === "fraction" ? x * dur : axis === "percent" ? (x / 100) * dur : x);
  const start = ys[0] || 100;
  const endSec = dur || (axis === "seconds" ? xs[xs.length - 1] : null);
  const isShort = endSec !== null && endSec <= 65;
  const hookWindow = opts.hookSeconds ?? (isShort ? 3 : 30);
  const hookCutoff = axis === "seconds" ? hookWindow : axis === "fraction" ? (dur ? hookWindow / dur : 0.1) : dur ? (hookWindow / dur) * 100 : 10;
  const axisOk = axis === "seconds" || !!dur;
  const hookEnd = xs.reduce((best, x, i) => (x <= hookCutoff ? ys[i] : best), start);
  const hookLeak = Math.round((start - hookEnd) * 10) / 10;

  // cliffs: drops of 8+ points scaled to a 10 second window (or spanning <= 10.5s on a seconds axis)
  const cliffs = [];
  for (let i = 1; i < xs.length; i++) {
    const drop = ys[i - 1] - ys[i];
    if (drop <= 0) continue;
    const dt = toSec(xs[i]) - toSec(xs[i - 1]);
    if (dt <= 0 || dt > 10.5) continue;
    const per10 = drop / dt * 10;
    if (drop >= 8 || per10 >= 8) {
      cliffs.push({ at_seconds: Math.round(toSec(xs[i - 1])), lost: Math.round(drop * 10) / 10, span: Math.round(dt * 10) / 10, said: "" });
    }
  }
  cliffs.sort((a, b) => b.lost / (b.span || 1) - a.lost / (a.span || 1));
  const topCliffs = cliffs.slice(0, 5);

  if (opts.transcript && fs.existsSync(opts.transcript)) {
    const cues = parseTranscript(fs.readFileSync(opts.transcript, "utf8"));
    for (const c of topCliffs) {
      c.said = cues.filter((q) => q.end >= c.at_seconds - 2 && q.start <= c.at_seconds + c.span + 2).map((q) => q.txt).join(" ").slice(0, 140);
    }
  }
  let slide = 0, n = 0;
  for (let i = 1; i < rows.length; i++) {
    if (toSec(xs[i - 1]) >= hookWindow) { slide += ys[i - 1] - ys[i]; n++; }
  }
  slide = n ? Math.round((slide / n) * 100) / 100 : 0;
  return {
    file: path.relative(ROOT, file), points: rows.length, start, end: ys[ys.length - 1],
    duration: endSec, axis: axisOk ? axis : axis + " (no --duration)",
    hook_window: hookWindow, hook_leak: hookLeak, is_short: isShort, cliffs: topCliffs, slide_per_point: slide,
  };
}

// ---------- analytics (optional JSON export) ----------
function analyseAnalytics(file) {
  const data = readJson(file, null);
  if (!data) return { error: "could not read analytics JSON" };
  const vids = Array.isArray(data) ? data : Array.isArray(data.videos) ? data.videos : Array.isArray(data.rows) ? data.rows : null;
  if (!vids || !vids.length) return { error: "no videos[] array in analytics JSON" };
  const rows = vids.slice(0, 200).map((v) => {
    const title = v.title || v.video_title || v.name || "(no title)";
    let ctr = v.ctr ?? v.click_through_rate ?? v.impressions_ctr ?? v.clickThroughRate ?? null;
    if (typeof ctr === "string") ctr = Number(ctr.replace("%", ""));
    if (typeof ctr === "number" && ctr > 0 && ctr <= 1) ctr = ctr * 100;
    if (!Number.isFinite(ctr)) ctr = null;
    let av = v.avg_view_pct ?? v.average_view_percentage ?? v.avg_view_percentage ?? v.retention ?? null;
    if (typeof av === "string") av = Number(av.replace("%", ""));
    if (typeof av === "number" && av > 0 && av <= 1) av = av * 100;
    if (!Number.isFinite(av)) av = null;
    const views = Number(v.views ?? v.view_count ?? NaN);
    return { title, ctr, avg_view_pct: av, views: Number.isFinite(views) ? views : null };
  });
  const ctrs = rows.map((r) => r.ctr).filter((x) => x !== null).sort((a, b) => a - b);
  const median = ctrs.length ? (ctrs.length % 2 ? ctrs[(ctrs.length - 1) / 2] : (ctrs[ctrs.length / 2 - 1] + ctrs[ctrs.length / 2]) / 2) : null;
  const withCtr = rows.filter((r) => r.ctr !== null).sort((a, b) => b.ctr - a.ctr);
  const weak = median !== null && withCtr.length >= 3 ? withCtr.filter((r) => r.ctr < median * 0.8) : [];
  const strong = median !== null && withCtr.length >= 3 ? withCtr.filter((r) => r.ctr > median * 1.2) : [];
  const avgs = rows.filter((r) => r.avg_view_pct !== null);
  const medianAv = avgs.length ? avgs.map((r) => r.avg_view_pct).sort((a, b) => a - b)[Math.floor(avgs.length / 2)] : null;
  const lowAv = medianAv !== null && avgs.length >= 3 ? avgs.filter((r) => r.avg_view_pct < medianAv * 0.8) : [];
  return { file: path.relative(ROOT, file), source: Array.isArray(data) ? "array" : data.source || "json", count: rows.length, ctr_median: median, avg_view_median: medianAv, weak_ctr: weak, strong_ctr: strong, low_av: lowAv, rows };
}

// ---------- local state: briefs, calendar, projects ----------
function briefs() {
  const r = spawnSync(process.execPath, [path.join(ROOT, "bin", "adi.mjs"), "briefs", "--json"], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) return [];
  try { return JSON.parse(r.stdout); } catch { return []; }
}
function calendar(weeks) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "bin", "adi.mjs"), "calendar", "--weeks", String(weeks), "--json"], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) return [];
  try { return JSON.parse(r.stdout); } catch { return []; }
}
function projects() {
  const dir = path.join(ROOT, "vendor", "studio", "projects");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "project.json"))).map((d) => {
    const p = readJson(path.join(dir, d, "project.json"), {});
    const qa = readJson(path.join(dir, d, "qa_report.json"), null);
    return { id: d, title: p.title || "", created: p.created || "", format: p.format || "", gate: qa ? (qa.passed || qa.ok ? "pass" : "fail") : "not checked" };
  });
}

// ---------- main ----------
const rules = []; // {source, text}
const notes = [];
const warnings = [];
let retention = null, analytics = null;

const retFile = val("--retention");
if (retFile) {
  if (!fs.existsSync(retFile)) {
    console.error(`Retention file not found: ${retFile}`);
    process.exit(2);
  }
  const dz = val("--duration");
  retention = analyseRetention(retFile, {
    duration: dz ? Number(dz) : null,
    hookSeconds: val("--hook-seconds") ? Number(val("--hook-seconds")) : null,
    transcript: val("--transcript"),
  });
  if (retention.error) { console.error(retention.error); process.exit(2); }
} else {
  // look for drop-in exports in data/retention/
  const drop = path.join(ROOT, "data", "retention");
  if (fs.existsSync(drop)) {
    const csvs = fs.readdirSync(drop).filter((f) => f.endsWith(".csv")).map((f) => path.join(drop, f));
    if (csvs.length) {
      retention = analyseRetention(csvs[0], { duration: null, hookSeconds: null, transcript: null });
      warnings.push(`Used ${path.relative(ROOT, csvs[0])} from data/retention/. Pass --duration for accurate seconds.`);
    }
  }
}

const anFile = val("--analytics");
if (anFile) {
  if (!fs.existsSync(anFile)) { console.error(`Analytics file not found: ${anFile}`); process.exit(2); }
  analytics = analyseAnalytics(anFile);
  if (analytics.error) { console.error(analytics.error); process.exit(2); }
}

// Retention -> rules
if (retention) {
  const label = `retention ${retention.file}${retention.duration ? `, ${retention.duration}s` : ""}`;
  const win = retention.hook_window;
  if (retention.is_short) {
    if (retention.hook_leak >= 20) {
      rules.push({ source: label, text: `Opening lost ${retention.hook_leak}% in the first ${win}s of a Short. Put the outcome in the first line and keep the hook under 2 seconds.` });
    }
  } else if (retention.hook_leak >= 35) {
    rules.push({ source: label, text: `Opening leak was ${retention.hook_leak}% in the first ${win}s (severe; healthy is under 25%). State the problem and the stake in the first 5 seconds. No intro.` });
  } else if (retention.hook_leak >= 25) {
    rules.push({ source: label, text: `Opening leak was ${retention.hook_leak}% in the first ${win}s (leaking; target under 25%). Cut every word before the problem and the stake.` });
  }
  for (const c of retention.cliffs) {
    const where = mmss(c.at_seconds);
    const quote = c.said ? ` during "${c.said.replace(/\s+/g, " ").trim()}"` : "";
    rules.push({ source: label, text: `Cliff at ${where}: lost ${c.lost}% in ${c.span}s${quote}. Remove, shorten or add a visual change at that beat next time.` });
  }
  if (!retention.cliffs.length && retention.end < 45 && retention.hook_leak < 25) {
    rules.push({ source: label, text: `No single cliff, but watch time ended at ${retention.end}%. The middle is the leak: cut repeated points and shorten the setup.` });
  }
  if (!rules.length) notes.push(`Retention looks sound: opening lost ${retention.hook_leak}%, no cliff of 8% or more, ended at ${retention.end}%. Do not change the format yet.`);
}

// Analytics -> rules
if (analytics) {
  const label = `analytics ${analytics.file}`;
  if (analytics.weak_ctr.length) {
    rules.push({ source: label, text: `Low click-through (under 80% of the ${analytics.ctr_median.toFixed(1)}% median): ${analytics.weak_ctr.map((r) => `"${r.title}" (${r.ctr.toFixed(1)}%)`).join(", ")}. Retire that title style.` });
  }
  if (analytics.strong_ctr.length) {
    const top = analytics.strong_ctr[0];
    rules.push({ source: label, text: `Top click-through: "${top.title}" at ${top.ctr.toFixed(1)}%. Reuse its title structure and thumbnail idea.` });
  }
  if (analytics.low_av.length) {
    rules.push({ source: label, text: `Below-average watch time (median ${analytics.avg_view_median.toFixed(1)}%): ${analytics.low_av.map((r) => `"${r.title}" (${r.avg_view_pct.toFixed(1)}%)`).join(", ")}. Export their retention CSV and run ./yt learn --retention.` });
  }
  if (!rules.some((r) => r.source === label)) notes.push(`Analytics loaded (${analytics.count} videos) but no clear CTR or watch-time pattern at the current thresholds.`);
}

// Gaps: unbuilt briefs in calendar order
const allBriefs = briefs();
const projs = projects();
const usedTitles = new Set([...projs.map((p) => p.title), ...(readJson(path.join(ROOT, "PERFORMANCE_LOG.json"), { videos: [] }).videos || []).map((v) => v.title)].filter(Boolean).map((t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));
const usedIds = new Set((readJson(path.join(ROOT, "PERFORMANCE_LOG.json"), { videos: [] }).videos || []).map((v) => v.brief_id).filter(Boolean));
const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const gaps = [];
for (const slot of calendar(8)) {
  if (usedIds.has(slot.id) || usedTitles.has(norm(slot.title))) continue;
  gaps.push({ date: slot.date, day: slot.day, id: slot.id, format: slot.format, service: slot.service, title: slot.title });
  if (gaps.length >= 8) break;
}
const serviceCounts = {};
for (const b of allBriefs) serviceCounts[b.service] = (serviceCounts[b.service] || 0) + 1;
const builtServices = new Set(projs.map((p) => (allBriefs.find((b) => norm(b.title) === norm(p.title)) || {}).service).filter(Boolean));

// Write rules (dedupe against MEMORY.md even on a dry run)
const added = [];
if (rules.length) {
  const seen = new Set();
  const unique = rules.filter((r) => { const k = norm(r.text); if (seen.has(k)) return false; seen.add(k); return true; });
  const memPath = path.join(ROOT, "MEMORY.md");
  const lessonsPath = path.join(ROOT, "channel", "lessons.md");
  const mem = fs.existsSync(memPath) ? fs.readFileSync(memPath, "utf8") : "";
  const existing = new Set(mem.split("\n").map((l) => norm(l.replace(/^- \[[^\]]+\]\s*/, ""))));
  const fresh = unique.filter((r) => !existing.has(norm(r.text)));
  added.push(...fresh);
  if (!NO_WRITE && fresh.length) {
    const block = fresh.map((r) => `- [${TODAY} | ${r.source}] ${r.text}`).join("\n");
    const hadRules = /<!-- learn:start -->[\s\S]*?\n- \[/.test(mem);
    let nextMem = mem;
    if (!hadRules) nextMem = nextMem.replace(/^\(none yet[^\n]*\)\n?/m, "");
    if (nextMem.includes("<!-- learn:end -->")) nextMem = nextMem.replace("<!-- learn:end -->", `${block}\n<!-- learn:end -->`);
    else nextMem += `\n## Learned rules\n\n${block}\n`;
    fs.writeFileSync(memPath, nextMem);

    let md = fs.existsSync(lessonsPath) ? fs.readFileSync(lessonsPath, "utf8") : "# Lessons — ADI Communications\n\nWeekly log of what worked, what failed and what changes next.\n";
    md = md.replace(/^\s*(?:- )?\(empty until[^\n]*\)\n?/m, "");
    if (!md.includes("## Auto notes")) md += "\n## Auto notes\n\n";
    const lines = fresh.map((r) => `- ${TODAY} (${r.source}): ${r.text}`).join("\n");
    md = md.replace(/## Auto notes\s*\n+/, `## Auto notes\n\n${lines}\n`);
    fs.writeFileSync(lessonsPath, md);
  }
}

// Report
const next = [
  gaps.length ? `Build the next unbuilt brief: ${gaps[0].id} (${gaps[0].format}, ${gaps[0].service}).` : "All scheduled briefs are built. Add new services or angles in channel/adi-services.json.",
  "Run ./yt gate <project> on anything new before it moves forward.",
  "No fresh Google analytics in this run. Export a retention CSV from YouTube Studio and run ./yt learn --retention <file> (or connect Google with ./yt connect).",
];
const report = {
  generated_at: new Date().toISOString(), days: DAYS, weekly: has("--weekly"),
  data_status: { retention: retention ? retention.file : "none", analytics: analytics ? analytics.file : "none", projects: projs.length, briefs: allBriefs.length, built_services: [...builtServices] },
  retention, analytics: analytics ? { file: analytics.file, count: analytics.count, ctr_median: analytics.ctr_median, avg_view_median: analytics.avg_view_median, weak_ctr: analytics.weak_ctr.map((r) => r.title), strong_ctr: analytics.strong_ctr.map((r) => r.title), low_av: analytics.low_av.map((r) => r.title) } : null,
  rules_added: added.map((r) => r.text), notes, warnings,
  next_briefs: gaps, next_actions: next,
};
fs.mkdirSync(OUT, { recursive: true });
if (!AS_JSON) {
  fs.writeFileSync(path.join(OUT, "learning-report.json"), JSON.stringify(report, null, 2) + "\n");
  const md = [
    `# Learning report — ${TODAY}`, "",
    `## Data`,
    `- Retention: ${retention ? retention.file : "none"}`,
    `- Analytics: ${analytics ? analytics.file : "none"}`,
    `- Studio projects: ${projs.length}, briefs: ${allBriefs.length}`, "",
    `## Retention`,
    retention ? [
      `- ${retention.points} points, ${retention.start}% to ${retention.end}%${retention.duration ? `, ${retention.duration}s` : ""}`,
      `- Opening (first ${retention.hook_window}s): lost ${retention.hook_leak}%`,
      `- Cliffs of 8% or more: ${retention.cliffs.length}`,
      ...retention.cliffs.map((c) => `  - -${c.lost}% in ${c.span}s at ${mmss(c.at_seconds)}${c.said ? ` — "${c.said}"` : ""}`),
      `- Steady slide: ${retention.slide_per_point}% per point`, "",
    ].join("\n") : "No retention export in this run. Nothing invented.\n",
    `## Analytics`,
    analytics ? `- ${analytics.count} videos, median CTR ${analytics.ctr_median !== null ? analytics.ctr_median.toFixed(2) + "%" : "n/a"}, median watch ${analytics.avg_view_median !== null ? analytics.avg_view_median.toFixed(1) + "%" : "n/a"}\n` : "No analytics export in this run.\n",
    `## Rules added to MEMORY.md`,
    added.length ? added.map((r) => `- ${r.text}`).join("\n") : "None.",
    ...(notes.length ? ["", "## Notes", ...notes.map((n) => `- ${n}`)] : []),
    ...(warnings.length ? ["", "## Warnings", ...warnings.map((w) => `- ${w}`)] : []),
    "", `## Next briefs to build`, gaps.length ? gaps.map((g) => `- ${g.date} ${g.day}: \`${g.id}\` (${g.format}, ${g.service}) — ${g.title}`).join("\n") : "None unbuilt.",
    "", `## Next actions`, next.map((n) => `- ${n}`).join("\n"), "",
  ].join("\n");
  fs.writeFileSync(path.join(OUT, "learning-report.md"), md);
}

if (AS_JSON) { console.log(JSON.stringify(report, null, 2)); process.exit(0); }
console.log(`\nADI learning report — ${TODAY}\n`);
console.log(`Data        retention: ${retention ? retention.file : "none"} | analytics: ${analytics ? analytics.file : "none"} | projects: ${projs.length} | briefs: ${allBriefs.length}`);
if (retention) {
  console.log(`Retention   ${retention.start}% to ${retention.end}% | opening loss ${retention.hook_leak}% (first ${retention.hook_window}s) | cliffs: ${retention.cliffs.length}`);
  for (const c of retention.cliffs) console.log(`  cliff    -${c.lost}% in ${c.span}s at ${mmss(c.at_seconds)}${c.said ? ` — "${c.said}"` : ""}`);
} else console.log("Retention   no export supplied — nothing invented. Use --retention <studio.csv> [--duration 34] [--transcript srt]");
if (analytics) console.log(`Analytics   ${analytics.count} videos | median CTR ${analytics.ctr_median ?? "n/a"} | median watch ${analytics.avg_view_median ?? "n/a"}%`);
else console.log("Analytics   no export supplied. Use --analytics <file.json> (or connect Google for ./yt analytics)");
if (added.length) { console.log("\nRules written:"); for (const r of added) console.log(`  + ${r.text}`); }
else console.log("\nRules written: none" + (rules.length ? " (already in MEMORY.md)" : " (no data above thresholds)"));
for (const n of notes) console.log(`Note: ${n}`);
for (const w of warnings) console.log(`Warning: ${w}`);
console.log("\nNext unbuilt briefs:");
for (const g of gaps.slice(0, 6)) console.log(`  ${g.date} ${g.day.padEnd(3)} ${g.id.padEnd(24)} ${g.format.padEnd(12)} ${g.title}`);
console.log("\nReport: out/adi/learning-report.md");
console.log("Next: ./yt learn needs real data to add rules. Export from YouTube Studio or pass the flags above.\n");
