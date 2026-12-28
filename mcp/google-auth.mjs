#!/usr/bin/env node
/**
 * One Google OAuth sign-in for YouTube (upload + analytics) and Google Workspace
 * (Gmail, Drive, Calendar, Docs and Sheets).
 *
 * Secrets stay on this machine:
 *   vendor/aya/data/secrets/client_secret.json   OAuth desktop client (you download it)
 *   vendor/aya/data/secrets/google_token.json    primary token written by `yt connect`
 *
 * Copies are written for the vendored tools:
 *   vendor/marketing/tokens.json
 *   vendor/studio/data/secrets/youtube_token.json
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { OAuth2Client } from "google-auth-library";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SECRETS_DIR = path.join(ROOT, "vendor", "aya", "data", "secrets");
export const CLIENT_SECRET_PATH = path.join(SECRETS_DIR, "client_secret.json");
export const GOOGLE_TOKEN_PATH = path.join(SECRETS_DIR, "google_token.json");
export const MARKETING_TOKEN_PATH = path.join(ROOT, "vendor", "marketing", "tokens.json");
export const STUDIO_TOKEN_PATH = path.join(ROOT, "vendor", "studio", "data", "secrets", "youtube_token.json");
export const DEFAULT_REDIRECT_URI = "http://localhost:8765/";

export const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/userinfo.email",
];

const SCOPE_GROUPS = {
  youtube: [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/yt-analytics.readonly",
  ],
  gmail: ["https://www.googleapis.com/auth/gmail.modify"],
  drive: ["https://www.googleapis.com/auth/drive"],
  calendar: ["https://www.googleapis.com/auth/calendar"],
  docs: ["https://www.googleapis.com/auth/documents"],
  sheets: ["https://www.googleapis.com/auth/spreadsheets"],
};

const CLIENT_SECRET_CANDIDATES = [
  process.env.YT_CLIENT_SECRET_FILE,
  process.env.GOOGLE_CLIENT_SECRETS_FILE,
  CLIENT_SECRET_PATH,
  path.join(ROOT, "client_secret.json"),
  path.join(ROOT, "credentials.json"),
  path.join(ROOT, "vendor", "marketing", "credentials.json"),
  path.join(ROOT, "vendor", "studio", "data", "secrets", "client_secret.json"),
].filter(Boolean);

export function rel(p) {
  return path.relative(ROOT, p) || ".";
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function writePrivate(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // Windows does not always support chmod; the file is still kept out of git.
  }
}

export function findClientSecretPath() {
  for (const candidate of CLIENT_SECRET_CANDIDATES) {
    const abs = path.resolve(candidate);
    if (fs.existsSync(abs)) return abs;
  }
  // A secret manager can inject the OAuth client as env vars (for example
  // Freebuff Settings -> Project settings -> Secrets). The values are written
  // to the private client file so the OAuth library can read them.
  try {
    const envJson = process.env.YT_CLIENT_SECRET_JSON;
    if (envJson && envJson.trim()) {
      const raw = JSON.parse(envJson);
      parseClientConfig(raw);
      writePrivate(CLIENT_SECRET_PATH, raw);
      return CLIENT_SECRET_PATH;
    }
    if (process.env.YT_CLIENT_ID && process.env.YT_CLIENT_SECRET) {
      const raw = {
        installed: {
          client_id: process.env.YT_CLIENT_ID.trim(),
          client_secret: process.env.YT_CLIENT_SECRET.trim(),
          auth_uri: "https://accounts.google.com/o/oauth2/auth",
          token_uri: "https://oauth2.googleapis.com/token",
          redirect_uris: [process.env.YT_OAUTH_REDIRECT || DEFAULT_REDIRECT_URI],
        },
      };
      parseClientConfig(raw);
      writePrivate(CLIENT_SECRET_PATH, raw);
      return CLIENT_SECRET_PATH;
    }
  } catch {
    // Ignore malformed env values here; connect gives a clear error below.
  }
  return null;
}

export function parseClientConfig(raw) {
  const cfg = raw?.installed || raw?.web;
  if (!cfg?.client_id || !cfg?.client_secret) {
    throw new Error(
      "That JSON is not a Google OAuth client file. It must contain an 'installed' or 'web' object with client_id and client_secret."
    );
  }
  return cfg;
}

export function saveClientSecretFile(sourcePath) {
  const abs = path.resolve(String(sourcePath || "").replace(/^~(?=$|\/)/, process.env.HOME || ""));
  if (!fs.existsSync(abs)) throw new Error(`OAuth client JSON not found: ${abs}`);
  const raw = JSON.parse(fs.readFileSync(abs, "utf8"));
  parseClientConfig(raw);
  writePrivate(CLIENT_SECRET_PATH, raw);
  return CLIENT_SECRET_PATH;
}

export function oauthClientFromConfig(cfg, redirectUri = DEFAULT_REDIRECT_URI) {
  return new OAuth2Client({
    clientId: cfg.client_id,
    clientSecret: cfg.client_secret,
    redirectUri,
  });
}

function youtubeScopesOnly(scopes) {
  const list = Array.isArray(scopes) ? scopes : String(scopes || "").split(/\s+/);
  const keep = new Set(SCOPE_GROUPS.youtube);
  return list.filter((s) => keep.has(s));
}

/** Save the same grant everywhere the vendored tools look for it. */
export function saveTokenSet(tokens, cfg) {
  if (!tokens?.access_token) throw new Error("Google did not return an access token.");
  const previous = readJson(GOOGLE_TOKEN_PATH) || {};
  const merged = {
    ...previous,
    ...tokens,
    refresh_token: tokens.refresh_token || previous.refresh_token,
    saved_at: new Date().toISOString(),
  };

  writePrivate(GOOGLE_TOKEN_PATH, merged);
  writePrivate(MARKETING_TOKEN_PATH, {
    access_token: merged.access_token,
    refresh_token: merged.refresh_token,
    scope: merged.scope,
    token_type: merged.token_type || "Bearer",
    expiry_date: merged.expiry_date,
  });

  // google-auth's authorized_user format, used by the Python studio.
  const expiry =
    typeof merged.expiry_date === "number"
      ? new Date(merged.expiry_date).toISOString().replace(/\.\d{3}Z$/, "Z")
      : new Date(Date.now() + 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
  writePrivate(STUDIO_TOKEN_PATH, {
    token: merged.access_token,
    refresh_token: merged.refresh_token,
    token_uri: "https://oauth2.googleapis.com/token",
    client_id: cfg.client_id,
    client_secret: cfg.client_secret,
    scopes: merged.scope ? String(merged.scope).split(/\s+/) : SCOPES,
    expiry,
  });
}

export function getAuthorizedClient() {
  const secretPath = findClientSecretPath();
  if (!secretPath) {
    throw new Error(
      `Google OAuth client JSON not found. Download a Desktop app OAuth client from https://console.cloud.google.com/apis/credentials and save it at ${rel(CLIENT_SECRET_PATH)} (or run ./yt connect --client-secret <downloaded-file>).`
    );
  }
  if (!fs.existsSync(GOOGLE_TOKEN_PATH)) {
    throw new Error(
      `Google is not connected. Run ./yt connect (add --manual if the browser and this machine are different).`
    );
  }
  const raw = readJson(secretPath);
  const cfg = parseClientConfig(raw);
  const token = readJson(GOOGLE_TOKEN_PATH);
  if (!token?.access_token && !token?.refresh_token) {
    throw new Error("The saved Google token is empty or invalid. Run ./yt connect again.");
  }
  const client = oauthClientFromConfig(cfg, process.env.YT_OAUTH_REDIRECT || DEFAULT_REDIRECT_URI);
  client.setCredentials(token);
  client.on("tokens", (fresh) => {
    try {
      saveTokenSet({ ...token, ...fresh }, cfg);
    } catch (error) {
      console.error(`[google-auth] Could not persist refreshed token: ${error.message}`);
    }
  });
  return client;
}

export function tokenSummary() {
  const secretPath = findClientSecretPath();
  const token = readJson(GOOGLE_TOKEN_PATH);
  const scopes = token?.scope ? String(token.scope).split(/\s+/).filter(Boolean) : [];
  const services = {};
  for (const [name, needed] of Object.entries(SCOPE_GROUPS)) {
    services[name] = Boolean(token) && needed.every((s) => scopes.includes(s));
  }
  return {
    connected: Boolean(secretPath && token?.refresh_token),
    has_oauth_client: Boolean(secretPath),
    oauth_client_path: secretPath ? rel(secretPath) : null,
    expected_oauth_client_path: rel(CLIENT_SECRET_PATH),
    has_token: Boolean(token),
    token_path: fs.existsSync(GOOGLE_TOKEN_PATH) ? rel(GOOGLE_TOKEN_PATH) : null,
    has_refresh_token: Boolean(token?.refresh_token),
    scopes,
    services,
    marketing_token: fs.existsSync(MARKETING_TOKEN_PATH),
    studio_token: fs.existsSync(STUDIO_TOKEN_PATH),
    note: "If the OAuth app is in Testing mode, Google expires the refresh token after 7 days. Run ./yt connect again.",
  };
}

export function clearTokens() {
  const removed = [];
  for (const file of [GOOGLE_TOKEN_PATH, MARKETING_TOKEN_PATH, STUDIO_TOKEN_PATH]) {
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
      removed.push(rel(file));
    }
  }
  return removed;
}

