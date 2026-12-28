#!/usr/bin/env node
/**
 * Quality gate for one studio project, run before the user approves or uploads.
 *
 *   ./yt gate [project] [--json]
 *
 * Blocks when the hook is weak, the title/thumbnail pair fails, the video is
 * missing or wrong, or the thumbnail is missing. Warnings flag soft issues.
 * The human checks (watch, facts, originality, AI disclosure) are printed too.
 *
 * Reads thresholds from channel/plan.json and writes qa_report.json inside the
 * project folder. Exit code 1 on a blocked gate.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJECTS_DIR = path.join(ROOT, "vendor", "studio", "projects");
const PLAN_PATH = path.join(ROOT, "channel", "plan.json");
const HOOK_SCORER = path.join(ROOT, "vendor", "retention", "skills", "yt-script", "hookscore.py");
const TITLE_LINT = path.join(ROOT, "vendor", "retention", "skills", "yt-package", "title.py");
const VENV_PY = process.platform === "win32"
  ? path.join(ROOT, ".venv", "Scripts", "python.exe")
  : path.join(ROOT, ".venv", "bin", "python");
const PYTHON = fs.existsSync(VENV_PY) ? VENV_PY : process.platform === "win32" ? "python" : "python3";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const projectArg = args.find((a) => !a.startsWith("-"));

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

const plan = readJson(PLAN_PATH, {});
const gateCfg = {
  hook_min: 55,
  hook_strong: 72,
  title_min: 70,
  block_on_duplicate_title_thumb: true,
  require_thumbnail: true,
  ...(plan.quality_gate || {}),
};
const pkg = plan.packaging || {};
const fmtCfg = plan.format || {};
const shortCfg = { hard_seconds: [8, 180], ideal_seconds: [25, 45], ...(fmtCfg.short || {}) };
const longCfg = { hard_seconds: [60, 3600], ideal_seconds: [360, 900], ...(fmtCfg.long || {}) };

function latestProjectId() {
  if (!fs.existsSync(PROJECTS_DIR)) return null;
  const dirs = fs
    .readdirSync(PROJECTS_DIR)
    .map((name) => ({ name, full: path.join(PROJECTS_DIR, name) }))
    .filter((d) => fs.existsSync(path.join(d.full, "project.json")))
    .sort((a, b) => fs.statSync(b.full).mtimeMs - fs.statSync(a.full).mtimeMs);
  return dirs.length ? dirs[0].name : null;
}

function runJson(script, cliArgs) {
  const r = spawnSync(PYTHON, [script, ...cliArgs], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error((r.stderr || r.stdout || "scorer failed").trim().split("\n").slice(-2).join(" "));
  }
  return JSON.parse(r.stdout);
}

function fail(message) {
  if (asJson) console.log(JSON.stringify({ gate: "fail", blockers: [message], warnings: [] }, null, 2));
  else console.error(`Gate could not run: ${message}`);
  process.exit(1);
}

function emit(report) {
  const projDir = path.join(PROJECTS_DIR, report.project.id);
  try {
    fs.writeFileSync(path.join(projDir, "qa_report.json"), JSON.stringify(report, null, 2) + "\n");
  } catch {
    // The gate result still prints if the report cannot be saved.
  }
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.gate === "pass" ? 0 : 1;
    return;
  }
  console.log(`\nQuality gate: ${report.project.id}  "${report.project.title}"  (${report.project.format})`);
  console.log(`Hook:  ${report.hook.verdict}/100 ${report.hook.band}  "${report.hook.text}"`);
  console.log(`Title: ${report.title.score}/100  "${report.title.text}"  thumb: "${report.title.thumb}"`);
  console.log(`Video: ${report.video.detail}`);
  console.log("");
  for (const b of report.blockers) console.log(`  BLOCK  ${b}`);
  for (const w of report.warnings) console.log(`  WARN   ${w}`);
  if (!report.blockers.length && !report.warnings.length) console.log("  All automatic checks passed.");
  console.log("\nHuman checks (the gate cannot judge these):");
  for (const h of report.human_checks) console.log(`  [ ] ${h}`);
  console.log(`\nGate: ${report.gate === "pass" ? "PASS" : "FAIL"} (${report.blockers.length} blocker${report.blockers.length === 1 ? "" : "s"}, ${report.warnings.length} warning${report.warnings.length === 1 ? "" : "s"})`);
  if (report.gate === "fail") {
    console.log("Fix the blockers, rebuild or edit, then run ./yt gate again. Do not approve or upload yet.");
  } else {
    console.log("Next: the user watches the video and says yes. Then: ./yt approve <project>  and  ./yt upload <project>");
  }
  process.exitCode = report.gate === "pass" ? 0 : 1;
}

const projectId = projectArg || latestProjectId();
if (!projectId) fail("no studio projects found. Run ./yt today --format short first.");
const projDir = path.join(PROJECTS_DIR, projectId);
const project = readJson(path.join(projDir, "project.json"));
if (!project) fail(`project not found: ${projectId}`);

const format = project.format === "long" ? "long" : "short";
const cfg = format === "long" ? longCfg : shortCfg;
const blockers = [];
const warnings = [];

// ---- Video file ----
const outputs = (project.render && project.render.outputs) || {};
let videoKey = null;
for (const key of Object.keys(outputs)) {
  const o = outputs[key] || {};
  const vertical = Number(o.height) > Number(o.width);
  if ((format === "short" && vertical) || (format === "long" && !vertical)) videoKey = key;
}
if (!videoKey && Object.keys(outputs).length) videoKey = Object.keys(outputs)[0];
const out = videoKey ? outputs[videoKey] : null;
const videoFile = out && out.file ? path.resolve(projDir, out.file) : null;
const videoExists = Boolean(videoFile && fs.existsSync(videoFile));
const width = Number(out && out.width) || 0;
const height = Number(out && out.height) || 0;
const duration = Number(out && out.duration) || Number(project.render && project.render.timeline && project.render.timeline.duration) || 0;
let videoDetail = "missing";

if (!videoExists) {
  blockers.push("No rendered video file found. Run the edit stage or rebuild the video.");
} else {
  const vertical = height > width;
  const sizeMb = fs.statSync(videoFile).size / (1024 * 1024);
  videoDetail = `${path.relative(ROOT, videoFile)} · ${width}x${height} · ${duration.toFixed(1)}s · ${sizeMb.toFixed(1)} MB`;
  if (format === "short" && !vertical) blockers.push("A Short must be vertical (9:16). This file is not.");
  if (format === "long" && vertical) blockers.push("A long video should be horizontal (16:9). This file is vertical.");
  if (duration < cfg.hard_seconds[0] || duration > cfg.hard_seconds[1]) {
    blockers.push(`Duration ${duration.toFixed(1)}s is outside the allowed ${cfg.hard_seconds[0]} to ${cfg.hard_seconds[1]}s for a ${format}.`);
  } else if (duration < cfg.ideal_seconds[0] || duration > cfg.ideal_seconds[1]) {
    warnings.push(`Duration ${duration.toFixed(1)}s is outside the ideal ${cfg.ideal_seconds[0]} to ${cfg.ideal_seconds[1]}s. Short and tight usually wins.`);
  }
}

// ---- Hook ----
const hookText = String((project.script && project.script.hook) || "").trim();
let hookResult = { text: hookText, verdict: 0, band: "UNKNOWN", properties: {} };
if (!hookText) {
  blockers.push("No hook found in the script.");
} else {
  try {
    const scored = runJson(HOOK_SCORER, ["--hook", hookText, "--json"])[0];
    hookResult = { text: hookText, verdict: scored.verdict, band: scored.band, properties: scored.properties, formula: scored.formula };
    if (scored.verdict < gateCfg.hook_min) {
      blockers.push(`Hook score ${scored.verdict} (${scored.band}) is below ${gateCfg.hook_min}. Rewrite the first line: make it specific, add a stake and a reason to keep watching.`);
    } else if (scored.verdict < gateCfg.hook_strong) {
      warnings.push(`Hook is workable (${scored.verdict}) but not strong (${gateCfg.hook_strong}+). Try one better line.`);
    }
  } catch (e) {
    blockers.push(`Could not score the hook: ${e.message}`);
  }
}

// ---- Title and thumbnail text ----
const titleText = String((project.seo && project.seo.title) || project.title || "").trim();
const thumbText = String((project.thumbnail && project.thumbnail.text) || (project.seo && project.seo.thumbnail_text) || "").trim();
let titleResult = { text: titleText, thumb: thumbText, score: 0, issues: [], good: [] };
if (!titleText) {
  blockers.push("No title found.");
} else {
  if (titleText.length > (pkg.title_max_chars || 100)) blockers.push(`Title is ${titleText.length} characters; YouTube's hard limit is ${pkg.title_max_chars || 100}.`);
  if (gateCfg.require_thumbnail) {
    if (!thumbText) blockers.push("No thumbnail text found.");
    const thumbFile = project.thumbnail && project.thumbnail.jpg ? path.resolve(projDir, project.thumbnail.jpg) : null;
    if (!thumbFile || !fs.existsSync(thumbFile)) blockers.push("No thumbnail image found. Run the thumbnail stage.");
  }
  try {
    const lintArgs = ["--title", titleText, "--json"];
    if (thumbText) lintArgs.push("--thumb", thumbText);
    const lint = runJson(TITLE_LINT, lintArgs)[0];
    titleResult = { text: titleText, thumb: thumbText, score: lint.score, chars: lint.chars, issues: lint.issues || [], good: lint.good || [] };
    if (lint.score < gateCfg.title_min) blockers.push(`Title score ${lint.score} is below ${gateCfg.title_min}. Fix the title or thumbnail text.`);
    for (const issue of lint.issues || []) {
      const kind = Array.isArray(issue) ? issue[0] : issue.kind;
      const message = Array.isArray(issue) ? issue[1] : issue.message;
      if (kind === "duplicate" && gateCfg.block_on_duplicate_title_thumb) blockers.push(`Title repeats the thumbnail text: ${message}`);
      else if (kind === "duplicate") warnings.push(`Title repeats the thumbnail text: ${message}`);
      else if (kind === "length") blockers.push(`Title too long: ${message}`);
      else warnings.push(`Title note (${kind}): ${message}`);
    }
  } catch (e) {
    blockers.push(`Could not lint the title: ${e.message}`);
  }
}

// ---- Soft SEO warnings ----
const desc = String((project.seo && project.seo.description) || "").trim();
if (desc.length < (pkg.description_min_chars || 80)) warnings.push(`Description is short (${desc.length} characters). Add 2 to 3 useful lines.`);
const tags = Array.isArray(project.seo && project.seo.tags) ? project.seo.tags : [];
if (!tags.length) warnings.push("No tags found in the SEO block.");

const humanChecks = [
  "Watch the whole video. Would a customer keep watching to the end?",
  "Check every fact, price, certification and claim against adicommunications.co.uk. Say 'from' before prices.",
  "Do we have rights to all footage and audio? Did the customer agree to be filmed?",
  "Does the video point to one service page and give the phone number? No keyword stuffing.",
  pkg.realistic_ai_label_needed
    ? "Set the AI-use disclosure at upload (realistic synthetic content needs it)."
    : `Film of real jobs needs no realistic-AI label. For animated explainers keep this note: "${pkg.ai_note || "Made with AI tools."}"`,
  "Publish only after the user says yes. Never make a video public without explicit approval.",
];

const report = {
  generated_at: new Date().toISOString(),
  gate: blockers.length ? "fail" : "pass",
  project: { id: projectId, title: project.title || titleText, format },
  thresholds: { hook_min: gateCfg.hook_min, title_min: gateCfg.title_min },
  hook: hookResult,
  title: titleResult,
  video: { file: videoFile ? path.relative(ROOT, videoFile) : null, width, height, duration_sec: duration, detail: videoDetail },
  blockers,
  warnings,
  human_checks: humanChecks,
};
emit(report);
