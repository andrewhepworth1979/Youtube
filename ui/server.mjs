#!/usr/bin/env node
/**
 * ytstack web panel: a small local UI that shows the whole stack working.
 *
 *   ./yt ui          -> http://localhost:8787
 *
 * No extra dependencies. It reads status from the CLI and MCP server, runs the
 * fast retention tools, plays rendered demo videos, and can start a free local
 * video build as a background job. It never uploads, never sends email, and
 * never shows secrets.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tokenSummary, rel } from "../mcp/google-auth.mjs";

const UI_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(UI_DIR, "..");
const BIN = path.join(ROOT, "bin", "yt.mjs");
const PYTHON = path.join(ROOT, ".venv", "bin", "python");
const STUDIO_PROJECTS = path.join(ROOT, "vendor", "studio", "projects");
const PORT = Number(process.env.YT_UI_PORT || 8787);
const HOST = process.env.YT_UI_HOST || "0.0.0.0";
const MAX_BODY = 1024 * 1024;

const jobs = new Map();
let runningJobId = null;
let toolsCache = null;

function groupOf(name) {
  if (name === "google_status" || /^(gmail|drive|calendar|docs|sheets)_/.test(name)) return "Google Workspace";
  if (name.startsWith("studio_")) return "Studio (local Python)";
  if (name.startsWith("yt_")) return "Retention and packaging (local)";
  if (["get_pipeline_status", "list_channel_recipes", "ingest_source_url", "create_content_idea", "propose_shorts", "build_export_pack", "get_run_receipt", "list_opportunities", "check_retention", "generate_strategy", "get_content_calendar"].includes(name)) {
    return "Aya (Node studio)";
  }
  return "YouTube channel (marketing MCP)";
}

function runCli(args, timeoutMs = 20000) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [BIN, ...args], { cwd: ROOT });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // already gone
      }
    }, timeoutMs);
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, out, err });
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: 1, out, err: e.message });
    });
  });
}

async function getTools() {
  if (toolsCache) return toolsCache;
  const res = await runCli(["tools", "--json"], 60000);
  if (res.code !== 0) throw new Error((res.err || res.out || "could not list tools").trim().slice(0, 400));
  const list = JSON.parse(res.out).map((t) => ({
    name: t.name,
    group: groupOf(t.name),
    description: String(t.description || "").split("\n")[0].slice(0, 160),
  }));
  const groups = {};
  for (const t of list) (groups[t.group] ||= []).push(t.name);
  toolsCache = { count: list.length, list, groups };
  return toolsCache;
}

function skillList() {
  const dir = path.join(ROOT, "skills");
  const names = [];
  let playbooks = 0;
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".md")) {
        names.push(rel(full).replace(/\\/g, "/").replace(/^skills\//, ""));
        const r = rel(full).replace(/\\/g, "/");
        if (r.endsWith("/SKILL.md") || r.includes("/sub-skills/")) playbooks += 1;
      }
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  names.sort();
  return { count: names.length, playbooks, names };
}

function readProject(id) {
  const dir = path.join(STUDIO_PROJECTS, id);
  const manifest = path.join(dir, "project.json");
  if (!fs.existsSync(manifest)) return null;
  let p;
  try {
    p = JSON.parse(fs.readFileSync(manifest, "utf8"));
  } catch {
    return null;
  }
  const videos = [];
  for (const [aspect, o] of Object.entries((p.render && p.render.outputs) || {})) {
    const file = path.join(dir, o.file);
    if (fs.existsSync(file)) {
      videos.push({
        aspect,
        url: `/media/studio/${encodeURIComponent(id)}/${o.file}`,
        size_mb: fs.statSync(file).size / (1024 * 1024),
        duration: o.duration || null,
      });
    }
  }
  const thumbFile = p.thumbnail && p.thumbnail.jpg ? path.join(dir, p.thumbnail.jpg) : null;
  const thumb = thumbFile && fs.existsSync(thumbFile) ? `/media/studio/${encodeURIComponent(id)}/${p.thumbnail.jpg}` : null;
  return {
    id,
    title: p.title || id,
    format: p.format || "",
    status: p.status || "",
    created: p.created || 0,
    videos,
    thumb,
    seo: p.seo ? { title: p.seo.title, description: p.seo.description, tags: p.seo.tags } : null,
  };
}

function listProjects() {
  if (!fs.existsSync(STUDIO_PROJECTS)) return [];
  return fs
    .readdirSync(STUDIO_PROJECTS)
    .map((id) => ({ id, mtime: fs.statSync(path.join(STUDIO_PROJECTS, id)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, 30)
    .map((e) => readProject(e.id))
    .filter(Boolean);
}

function listDemos() {
  const out = [];
  const examples = path.join(ROOT, "examples");
  if (fs.existsSync(examples)) {
    for (const name of fs.readdirSync(examples)) {
      if (name.endsWith(".mp4")) {
        out.push({
          title: name.replace(/\.mp4$/, "").replace(/[-_]/g, " "),
          note: "Aya storyboard renderer",
          url: `/media/example/${encodeURIComponent(name)}`,
        });
      }
    }
  }
  for (const p of listProjects()) {
    for (const v of p.videos) {
      out.push({
        title: p.title,
        note: `Studio pipeline · ${p.format} · ${v.aspect}${v.duration ? " · " + Number(v.duration).toFixed(1) + "s" : ""}`,
        url: v.url,
        thumb: p.thumb,
      });
    }
  }
  return out;
}

function pythonOk() {
  if (!fs.existsSync(PYTHON)) return false;
  return spawnSync(PYTHON, ["-c", "import fastapi, edge_tts, PIL"], { encoding: "utf8" }).status === 0;
}

function ffmpegOk() {
  return spawnSync("ffmpeg", ["-version"], { encoding: "utf8" }).status === 0;
}

function send(res, status, body, type = "application/json") {
  const data = type === "application/json" ? JSON.stringify(body) : body;
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("Request too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

const MIME = { ".mp4": "video/mp4", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".srt": "text/plain; charset=utf-8" };

function serveFile(req, res, file, type) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return send(res, 404, { error: "File not found" });
  }
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    const start = m && m[1] ? Number(m[1]) : 0;
    const end = m && m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
      res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
      return res.end();
    }
    res.writeHead(206, {
      "Content-Type": type,
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
    });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": stat.size });
    fs.createReadStream(file).pipe(res);
  }
}

function startMakeJob({ topic, format }) {
  if (runningJobId && jobs.get(runningJobId)?.status === "running") return jobs.get(runningJobId);
  const fmt = format === "long" ? "long" : "short";
  const hint = String(topic || "").trim().slice(0, 200);
  const id = `job-${Date.now().toString(36)}`;
  const job = { id, status: "running", log: "", projectId: null, error: null, started: Date.now(), started_with: hint || "(surprise me)" };
  jobs.set(id, job);
  runningJobId = id;
  const args = [BIN, "today", "--format", fmt];
  if (hint) args.push("--hint", hint);
  const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, PYTHONUNBUFFERED: "1" } });
  job.child = child;
  const append = (chunk) => {
    job.log += chunk.toString();
    if (job.log.length > 60000) job.log = job.log.slice(-60000);
    const m = job.log.match(/\(project ([0-9a-z-]+)\)/i);
    if (m) job.projectId = m[1];
  };
  child.stdout.on("data", append);
  child.stderr.on("data", append);
  child.on("error", (e) => {
    job.status = "failed";
    job.error = e.message;
  });
  child.on("close", (code) => {
    delete job.child;
    job.finished = Date.now();
    if (code === 0 && job.projectId) {
      job.project = readProject(job.projectId);
      if (job.project && job.project.videos.length) {
        job.status = "done";
      } else {
        job.status = "failed";
        job.error = "The video finished, but no rendered MP4 was found.";
      }
    } else {
      job.status = "failed";
      if (!job.error) {
        const lines = job.log.trim().split("\n");
        job.error = lines[lines.length - 1] || `Build exited with code ${code}`;
      }
    }
    if (runningJobId === id) runningJobId = null;
  });
  return job;
}

function publicJob(job) {
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    log: job.log,
    projectId: job.projectId,
    project: job.project || null,
    error: job.error || null,
    started: job.started,
    finished: job.finished || null,
    elapsed: Math.round(((job.finished || Date.now()) - job.started) / 1000),
    started_with: job.started_with,
  };
}

async function handleApi(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/status") {
    const [tools, projects] = await Promise.all([
      getTools().catch((e) => ({ count: 0, list: [], groups: {}, error: e.message })),
      Promise.resolve(listProjects()),
    ]);
    return send(res, 200, {
      ok: true,
      runtime: { node: process.version, python: pythonOk(), ffmpeg: ffmpegOk() },
      tools,
      skills: skillList(),
      google: tokenSummary(),
      projects,
      demos: listDemos(),
      runningJob: runningJobId ? publicJob(jobs.get(runningJobId)) : null,
    });
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/jobs/")) {
    const job = jobs.get(decodeURIComponent(url.pathname.slice("/api/jobs/".length)));
    if (!job) return send(res, 404, { error: "Job not found" });
    return send(res, 200, publicJob(job));
  }

  if (req.method === "POST" && url.pathname === "/api/make") {
    const body = await readBody(req);
    const job = startMakeJob({ topic: body.topic, format: body.format });
    return send(res, 200, publicJob(job));
  }

  if (req.method === "POST" && url.pathname === "/api/hook") {
    const body = await readBody(req);
    const hook = String(body.hook || "").trim().slice(0, 300);
    if (!hook) return send(res, 400, { error: "Write an opening line first." });
    const r = await runCli(["hook", hook], 20000);
    return send(res, 200, { ok: r.code === 0, output: (r.out + (r.err ? "\n" + r.err : "")).trim() });
  }

  if (req.method === "POST" && url.pathname === "/api/title-lint") {
    const body = await readBody(req);
    const title = String(body.title || "").trim().slice(0, 200);
    const thumb = String(body.thumb || "").trim().slice(0, 80);
    if (!title) return send(res, 400, { error: "Write a title first." });
    const args = ["title-lint", "--title", title];
    if (thumb) args.push("--thumb", thumb);
    const r = await runCli(args, 20000);
    return send(res, 200, { ok: r.code === 0, output: (r.out + (r.err ? "\n" + r.err : "")).trim() });
  }

  if (req.method === "GET" && url.pathname === "/api/skill") {
    const name = url.searchParams.get("name") || "";
    const r = await runCli(["skills", "read", name], 15000);
    return send(res, r.code === 0 ? 200 : 400, { ok: r.code === 0, output: (r.out + (r.err ? "\n" + r.err : "")).trim().slice(0, 12000) });
  }

  return send(res, 404, { error: "Unknown API route" });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const html = fs.readFileSync(path.join(UI_DIR, "index.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(html);
      return;
    }
    if (url.pathname.startsWith("/media/studio/")) {
      const parts = url.pathname.split("/").slice(3).map(decodeURIComponent);
      const id = parts.shift();
      if (!/^[0-9a-z-]+$/i.test(id || "") || !parts.length) return send(res, 400, { error: "Bad media path" });
      const base = path.resolve(STUDIO_PROJECTS, id);
      const file = path.resolve(base, ...parts);
      const ext = path.extname(file).toLowerCase();
      if (!file.startsWith(base + path.sep) || !MIME[ext]) return send(res, 400, { error: "Bad media path" });
      return serveFile(req, res, file, MIME[ext]);
    }
    if (url.pathname.startsWith("/media/example/")) {
      const name = decodeURIComponent(url.pathname.slice("/media/example/".length));
      if (!/^[A-Za-z0-9._-]+\.(mp4|jpg|png)$/i.test(name)) return send(res, 400, { error: "Bad media name" });
      return serveFile(req, res, path.join(ROOT, "examples", name), MIME[path.extname(name).toLowerCase()]);
    }
    return send(res, 404, { error: "Not found" }, "text/plain; charset=utf-8");
  } catch (error) {
    if (!res.headersSent) send(res, 500, { error: error.message });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`ytstack UI running at http://localhost:${PORT}`);
  console.log("Press Ctrl+C to stop.");
});