function extractCode(input) {
  const text = String(input || "").trim();
  if (!text) return null;
  // A raw authorization code. Google codes can contain '/', '.', '-' and '_'.
  if (!text.includes("://") && !/\s/.test(text) && /^[0-9A-Za-z._~/-]{12,}$/.test(text)) return text;
  try {
    const url = new URL(text);
    return url.searchParams.get("code");
  } catch {
    const m = text.match(/[?&]code=([^&\s]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }
}

async function finishSignIn(client, cfg, code) {
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  if (!tokens.scope) {
    // Keep the requested scope list so tokenSummary can show service readiness.
    tokens.scope = SCOPES.join(" ");
  }
  saveTokenSet(tokens, cfg);
  return tokens;
}

function successPage(tokens) {
  const emailScope = tokens?.email ? ` for ${tokens.email}` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title>ytstack connected</title>
<style>body{font-family:system-ui,sans-serif;background:#0f1115;color:#f4f1ea;display:grid;place-items:center;min-height:100vh;margin:0}main{max-width:560px;padding:40px;border:1px solid #2a2f3a;border-radius:18px;background:#171a21}h1{font-size:28px;margin:0 0 12px;color:#ffd166}p{line-height:1.6;color:#c9c4b8}code{background:#0f1115;padding:2px 6px;border-radius:6px;color:#9be564}</style>
</head><body><main><h1>ytstack is connected${emailScope}</h1>
<p>Google sign-in is complete. The token is saved for YouTube upload, YouTube analytics, Gmail, Drive, Calendar, Docs and Sheets.</p>
<p>Close this tab, return to your terminal, and run <code>./yt status</code>.</p></main></body></html>`;
}

function failurePage(message) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>ytstack sign-in failed</title></head><body style="font-family:system-ui,sans-serif;padding:40px"><h1>Sign-in failed</h1><p>${String(message).replace(/[<>&]/g, "")}</p><p>Return to the terminal and run ./yt connect again.</p></body></html>`;
}

function tryOpenBrowser(url) {
  if (process.env.YT_NO_BROWSER) return;
  let command;
  let args;
  if (process.platform === "darwin") {
    command = "open";
    args = [url];
  } else if (process.platform === "win32") {
    command = "cmd";
    args = ["/c", "start", "", url];
  } else {
    command = "xdg-open";
    args = [url];
  }
  try {
    const child = spawn(command, args, { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
  } catch {
    // The URL is printed anyway.
  }
}

async function readPastedRedirect(promptText) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise((resolve) => {
      rl.question(promptText, (answer) => resolve(answer.trim()));
    });
  } finally {
    rl.close();
  }
}

export function authUrl() {
  const secretPath = findClientSecretPath();
  if (!secretPath) {
    throw new Error(
      `OAuth client JSON not found. Save your Desktop app OAuth client at ${rel(CLIENT_SECRET_PATH)}, run ./yt connect --client-secret <downloaded-file>, or set YT_CLIENT_SECRET_JSON (or YT_CLIENT_ID + YT_CLIENT_SECRET) as a project secret.`
    );
  }
  const cfg = parseClientConfig(readJson(secretPath));
  const redirectUri = process.env.YT_OAUTH_REDIRECT || DEFAULT_REDIRECT_URI;
  const client = oauthClientFromConfig(cfg, redirectUri);
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES,
    redirect_uri: redirectUri,
  });
}

export async function connectGoogle({ manual = false, openBrowser = true, timeoutMs = 300000 } = {}) {
  const secretPath = findClientSecretPath();
  if (!secretPath) {
    throw new Error(
      `OAuth client JSON not found. Save your Desktop app OAuth client at ${rel(CLIENT_SECRET_PATH)}, run ./yt connect --client-secret <downloaded-file>, or set YT_CLIENT_SECRET_JSON (or YT_CLIENT_ID + YT_CLIENT_SECRET) as a project secret.`
    );
  }
  const cfg = parseClientConfig(readJson(secretPath));
  const redirectUri = process.env.YT_OAUTH_REDIRECT || DEFAULT_REDIRECT_URI;
  const client = oauthClientFromConfig(cfg, redirectUri);
  const authUrl = client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES,
    redirect_uri: redirectUri,
  });

  // Two-step remote sign-in: the user saved the redirect URL (or code) as the
  // YT_OAUTH_CODE project secret. Exchange it without asking for input.
  const envCode = extractCode(process.env.YT_OAUTH_CODE || process.env.YT_OAUTH_REDIRECT_URL || "");
  if (envCode) {
    const tokens = await finishSignIn(client, cfg, envCode);
    console.log(`\nConnected. Saved token to ${rel(GOOGLE_TOKEN_PATH)} (and copies for the vendored tools).`);
    if (!tokens.refresh_token) {
      console.log("Note: Google did not return a refresh token. Remove the app's access at https://myaccount.google.com/permissions and run ./yt connect again.");
    }
    return { ok: true, ...tokenSummary() };
  }

  console.log("\nOpen this URL in a browser signed in to the Google account that owns the YouTube channel:\n");
  console.log(authUrl + "\n");
  console.log("Requested access: YouTube upload, YouTube analytics, Gmail, Drive, Calendar, Docs, Sheets. Nothing else.\n");

  if (manual) {
    console.log("Manual mode: after you approve, the browser will try to open " + redirectUri + " and may show an error page. That is expected.");
    console.log("Copy the FULL URL from the browser address bar and paste it below.\n");
    const pasted = await readPastedRedirect("Paste redirect URL (or just the code): ");
    const code = extractCode(pasted);
    if (!code) throw new Error("No authorization code found in what you pasted.");
    const tokens = await finishSignIn(client, cfg, code);
    console.log(`\nConnected. Saved token to ${rel(GOOGLE_TOKEN_PATH)} (and copies for the vendored tools).`);
    if (!tokens.refresh_token) {
      console.log("Note: Google did not return a refresh token. Remove the app's access at https://myaccount.google.com/permissions and run ./yt connect again.");
    }
    return { ok: true, ...tokenSummary() };
  }

  let askedForManual = false;
  let stdinRl = null;
  let timeoutHandle = null;
  const port = Number(new URL(redirectUri).port || (new URL(redirectUri).protocol === "https:" ? 443 : 80));
  const server = http.createServer();

  const callbackPromise = new Promise((resolve, reject) => {
    server.on("request", async (req, res) => {
      try {
        const url = new URL(req.url, redirectUri);
        if (!["/", "/oauth2callback"].includes(url.pathname)) {
          res.writeHead(404, { "content-type": "text/plain" });
          res.end("Not found");
          return;
        }
        if (url.searchParams.get("error")) {
          const message = url.searchParams.get("error_description") || url.searchParams.get("error");
          res.writeHead(400, { "content-type": "text/html; charset=utf-8" });
          res.end(failurePage(message));
          reject(new Error(`Google sign-in was denied: ${message}`));
          return;
        }
        const code = url.searchParams.get("code");
        if (!code) {
          res.writeHead(400, { "content-type": "text/plain" });
          res.end("Missing code");
          return;
        }
        const tokens = await finishSignIn(client, cfg, code);
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(successPage(tokens));
        resolve(tokens);
      } catch (error) {
        res.writeHead(500, { "content-type": "text/html; charset=utf-8" });
        res.end(failurePage(error.message));
        reject(error);
      }
    });
    server.on("error", (error) => reject(error));
  });

  // Also allow pasting a redirect URL when the browser cannot reach localhost.
  const stdinPromise = new Promise((resolve) => {
    if (!process.stdin.isTTY) return resolve(null);
    stdinRl = readline.createInterface({ input: process.stdin, output: process.stdout });
    stdinRl.on("line", (line) => {
      const code = extractCode(line);
      if (code) {
        askedForManual = true;
        stdinRl.close();
        stdinRl = null;
        resolve(code);
      }
    });
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, () => resolve());
    });
    console.log(`Waiting for Google to redirect to ${redirectUri} ...`);
    console.log("If the browser cannot reach this machine, paste the full redirect URL here and press Enter.\n");
    if (openBrowser) tryOpenBrowser(authUrl);

    const timeout = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => reject(new Error("Timed out waiting for Google sign-in.")), timeoutMs);
    });
    const fromStdin = stdinPromise.then(async (code) => {
      if (!code) return new Promise(() => {});
      askedForManual = true;
      return finishSignIn(client, cfg, code);
    });
    const tokens = await Promise.race([callbackPromise, fromStdin, timeout]);
    console.log(`\nConnected. Saved token to ${rel(GOOGLE_TOKEN_PATH)} (and copies for the vendored tools).`);
    if (!tokens.refresh_token) {
      console.log("Note: Google did not return a refresh token. Remove the app's access at https://myaccount.google.com/permissions and run ./yt connect again.");
    }
    return { ok: true, ...tokenSummary() };
  } catch (error) {
    if (error?.code === "EADDRINUSE") {
      throw new Error(
        `Port ${port} is already in use. Close the program using it, or run ./yt connect --manual to paste the redirect URL instead.`
      );
    }
    throw error;
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    if (stdinRl) {
      stdinRl.close();
      stdinRl = null;
    }
    await new Promise((resolve) => server.close(() => resolve()));
    if (askedForManual) process.stdin.pause();
  }
}

