#!/usr/bin/env node
/**
 * ytstack command line. One entry point for all four stacks plus Google Workspace.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { tokenSummary, rel } from "../mcp/google-auth.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MCP_SERVER = path.join(ROOT, "mcp", "server.mjs");
const AYA_CLI = path.join(ROOT, "vendor", "aya", "bin", "cli.js");
const STUDIO_DIR = path.join(ROOT, "vendor", "studio");
const VENV_PYTHON = process.platform === "win32"
  ? path.join(ROOT, ".venv", "Scripts", "python.exe")
  : path.join(ROOT, ".venv", "bin", "python");
const PYTHON = fs.existsSync(VENV_PYTHON) ? VENV_PYTHON : process.platform === "win32" ? "python" : "python3";

const AYA_NAMES = new Set([
  "get_pipeline_status", "list_channel_recipes", "ingest_source_url", "create_content_idea",
  "propose_shorts", "build_export_pack", "get_run_receipt", "list_opportunities",
  "check_retention", "generate_strategy", "get_content_calendar",
]);

const RETENTION_SCRIPTS = {
  hook: "yt-script/hookscore.py",
  "title-lint": "yt-package/title.py",
  "lint-title": "yt-package/title.py",
  retention: "yt-retention/retention.py",
  deadair: "yt-edit/deadair.py",
  chapters: "yt-chapters/chapters.py",
  swipe: "yt-viral/swipe.py",
};

const STUDIO_SHORTCUTS = new Set([
  "ideas", "today", "new", "run", "projects", "show", "approve", "estimate", "approve-cost",
  "upload", "schedule", "analytics", "autopilot", "script", "voice", "edit", "generate", "seo", "thumbnail",
]);

const HELP = `
ytstack — ADI Communications content engine on four open-source YouTube stacks, one command and one MCP server

SETUP AND STATUS
  ./yt setup                         Install Node and Python dependencies
  ./yt doctor                        Check runtimes, deps, tools and Google connection
  ./yt status                        Show the current stack status
  ./yt tools [--json]                List all MCP tools (56)
  ./yt skills [list|read <name>]     Browse the merged skill library

GOOGLE AND YOUTUBE SIGN-IN
  ./yt connect                       One Google sign-in for YouTube + Workspace
  ./yt connect --manual              Same, but paste the redirect URL (headless/remote)
  ./yt connect --url-only            Print the Google sign-in URL and exit
  ./yt connect --client-secret FILE  Copy a downloaded OAuth client JSON, then sign in
  ./yt google status                 Show token and service readiness
  ./yt google disconnect [--yes]     Delete saved Google tokens

MAKE VIDEOS (Python studio, free local providers by default)
  ./yt today --format short          Idea -> script -> visuals -> voice -> edit -> SEO
  ./yt ideas -n 10 --hint "topic"    Scored video ideas
  ./yt new --idea 1 --format short   Create a project from an idea
  ./yt run <project> [stages...]     Run pipeline stages (default: all)
  ./yt show [project]                Show a project as JSON
  ./yt projects                      List projects
  ./yt gate [project]               Quality gate before upload: hook, title, video, checklist
  ./yt approve <project>             Approve a rendered video for upload
  ./yt upload <project> [--privacy private|unlisted|public] [--publish-at ISO] [--yes-public]
  ./yt schedule <project> <ISO> --yes-public
  ./yt analytics [--days 28]         Channel and per-video analytics
  ./yt autopilot status|on|off|run [--time HH:MM --tz Zone]
  ./yt studio <anything>             Full Python studio CLI (ytauto) passthrough
  ./yt ui                            Open the unified ytstack web panel at http://localhost:8787
  ./yt dashboard                     Open the studio dashboard at http://localhost:8000

AYA STACK (Node studio: recipes, storyboards, source-to-video, export packs)
  ./yt aya recipes                   List built-in channel recipes
  ./yt aya storyboard [file.txt] --vertical
  ./yt aya create "topic" --short --recipe faceless-history
  ./yt aya receipt <productionId>
  ./yt aya <anything>                Full Aya CLI passthrough
  ./yt video <anything>              Alias for ./yt aya

RETENTION AND PACKAGING TOOLS (no API key)
  ./yt hook "your opening line" [more hooks...]
  ./yt title-lint --title "..." --thumb "2-4 WORDS"
  ./yt retention path/to/retention.csv [--transcript transcript.srt]
  ./yt deadair path/to/transcript.srt [--floor 0.35]
  ./yt chapters path/to/transcript.srt [--target 8]
  ./yt swipe path/to/collected.json [--min 2.0]

AGENTS
  ./yt mcp                           Start the unified stdio MCP server
  ./yt codex [args...]               Codex CLI via OpenRouter (free model), MCP tools attached
  ./yt gate [project] [--json]       Check a build before upload (see STRATEGY.md)

ADI COMMUNICATIONS CONTENT ENGINE
  ./yt adi services                  List the 13 services and brief counts
  ./yt adi keywords [--service s]    Keyword clusters, questions, worldwide keywords and target page
  ./yt adi coverage                  Service area, all 108 UK counties, worldwide rule
  ./yt adi briefs [--service s] [--format film|talking-head|animation|long]
  ./yt adi brief <id>                Full brief: hook, title, thumb, keywords, beats, description
  ./yt adi calendar [--weeks 4]      Weekly calendar across services and formats
  ./yt adi shootlist --service s    On-site shot list and on-camera questions
  ./yt adi export                    Write out/adi/{briefs.json,keywords.csv,calendar.md}
  ./yt adi check                     Re-score every hook (55+) and title (70+)
  ./yt adi make <animation-id>       Build an animated Short from an ADI brief (then ./yt gate)
  ./yt learn [--days 7] [--weekly]   Diagnostic loop: rules from real retention/analytics, next gaps
      [--retention file.csv [--transcript srt] [--duration 34]] [--analytics file.json] [--no-write] [--json]
  ./yt swarm run [--weekly] [--shorts N] [--long N] [--build]
                                     Coordinator + 5 workers: @GapHunter, @RetentionDoctor,
                                     @LongFormStudio, @ShortsFactory, @ChannelArchitect (draft only)
  ./yt swarm agents | status         List worker roles / show queue and last run

Examples
  ./yt connect --manual
  ./yt today --format short --hint "why remote workers lose focus at 2pm"
  ./yt hook "You lose 2 hours every day and do not notice"
  ./yt aya storyboard shots.txt --vertical
  ./yt tools
`.trim();

function run(command, args, { cwd = ROOT, env = {} } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) {
    console.error(`Error: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

function pythonEnv() {
  const binDir = path.dirname(PYTHON);
  return {
    PYTHONUNBUFFERED: "1",
    PYTHONIOENCODING: "utf-8",
    PATH: `${binDir}${path.delimiter}${process.env.PATH || ""}`,
  };
}

function runStudio(args) {
  return run(PYTHON, ["-m", "ytauto", ...args], { cwd: STUDIO_DIR, env: pythonEnv() });
}

function runAya(args) {
  // Run from the workspace root so file arguments like examples/shots.txt resolve as typed.
  return run(process.execPath, [AYA_CLI, ...args], { cwd: ROOT });
}

function runGoogleAuth(args) {
  return run(process.execPath, [path.join(ROOT, "mcp", "google-auth.mjs"), ...args], { cwd: ROOT });
}

function runRetention(key, args) {
  const script = path.join(ROOT, "vendor", "retention", "skills", RETENTION_SCRIPTS[key]);
  return run(PYTHON, [script, ...args], { cwd: ROOT });
}

async function withMcpClient(fn) {
  const client = new Client({ name: "yt-cli", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [MCP_SERVER],
    cwd: ROOT,
    stderr: "ignore",
  });
  await client.connect(transport);
  try {
    return await fn(client);
  } finally {
    await client.close().catch(() => {});
  }
}

function groupOf(name) {
  if (name === "google_status" || /^(gmail|drive|calendar|docs|sheets)_/.test(name)) return "Google Workspace";
  if (name.startsWith("studio_")) return "Studio (local Python)";
  if (name.startsWith("yt_")) return "Retention and packaging (local)";
  if (AYA_NAMES.has(name)) return "Aya (Node studio)";
  return "YouTube channel (marketing MCP)";
}

function skillFiles() {
  const dir = path.join(ROOT, "skills");
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".md")) out.push(full);
    }
  };
  walk(dir);
  return out.sort();
}

function isPlaybook(file) {
  const r = rel(file).replace(/\\/g, "/");
  return r.endsWith("/SKILL.md") || r.includes("/sub-skills/");
}

function listSkills() {
  const files = skillFiles();
  const playbooks = files.filter(isPlaybook).length;
  const groups = {};
  for (const file of files) {
    const parts = rel(file).replace(/\\/g, "/").split("/");
    const top = parts[1] || "other";
    const name = parts.slice(1).join("/").replace(/\/SKILL\.md$/, "").replace(/\.md$/, "").replace(/\/SKILL$/, "");
    (groups[top] ||= []).push(name);
  }
  console.log(`Skill library: ${files.length} markdown files (${playbooks} playbooks plus references and templates) in skills/\n`);
  for (const [top, names] of Object.entries(groups)) {
    console.log(`${top} (${names.length})`);
    for (const name of names.sort()) console.log(`  ${name}`);
    console.log();
  }
  console.log("Read one with: ./yt skills read <name>   (for example: ./yt skills read youtube-marketing)");
}

function readSkill(query) {
  if (!query) {
    console.error("Usage: ./yt skills read <name>");
    return 1;
  }
  const files = skillFiles();
  const needle = query.toLowerCase().replace(/^skills\//, "").replace(/\/SKILL\.md$/, "");
  const matches = files.filter((f) => {
    const r = rel(f).toLowerCase().replace(/\\/g, "/").replace(/^skills\//, "").replace(/\/skill\.md$/, "").replace(/\.md$/, "");
    return r === needle || r.endsWith("/" + needle) || r.includes(needle);
  });
  if (!matches.length) {
    console.error(`No skill matched "${query}". Run ./yt skills list.`);
    return 1;
  }
  const file = matches[0];
  console.log(`# ${rel(file)}\n`);
  console.log(fs.readFileSync(file, "utf8"));
  if (matches.length > 1) console.log(`\n(${matches.length - 1} other match(es); use a longer name to narrow it.)`);
  return 0;
}

async function showTools(asJson) {
  const tools = await withMcpClient(async (client) => (await client.listTools()).tools);
  if (asJson) {
    console.log(JSON.stringify(tools.map((t) => ({ name: t.name, group: groupOf(t.name), description: t.description, inputSchema: t.inputSchema })), null, 2));
    return 0;
  }
  const groups = {};
  for (const tool of tools) (groups[groupOf(tool.name)] ||= []).push(tool);
  console.log(`ytstack MCP tools: ${tools.length}\n`);
  for (const [group, list] of Object.entries(groups)) {
    console.log(`${group} (${list.length})`);
    for (const tool of list) {
      const firstLine = String(tool.description || "").split(/\n|\.\s/)[0].slice(0, 105);
      console.log(`  ${tool.name.padEnd(30)} ${firstLine}${firstLine.length >= 105 ? "..." : ""}`);
    }
    console.log();
  }
  return 0;
}

function summaryLines(summary) {
  const lines = [];
  lines.push(`Google OAuth client : ${summary.has_oauth_client ? summary.oauth_client_path : "not found (save it at " + summary.expected_oauth_client_path + ")"}`);
  lines.push(`Google token        : ${summary.has_token ? "saved" + (summary.has_refresh_token ? " (refresh token present)" : " (NO refresh token)") : "not connected"}`);
  if (summary.has_token) {
    lines.push("Google services     : " + Object.entries(summary.services).map(([k, v]) => `${k}=${v ? "ready" : "missing"}`).join(", "));
  }
  lines.push("Next step           : " + (summary.connected ? "ready to use; if a Google call fails, reconnect with ./yt connect" : "./yt connect   (or ./yt connect --manual / --url-only)"));
  return lines;
}

async function status() {
  const summary = tokenSummary();
  let toolCount = "unavailable";
  try {
    toolCount = (await withMcpClient(async (client) => await client.listTools())).tools.length;
  } catch {
    // doctor shows the detailed error
  }
  const skills = skillFiles();
  console.log("ytstack status\n");
  console.log(`Node.js             : ${process.version}`);
  console.log(`Python (studio)     : ${fs.existsSync(VENV_PYTHON) ? rel(VENV_PYTHON) : PYTHON + " (venv missing; run ./yt setup)"}`);
  console.log(`Aya deps            : ${fs.existsSync(path.join(ROOT, "vendor", "aya", "node_modules")) ? "installed" : "missing"}`);
  console.log(`Marketing deps      : ${fs.existsSync(path.join(ROOT, "vendor", "marketing", "node_modules")) ? "installed" : "missing"}`);
  console.log(`MCP tools           : ${toolCount}`);
  console.log(`Skill files         : ${skills.length} markdown (${skills.filter(isPlaybook).length} playbooks)`);
  for (const line of summaryLines(summary)) console.log(line);
  console.log("\nStart here: ./yt tools   |   ./yt connect   |   ./yt today --format short");
  return 0;
}

function check(label, ok, detail, required = true) {
  console.log(`  ${ok ? "OK " : required ? "!! " : "-- "} ${label.padEnd(26)} ${detail}`);
  return ok || !required;
}

async function doctor() {
  console.log("ytstack doctor\n");
  let good = true;
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  good = check("Node.js >= 22", nodeMajor >= 22, process.version) && good;

  const pythonExists = fs.existsSync(VENV_PYTHON);
  const pyCheck = spawnSync(PYTHON, ["-c", "import fastapi, uvicorn, edge_tts, PIL, googleapiclient; print('ok')"], { encoding: "utf8" });
  good = check("Python venv + packages", pythonExists && pyCheck.status === 0, pythonExists ? (pyCheck.status === 0 ? "imports ok" : (pyCheck.stderr || "imports failed").trim().split("\n").pop()) : "missing; run ./yt setup") && good;

  const ffmpeg = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  good = check("FFmpeg", ffmpeg.status === 0, ffmpeg.status === 0 ? ffmpeg.stdout.split("\n")[0] : "not found") && good;

  good = check("Root node_modules", fs.existsSync(path.join(ROOT, "node_modules", "@modelcontextprotocol")), fs.existsSync(path.join(ROOT, "node_modules")) ? "installed" : "missing; run npm install") && good;
  good = check("Aya node_modules", fs.existsSync(path.join(ROOT, "vendor", "aya", "node_modules")), fs.existsSync(path.join(ROOT, "vendor", "aya", "node_modules")) ? "installed" : "missing; run npm ci in vendor/aya") && good;
  good = check("Marketing node_modules", fs.existsSync(path.join(ROOT, "vendor", "marketing", "node_modules")), fs.existsSync(path.join(ROOT, "vendor", "marketing", "node_modules")) ? "installed" : "missing; run npm install in vendor/marketing") && good;

  const skills = skillFiles().length;
  good = check("Skill library", skills > 40, `${skills} markdown files in skills/ (${skillFiles().filter(isPlaybook).length} playbooks)`) && good;

  let tools = 0;
  let mcpError = "";
  try {
    tools = (await withMcpClient(async (client) => (await client.listTools()).tools)).length;
  } catch (error) {
    mcpError = error.message;
  }
  good = check("Unified MCP server", tools === 56, tools === 56 ? "56 tools listed (18 local, 11 Aya, 15 YouTube channel, 12 Google)" : mcpError || `listed ${tools} tools`) && good;

  const summary = tokenSummary();
  check("Google OAuth client", summary.has_oauth_client, summary.has_oauth_client ? summary.oauth_client_path : "not saved yet (optional until you upload or use Workspace)", false);
  check("Google token", summary.connected, summary.connected ? "connected (YouTube + Workspace scopes)" : "not connected (run ./yt connect)", false);

  const studioDoctor = spawnSync(PYTHON, ["-m", "ytauto", "doctor"], { cwd: STUDIO_DIR, env: { ...process.env, ...pythonEnv() }, encoding: "utf8" });
  if (studioDoctor.status === 0) {
    check("Studio self-check", true, "all required checks passed", false);
  } else {
    check("Studio self-check", false, (studioDoctor.stderr || studioDoctor.stdout || "failed").trim().split("\n").pop(), false);
  }

  console.log(good ? "\nCore checks passed." : "\nSome core checks failed. Fix the !! lines above.");
  return good ? 0 : 1;
}

function skillsCommand(args) {
  const [sub = "list", ...rest] = args;
  if (sub === "list") {
    listSkills();
    return 0;
  }
  if (sub === "read") return readSkill(rest.join(" "));
  console.error("Usage: ./yt skills [list|read <name>]");
  return 1;
}

async function main() {
  const [command = "help", ...rest] = process.argv.slice(2);

  if (["help", "-h", "--help"].includes(command)) {
    console.log(HELP);
    return 0;
  }
  if (command === "setup") {
    if (process.platform === "win32") {
      console.error("On Windows run tools/setup.sh from Git Bash or WSL, or run the npm/pip commands listed in README.md.");
      return 1;
    }
    return run("bash", [path.join(ROOT, "tools", "setup.sh")]);
  }
  if (command === "doctor") return doctor();
  if (command === "status") return status();
  if (command === "tools") return showTools(rest.includes("--json"));
  if (command === "skills") return skillsCommand(rest);
  if (command === "mcp") return run(process.execPath, [MCP_SERVER], { cwd: ROOT });

  if (command === "connect") return runGoogleAuth(["connect", ...rest]);
  if (command === "google") {
    const [sub = "status", ...googleRest] = rest;
    if (!["connect", "status", "disconnect"].includes(sub)) {
      console.error("Usage: ./yt google <connect|status|disconnect> [--manual] [--client-secret <file>]");
      return 1;
    }
    return runGoogleAuth([sub, ...googleRest]);
  }

  if (command === "ui" || command === "web") return run(process.execPath, [path.join(ROOT, "ui", "server.mjs"), ...rest], { cwd: ROOT });
  if (command === "codex") return run(process.execPath, [path.join(ROOT, "bin", "codex.mjs"), ...rest], { cwd: ROOT });
  if (command === "gate") return run(process.execPath, [path.join(ROOT, "bin", "gate.mjs"), ...rest], { cwd: ROOT });
  if (command === "adi") return run(process.execPath, [path.join(ROOT, "bin", "adi.mjs"), ...rest], { cwd: ROOT });
  if (command === "learn") return run(process.execPath, [path.join(ROOT, "bin", "learn.mjs"), ...rest], { cwd: ROOT });
  if (command === "swarm") return run(process.execPath, [path.join(ROOT, "bin", "swarm.mjs"), ...rest], { cwd: ROOT });
  if (command === "aya" || command === "video") return runAya(rest);
  if (command === "studio") return runStudio(rest);
  if (command === "dashboard" || command === "serve") return runStudio(["serve", ...rest]);

  if (STUDIO_SHORTCUTS.has(command)) return runStudio([command, ...rest]);

  if (command in RETENTION_SCRIPTS) {
    let args = [...rest];
    if (command === "hook") {
      if (!args.length) {
        console.error('Usage: ./yt hook "your opening line"');
        return 1;
      }
      const hasControl = args.some((a) => a === "--hook" || a === "--json");
      const first = args[0];
      const isExistingFile = !first.startsWith("-") && fs.existsSync(path.resolve(first));
      if (!hasControl && !isExistingFile) args = ["--hook", args.join(" ")];
    } else if (!args.length) {
      console.error(`Usage: ./yt ${command} <input${command === "title-lint" || command === "lint-title" ? " --title ..." : " file"}>`);
      return 1;
    }
    return runRetention(command, args);
  }

  console.error(`Unknown command: ${command}\n`);
  console.log(HELP);
  return 1;
}

main()
  .then((code) => {
    process.exitCode = code ?? 0;
  })
  .catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  });
