#!/usr/bin/env node
/**
 * Run OpenAI's open-source Codex CLI through OpenRouter (free model by default),
 * with the ytstack MCP server (56 tools) attached.
 *
 *   ./yt codex                     interactive agent
 *   ./yt codex exec "do a task"    one-shot task
 *   ./yt codex mcp list            check the attached tools
 *   YT_CODEX_MODEL=... ./yt codex  choose another model
 *
 * Needs one environment value: OPENROUTER_API_KEY (or it in the root .env).
 * The key is passed to Codex through the environment and is never saved.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE = path.join(ROOT, "codex", "config.toml.template");
const CODEX_HOME = path.join(ROOT, ".codex-home");
const CODEX_BIN = path.join(ROOT, "node_modules", "@openai", "codex", "bin", "codex.js");
const DEFAULT_MODEL = "z-ai/glm-5.3:free";

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || m[1].startsWith("#")) continue;
    if (process.env[m[1]] !== undefined) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[m[1]] = value;
  }
}

function tomlEsc(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

loadEnvFile(path.join(ROOT, ".env"));
loadEnvFile(path.join(ROOT, "vendor", "aya", ".env"));

const args = process.argv.slice(2);

if (!fs.existsSync(CODEX_BIN)) {
  console.error("Codex CLI is not installed. Run: npm install");
  process.exit(1);
}
if (!fs.existsSync(TEMPLATE)) {
  console.error(`Missing config template: ${TEMPLATE}`);
  process.exit(1);
}

const model = process.env.YT_CODEX_MODEL || DEFAULT_MODEL;
const template = fs.readFileSync(TEMPLATE, "utf8");
const config = template.replaceAll("__ROOT__", tomlEsc(ROOT)).replaceAll("__MODEL__", tomlEsc(model));
fs.mkdirSync(CODEX_HOME, { recursive: true, mode: 0o700 });
fs.writeFileSync(path.join(CODEX_HOME, "config.toml"), config, { mode: 0o600 });

const infoOnly = args.length === 0
  ? false
  : ["-h", "--help", "-V", "--version", "help", "mcp", "doctor"].includes(args[0]);

if (!infoOnly && !process.env.OPENROUTER_API_KEY) {
  console.error(`Codex is installed, but OPENROUTER_API_KEY is not set.

1. Create an OpenRouter key: https://openrouter.ai/keys  (it starts with sk-or-)
2. Save it as the project secret OPENROUTER_API_KEY (or in the root .env).
   Never paste a key into chat.
3. Run:  ./yt codex            (interactive)
   or:   ./yt codex exec "your task"

Default model: ${DEFAULT_MODEL}  (free)
Change it with the YT_CODEX_MODEL environment variable or:  ./yt codex -m <model-slug>
Free models: https://openrouter.ai/collections/free-models`);
  process.exit(1);
}

if (args.length === 0) {
  console.log(`Model: ${model} through OpenRouter`);
  console.log("Tools: ytstack (56 YouTube, studio and Google tools) via MCP");
  console.log("Type /quit to exit. Run ./yt codex exec \"task\" for one-shot runs.\n");
}

const child = spawn(process.execPath, [CODEX_BIN, ...args], {
  cwd: ROOT,
  env: { ...process.env, CODEX_HOME },
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error(`Could not start Codex: ${error.message}`);
  process.exit(1);
});
child.on("exit", (code, signal) => {
  process.exit(code ?? (signal ? 1 : 0));
});