function formatStatus(summary) {
  const lines = [];
  lines.push(`OAuth client: ${summary.has_oauth_client ? "found (" + summary.oauth_client_path + ")" : "MISSING"}`);
  if (!summary.has_oauth_client) {
    lines.push(`  Expected: ${summary.expected_oauth_client_path}`);
    lines.push("  Download link: https://console.cloud.google.com/apis/credentials");
  }
  lines.push(`Google token: ${summary.has_token ? "saved" : "MISSING"}${summary.has_refresh_token ? " (refresh token present)" : ""}`);
  if (summary.has_token) {
    lines.push("  Services: " + Object.entries(summary.services).map(([k, v]) => `${k}=${v ? "ready" : "missing scope"}`).join(", "));
    lines.push(`  Token copies: marketing=${summary.marketing_token ? "yes" : "no"}, studio=${summary.studio_token ? "yes" : "no"}`);
  }
  if (!summary.connected) lines.push("Next: ./yt connect   (or ./yt connect --manual on a headless machine)");
  return lines.join("\n");
}

async function cli() {
  const [command = "status", ...rest] = process.argv.slice(2);
  const manual = rest.includes("--manual");
  const clientSecretIndex = rest.indexOf("--client-secret");
  if (command === "connect") {
    if (clientSecretIndex !== -1) {
      const file = rest[clientSecretIndex + 1];
      if (!file) throw new Error("Usage: ./yt connect --client-secret <path-to-json>");
      console.log(`Copied OAuth client JSON to ${rel(saveClientSecretFile(file))}.`);
    }
    if (rest.includes("--url-only")) {
      console.log(authUrl());
      return;
    }
    const result = await connectGoogle({ manual });
    if (result.ok) process.exit(0);
  } else if (command === "disconnect") {
    if (!rest.includes("--yes")) {
      const answer = await readPastedRedirect("Delete the saved Google tokens? Type yes to continue: ");
      if (!/^y(es)?$/i.test(answer)) {
        console.log("Cancelled.");
        return;
      }
    }
    const removed = clearTokens();
    console.log(removed.length ? `Removed: ${removed.join(", ")}` : "No saved tokens were found.");
  } else if (command === "status") {
    const summary = tokenSummary();
    if (rest.includes("--json")) console.log(JSON.stringify(summary, null, 2));
    else console.log(formatStatus(summary));
  } else {
    console.log("Usage: node mcp/google-auth.mjs <connect|status|disconnect> [--manual] [--url-only] [--client-secret <file>]");
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  cli().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  });
}
