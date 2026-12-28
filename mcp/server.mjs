#!/usr/bin/env node
/**
 * ytstack unified MCP server (stdio).
 *
 * One agent connection for:
 *   - 12 local studio tools (Python studio: ideas, full video, upload, autopilot)
 *   -  6 local retention tools (hook score, title lint, retention, dead air, chapters, outliers)
 *   - 11 Aya tools (YouTube Automation Agent, imported directly)
 *   - 15 YouTube channel tools (proxied from the marketing repo's MCP server)
 *   - 12 Google Workspace tools (Gmail, Drive, Calendar, Docs, Sheets, status)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { GOOGLE_TOOLS, callGoogleTool } from "./google-tools.mjs";
import { CLIENT_SECRET_PATH, MARKETING_TOKEN_PATH, findClientSecretPath } from "./google-auth.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

// Load a root .env when present (never override variables already set by the caller).
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let value = m[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[m[1]] = value;
  }
}
loadEnvFile(path.join(ROOT, ".env"));
loadEnvFile(path.join(ROOT, "vendor", "aya", ".env"));

const VENV_PYTHON = process.platform === "win32"
  ? path.join(ROOT, ".venv", "Scripts", "python.exe")
  : path.join(ROOT, ".venv", "bin", "python");
const PYTHON = fs.existsSync(VENV_PYTHON) ? VENV_PYTHON : process.platform === "win32" ? "python" : "python3";
const STUDIO_DIR = path.join(ROOT, "vendor", "studio");

function pythonEnv() {
  const binDir = path.dirname(PYTHON);
  return {
    PYTHONUNBUFFERED: "1",
    PYTHONIOENCODING: "utf-8",
    PATH: `${binDir}${path.delimiter}${process.env.PATH || ""}`,
  };
}

function cleanOutput(text) {
  return String(text || "")
    .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\r/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function runProcess(command, args, { cwd = ROOT, timeoutMs = 180000, env = {} } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env: { ...process.env, ...env },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });
    } catch (error) {
      resolve({ code: -1, stdout: "", stderr: error.message, timedOut: false });
      return;
    }
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    const MAX = 4 * 1024 * 1024;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
        // already gone
      }
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      if (stdout.length < MAX) stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      if (stderr.length < MAX) stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => finish({ code: -1, stdout, stderr: `${stderr}\n${error.message}`, timedOut }));
    child.on("close", (code) => {
      if (timedOut) {
        finish({
          code: 124,
          stdout,
          stderr: `${stderr}\nTimed out after ${Math.round(timeoutMs / 1000)} seconds.`,
          timedOut: true,
        });
      } else {
        finish({ code: code ?? -1, stdout, stderr, timedOut: false });
      }
    });
  });
}

function parseJsonOutput(stdout) {
  const text = String(stdout || "").trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Some tools print a short notice before or after the JSON.
  }
  const starts = [text.indexOf("{"), text.indexOf("[")].filter((i) => i >= 0).sort((a, b) => a - b);
  for (const start of starts) {
    try {
      return JSON.parse(text.slice(start));
    } catch {
      // try the other one
    }
  }
  return null;
}

function resolveUserFile(input, label = "file") {
  if (!input || typeof input !== "string") throw new Error(`${label} path is required.`);
  let p = input.replace(/^~(?=$|\/)/, process.env.HOME || "");
  if (!path.isAbsolute(p)) p = path.join(ROOT, p);
  p = path.resolve(p);
  if (!fs.existsSync(p)) throw new Error(`${label} not found: ${p}`);
  if (!fs.statSync(p).isFile()) throw new Error(`${label} is not a file: ${p}`);
  return p;
}

async function runPython(script, args, options = {}) {
  const result = await runProcess(PYTHON, [script, ...args], options);
  if (result.code !== 0) {
    throw new Error(cleanOutput(result.stderr || result.stdout) || `${path.basename(script)} failed with code ${result.code}`);
  }
  return result.stdout;
}

const HOOKSCORE = path.join(ROOT, "vendor", "retention", "skills", "yt-script", "hookscore.py");
const TITLE_LINT = path.join(ROOT, "vendor", "retention", "skills", "yt-package", "title.py");
const RETENTION = path.join(ROOT, "vendor", "retention", "skills", "yt-retention", "retention.py");
const DEADAIR = path.join(ROOT, "vendor", "retention", "skills", "yt-edit", "deadair.py");
const CHAPTERS = path.join(ROOT, "vendor", "retention", "skills", "yt-chapters", "chapters.py");
const SWIPE = path.join(ROOT, "vendor", "retention", "skills", "yt-viral", "swipe.py");

async function studioCommand(args, { long = false } = {}) {
  const result = await runProcess(PYTHON, ["-m", "ytauto", ...args], {
    cwd: STUDIO_DIR,
    env: pythonEnv(),
    timeoutMs: long ? 900000 : 180000,
  });
  const output = cleanOutput(result.stdout);
  if (result.code !== 0) {
    throw new Error(cleanOutput(result.stderr) || output || `ytauto ${args.join(" ")} failed with code ${result.code}`);
  }
  return output;
}

async function studioJsonOrText(args, options) {
  const output = await studioCommand(args, options);
  const parsed = parseJsonOutput(output);
  return parsed ?? { ok: true, output };
}

function studioOutput(result) {
  return { ok: true, output: cleanOutput(result) };
}

// ───────────────────────── Local tool definitions ─────────────────────────

const LOCAL_TOOLS = [
  // Retention and packaging tools (6)
  {
    name: "yt_hook_score",
    description:
      "Score one or more YouTube hooks with the retention pack's five-property panel (specificity, address, stakes, curiosity, brevity). Accepts a single hook or an array. A low score is a reason to rewrite; a high score is not a promise of views.",
    inputSchema: {
      type: "object",
      properties: {
        hook: { type: "string", description: "One hook line (first 15 seconds of a Short or the opening of a long video)" },
        hooks: { type: "array", items: { type: "string" }, description: "Several hook variants to rank" },
      },
    },
  },
  {
    name: "yt_title_thumbnail_lint",
    description:
      "Lint a YouTube title together with its thumbnail text before publishing. Checks length (hard 100, desktop ~60, mobile ~40), vague words, repetition between title and thumbnail, and missing specifics.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Proposed video title" },
        thumbnailText: { type: "string", description: "Optional words on the thumbnail (usually 2-4 words)" },
      },
      required: ["title"],
    },
  },
  {
    name: "yt_analyze_retention",
    description:
      "Read a YouTube Studio audience-retention CSV export and report hook leak, steep cliffs and middle slide. Optionally pass an SRT transcript to show what was said at each cliff. Export path: Studio → Analytics → a video → Engagement → audience-retention chart → Download → Audience retention.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "Path to the retention CSV (workspace-relative or absolute)" },
        transcript: { type: "string", description: "Optional path to an SRT transcript" },
      },
      required: ["file"],
    },
  },
  {
    name: "yt_edit_dead_air",
    description: "Turn an SRT transcript into an edit decision list: dead air, filler cues and retakes with timecodes.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "Path to the SRT transcript" },
        floor: { type: "number", description: "Minimum silence in seconds to flag (default 0.35)" },
      },
      required: ["file"],
    },
  },
  {
    name: "yt_make_chapters",
    description: "Generate YouTube chapters from an SRT transcript and validate them against YouTube's chapter rules so they actually render.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "Path to the SRT transcript" },
        target: { type: "number", description: "Target chapter length in seconds (default 8; aim for at least 10s separators)" },
      },
      required: ["file"],
    },
  },
  {
    name: "yt_find_viral_outliers",
    description:
      "Rank collected niche videos by how far each one beat its own channel's median views (outlier multiple), not by raw views. Input is a JSON array of collected videos with channel/median/view fields as described by the retention pack's swipe.py.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "Path to collected.json" },
        min: { type: "number", description: "Minimum outlier multiple (default 1.5)" },
      },
      required: ["file"],
    },
  },

  // Studio tools (12)
  {
    name: "studio_doctor",
    description: "Check the Python video studio's health: FFmpeg, providers, API keys and YouTube connection.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "studio_ideas",
    description:
      "Generate scored, original video ideas for the configured channel (free offline writer by default, live trend signals when a YouTube API key is configured). Can also list saved ideas.",
    inputSchema: {
      type: "object",
      properties: {
        count: { type: "number", description: "How many ideas (default 10)" },
        format: { type: "string", enum: ["short", "long"], description: "Target format" },
        hint: { type: "string", description: "Optional topic hint" },
        noTrends: { type: "boolean", description: "Skip live trend research" },
        listSaved: { type: "boolean", description: "List saved ideas instead of generating new ones" },
      },
    },
  },
  {
    name: "studio_new_project",
    description: "Create a video project from a saved idea ID or a title. Then use studio_run to make the script, images, voices, edit, thumbnail and SEO.",
    inputSchema: {
      type: "object",
      properties: {
        ideaId: { type: "number", description: "Saved idea ID (from studio_ideas)" },
        title: { type: "string", description: "Project title when not using an idea ID" },
        format: { type: "string", enum: ["short", "long"], description: "short = vertical 9:16, long = horizontal 16:9" },
        both: { type: "boolean", description: "Export both 9:16 and 16:9" },
      },
    },
  },
  {
    name: "studio_today",
    description:
      "Create today's complete faceless video end to end with the free local providers: idea → script → characters → images → voices → FFmpeg edit → thumbnail → SEO. Stops before upload for your review. Long-running: can take several minutes.",
    inputSchema: {
      type: "object",
      properties: {
        format: { type: "string", enum: ["short", "long"], description: "short = vertical Short, long = 16:9 video" },
        hint: { type: "string", description: "Optional topic hint" },
      },
    },
  },
  {
    name: "studio_run",
    description:
      "Run pipeline stages for an existing project. Stage names include research, script, characters, images, video, voice, edit, thumbnail, seo. Omit stages to run the full pipeline. Long-running.",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Project ID" },
        stages: { type: "array", items: { type: "string" }, description: "Stages to run (omit for all)" },
      },
      required: ["project"],
    },
  },
  {
    name: "studio_show",
    description: "Show one project's full record as JSON (script, files, SEO, upload state). Uses the latest project when project is omitted.",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Optional project ID (default: latest)" },
      },
    },
  },
  {
    name: "studio_projects",
    description: "List all video projects in the Python studio with status, title and creation time.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "studio_approve",
    description: "Mark a rendered project as approved for upload after you have watched it. This does not upload anything by itself.",
    inputSchema: {
      type: "object",
      properties: { project: { type: "string", description: "Project ID" } },
      required: ["project"],
    },
  },
  {
    name: "studio_upload",
    description:
      "Upload a project's rendered video to YouTube (private by default). Public or scheduled uploads require confirmPublic=true, which should only be set after the user explicitly approves publishing.",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Project ID" },
        privacy: { type: "string", enum: ["private", "unlisted", "public"], description: "Default private" },
        publishAt: { type: "string", description: "Optional ISO 8601 schedule time with offset; makes the video public at that time" },
        aspect: { type: "string", enum: ["9:16", "16:9"], description: "Which rendered aspect to upload" },
        confirmPublic: { type: "boolean", description: "Must be true to upload as public or scheduled" },
      },
      required: ["project"],
    },
  },
  {
    name: "studio_schedule",
    description: "Set the public publish time of an already-uploaded private project video. Requires confirmPublic=true.",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string", description: "Project ID" },
        publishAt: { type: "string", description: "ISO 8601 date-time with offset" },
        confirmPublic: { type: "boolean", description: "Must be true to schedule public release" },
      },
      required: ["project", "publishAt", "confirmPublic"],
    },
  },
  {
    name: "studio_analytics",
    description: "Read channel and per-video YouTube analytics for the connected channel through the Python studio.",
    inputSchema: {
      type: "object",
      properties: { days: { type: "number", description: "Lookback window in days (default 28)" } },
    },
  },
  {
    name: "studio_autopilot",
    description:
      "Manage the Python studio's daily autopilot: status, run now, on (daily at the given time and time zone) or off. The machine must stay on for scheduled runs.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["status", "run", "on", "off"], description: "Autopilot action" },
        time: { type: "string", description: "Daily run time HH:MM (for action=on)" },
        tz: { type: "string", description: "IANA time zone, e.g. America/New_York (for action=on)" },
      },
      required: ["action"],
    },
  },
];

const LOCAL_HANDLERS = {
  // Retention tools
  async yt_hook_score(args) {
    const list = [];
    if (typeof args.hook === "string" && args.hook.trim()) list.push(args.hook.trim());
    if (Array.isArray(args.hooks)) {
      for (const h of args.hooks) if (typeof h === "string" && h.trim()) list.push(h.trim());
    }
    if (!list.length) throw new Error("Provide hook or hooks.");
    const clean = list.map((h) => h.replace(/[\r\n]+/g, " ").trim()).filter(Boolean);
    let parsed;
    if (clean.length === 1) {
      parsed = parseJsonOutput(await runPython(HOOKSCORE, ["--hook", clean[0], "--json"]));
    } else {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ytstack-hooks-"));
      const file = path.join(dir, "hooks.txt");
      fs.writeFileSync(file, clean.join("\n") + "\n", "utf8");
      try {
        parsed = parseJsonOutput(await runPython(HOOKSCORE, [file, "--json"]));
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
    return parsed ?? { ok: true };
  },
  async yt_title_thumbnail_lint(args) {
    if (!args.title) throw new Error("title is required.");
    const cliArgs = ["--title", String(args.title)];
    if (args.thumbnailText) cliArgs.push("--thumb", String(args.thumbnailText));
    cliArgs.push("--json");
    const parsed = parseJsonOutput(await runPython(TITLE_LINT, cliArgs));
    return parsed ?? { ok: true };
  },
  async yt_analyze_retention(args) {
    const file = resolveUserFile(args.file, "file");
    const cliArgs = [file, "--json"];
    if (args.transcript) cliArgs.push("--transcript", resolveUserFile(args.transcript, "transcript"));
    const parsed = parseJsonOutput(await runPython(RETENTION, cliArgs));
    return parsed ?? { ok: true };
  },
  async yt_edit_dead_air(args) {
    const file = resolveUserFile(args.file, "file");
    const cliArgs = [file, "--json"];
    if (args.floor !== undefined && args.floor !== null) cliArgs.push("--floor", String(Number(args.floor) || 0.35));
    const parsed = parseJsonOutput(await runPython(DEADAIR, cliArgs));
    return parsed ?? { ok: true };
  },
  async yt_make_chapters(args) {
    const file = resolveUserFile(args.file, "file");
    const cliArgs = [file, "--json"];
    if (args.target !== undefined && args.target !== null) cliArgs.push("--target", String(Number(args.target) || 8));
    const parsed = parseJsonOutput(await runPython(CHAPTERS, cliArgs));
    return parsed ?? { ok: true };
  },
  async yt_find_viral_outliers(args) {
    const file = resolveUserFile(args.file, "file");
    const cliArgs = [file, "--json"];
    if (args.min !== undefined && args.min !== null) cliArgs.push("--min", String(Number(args.min) || 1.5));
    const parsed = parseJsonOutput(await runPython(SWIPE, cliArgs));
    return parsed ?? { ok: true };
  },

  // Studio tools
  async studio_doctor() {
    return studioOutput(await studioCommand(["doctor"]));
  },
  async studio_ideas(args) {
    const cliArgs = ["ideas"];
    if (args.listSaved) {
      cliArgs.push("--list");
    } else {
      cliArgs.push("-n", String(Math.min(30, Math.max(1, Number(args.count) || 10))));
      if (args.format) cliArgs.push("--format", args.format);
      if (args.hint) cliArgs.push("--hint", String(args.hint));
      if (args.noTrends) cliArgs.push("--no-trends");
    }
    return studioOutput(await studioCommand(cliArgs));
  },
  async studio_new_project(args) {
    const cliArgs = ["new"];
    if (args.ideaId !== undefined && args.ideaId !== null) cliArgs.push("--idea", String(args.ideaId));
    else if (args.title) cliArgs.push("--title", String(args.title));
    else throw new Error("Provide ideaId or title.");
    if (args.format) cliArgs.push("--format", args.format);
    if (args.both) cliArgs.push("--both");
    return studioOutput(await studioCommand(cliArgs));
  },
  async studio_today(args) {
    const cliArgs = ["today"];
    if (args.format) cliArgs.push("--format", args.format);
    if (args.hint) cliArgs.push("--hint", String(args.hint));
    return { ok: true, output: cleanOutput(await studioCommand(cliArgs, { long: true })) };
  },
  async studio_run(args) {
    if (!args.project) throw new Error("project is required.");
    const stages = Array.isArray(args.stages) ? args.stages.map(String).filter(Boolean) : [];
    return { ok: true, output: cleanOutput(await studioCommand(["run", String(args.project), ...stages], { long: true })) };
  },
  async studio_show(args) {
    const cliArgs = ["show"];
    if (args.project) cliArgs.push(String(args.project));
    return studioJsonOrText(cliArgs);
  },
  async studio_projects() {
    return studioJsonOrText(["projects"]);
  },
  async studio_approve(args) {
    if (!args.project) throw new Error("project is required.");
    return studioOutput(await studioCommand(["approve", String(args.project)]));
  },
  async studio_upload(args) {
    if (!args.project) throw new Error("project is required.");
    const privacy = ["private", "unlisted", "public"].includes(args.privacy) ? args.privacy : "private";
    const wantsPublic = privacy === "public" || Boolean(args.publishAt);
    if (wantsPublic && args.confirmPublic !== true) {
      throw new Error("Refused: public or scheduled upload needs confirmPublic=true after the user explicitly approves publishing.");
    }
    const cliArgs = ["upload", String(args.project), "--privacy", privacy];
    if (args.publishAt) cliArgs.push("--publish-at", String(args.publishAt));
    if (args.aspect) cliArgs.push("--aspect", String(args.aspect));
    if (wantsPublic) cliArgs.push("--yes-public");
    return studioJsonOrText(cliArgs, { long: true });
  },
  async studio_schedule(args) {
    if (!args.project || !args.publishAt) throw new Error("project and publishAt are required.");
    if (args.confirmPublic !== true) {
      throw new Error("Refused: scheduling public release needs confirmPublic=true after the user explicitly approves it.");
    }
    return studioJsonOrText(["schedule", String(args.project), String(args.publishAt), "--yes-public"], { long: true });
  },
  async studio_analytics(args) {
    return studioJsonOrText(["analytics", "--days", String(Math.min(365, Math.max(1, Number(args.days) || 28)))], { long: true });
  },
  async studio_autopilot(args) {
    if (!["status", "run", "on", "off"].includes(args.action)) throw new Error("action must be status, run, on or off.");
    const cliArgs = ["autopilot", args.action];
    if (args.action === "on") {
      if (args.time) cliArgs.push("--time", String(args.time));
      if (args.tz) cliArgs.push("--tz", String(args.tz));
    }
    return studioJsonOrText(cliArgs, { long: args.action === "run" });
  },
};

// ───────────────────────── Aya (YouTube Automation Agent) ─────────────────────────

let ayaModule = null;
let ayaError = null;
try {
  ayaModule = require(path.join(ROOT, "vendor", "aya", "mcp", "server.js"));
} catch (error) {
  ayaError = error;
}
const AYA_TOOLS = ayaModule?.MCP_TOOLS || [];
const AYA_NAMES = new Set(AYA_TOOLS.map((t) => t.name));
let ayaServer = null;
function getAya() {
  if (!ayaModule) {
    throw new Error(
      `The Aya stack is not ready (${ayaError?.message || "unknown load error"}). Run ./tools/setup.sh or npm ci in vendor/aya.`
    );
  }
  if (!ayaServer) ayaServer = new ayaModule.YouTubeAutomationMCPServer();
  return ayaServer;
}

// ───────────────────────── Marketing YouTube MCP (proxied child) ─────────────────────────

const MARKETING_SERVER = path.join(ROOT, "vendor", "marketing", "server.js");
let marketingClient = null;
let marketingTools = [];
let marketingConnecting = null;

function childEnv() {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string") env[key] = value;
  }
  env.YOUTUBE_MCP_CREDENTIALS = findClientSecretPath() || CLIENT_SECRET_PATH;
  env.YOUTUBE_MCP_TOKEN = MARKETING_TOKEN_PATH;
  return env;
}

async function connectMarketing() {
  if (marketingClient) return marketingClient;
  if (marketingConnecting) return marketingConnecting;
  marketingConnecting = (async () => {
    const client = new Client({ name: "ytstack-youtube-proxy", version: "1.0.0" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [MARKETING_SERVER],
      cwd: path.join(ROOT, "vendor", "marketing"),
      env: childEnv(),
      stderr: "ignore",
    });
    await client.connect(transport);
    const listed = await client.listTools();
    marketingTools = listed.tools || [];
    marketingClient = client;
    return client;
  })();
  try {
    return await marketingConnecting;
  } finally {
    marketingConnecting = null;
  }
}

async function callMarketingTool(name, args) {
  let client = await connectMarketing();
  try {
    return await client.callTool({ name, arguments: args || {} });
  } catch (firstError) {
    // Child may have stopped; reconnect once.
    try {
      await client.close().catch(() => {});
    } catch {
      // ignore
    }
    marketingClient = null;
    client = await connectMarketing();
    return await client.callTool({ name, arguments: args || {} });
  }
}

// ───────────────────────── MCP wiring ─────────────────────────

const server = new Server(
  { name: "ytstack", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [...LOCAL_TOOLS, ...AYA_TOOLS, ...marketingTools, ...GOOGLE_TOOLS],
}));

function ok(result) {
  const text = typeof result === "string" ? result : JSON.stringify(result ?? { ok: true }, null, 2);
  return { content: [{ type: "text", text }] };
}

function fail(error) {
  return {
    content: [{ type: "text", text: `Error: ${error?.message || String(error)}` }],
    isError: true,
  };
}

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const name = request.params?.name;
  const args = request.params?.arguments || {};
  try {
    if (GOOGLE_TOOLS.some((t) => t.name === name)) {
      return ok(await callGoogleTool(name, args));
    }
    if (AYA_NAMES.has(name)) {
      return ok(await getAya().callTool(name, args));
    }
    if (LOCAL_HANDLERS[name]) {
      return ok(await LOCAL_HANDLERS[name](args));
    }
    if (marketingTools.some((t) => t.name === name)) {
      return await callMarketingTool(name, args);
    }
    throw new Error(`Unknown tool: ${name}`);
  } catch (error) {
    return fail(error);
  }
});

let shuttingDown = false;
async function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    if (ayaServer) await ayaServer.close();
  } catch {
    // ignore
  }
  try {
    if (marketingClient) await marketingClient.close();
  } catch {
    // ignore
  }
  process.exit(code);
}

async function main() {
  try {
    await connectMarketing();
  } catch (error) {
    console.error(`[ytstack] YouTube channel tools failed to start: ${error.message}`);
  }
  const transport = new StdioServerTransport();
  await server.connect(transport);
  const total = LOCAL_TOOLS.length + AYA_TOOLS.length + marketingTools.length + GOOGLE_TOOLS.length;
  console.error(
    `ytstack MCP ready: ${total} tools (${LOCAL_TOOLS.length} local, ${AYA_TOOLS.length} Aya, ${marketingTools.length} YouTube channel, ${GOOGLE_TOOLS.length} Google Workspace).`
  );
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(`[ytstack] Fatal: ${error.message}`);
    process.exit(1);
  });
}
