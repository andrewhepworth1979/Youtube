/**
 * Google Workspace MCP tools: Gmail, Drive, Calendar, Docs and Sheets.
 * All calls use the single OAuth token written by `./yt connect`.
 */
import fs from "node:fs";
import path from "node:path";
import { google } from "googleapis";
import { ROOT, getAuthorizedClient, tokenSummary, rel } from "./google-auth.mjs";

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export const GOOGLE_TOOLS = [
  {
    name: "google_status",
    description:
      "Check whether Google is connected and which services are ready: YouTube, Gmail, Drive, Calendar, Docs and Sheets. Use this first when a Google tool says it is not connected.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "gmail_search",
    description:
      "Search the signed-in Gmail account. Uses Gmail query syntax, e.g. 'from:alex is:unread', 'subject:invoice newer_than:7d'. Returns message IDs, sender, subject, date and a snippet.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Gmail search query (default: in:inbox)" },
        maxResults: { type: "number", description: "Maximum messages to return (1-25, default 10)" },
      },
    },
  },
  {
    name: "gmail_read",
    description: "Read one Gmail message by ID, including headers and plain-text body.",
    inputSchema: {
      type: "object",
      properties: {
        messageId: { type: "string", description: "Gmail message ID from gmail_search" },
        maxChars: { type: "number", description: "Body limit (default 20000 chars)" },
      },
      required: ["messageId"],
    },
  },
  {
    name: "gmail_send",
    description:
      "Send an email from the signed-in Gmail account. Refuses to send unless confirm is true. Use after the user has approved the recipient, subject and body.",
    inputSchema: {
      type: "object",
      properties: {
        to: { type: "string", description: "Recipient email address(es), comma separated" },
        subject: { type: "string", description: "Subject line" },
        body: { type: "string", description: "Plain-text body" },
        cc: { type: "string", description: "Optional CC addresses, comma separated" },
        bcc: { type: "string", description: "Optional BCC addresses, comma separated" },
        confirm: { type: "boolean", description: "Must be true to send. Set only after the user approves." },
      },
      required: ["to", "subject", "body", "confirm"],
    },
  },
  {
    name: "drive_list",
    description: "List or search files in Google Drive. Uses Drive query syntax, e.g. \"name contains 'script' and mimeType='application/vnd.google-apps.document'\".",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional Drive search query" },
        maxResults: { type: "number", description: "Maximum files to return (1-100, default 20)" },
        folderId: { type: "string", description: "Optional folder ID to list only that folder" },
      },
    },
  },
  {
    name: "drive_upload",
    description:
      "Upload a local file from this workspace to Google Drive. Path must be inside this project folder. Returns the Drive file ID and link.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path inside this workspace, for example vendor/studio/projects/<id>/render/final.mp4" },
        name: { type: "string", description: "Optional Drive file name (default: current file name)" },
        mimeType: { type: "string", description: "Optional MIME type (auto-guessed from extension if omitted)" },
        folderId: { type: "string", description: "Optional destination folder ID" },
        description: { type: "string", description: "Optional file description" },
      },
      required: ["filePath"],
    },
  },
  {
    name: "calendar_list",
    description: "List upcoming events from the primary Google Calendar between two times.",
    inputSchema: {
      type: "object",
      properties: {
        timeMin: { type: "string", description: "ISO 8601 start, default now" },
        timeMax: { type: "string", description: "ISO 8601 end, default 7 days from now" },
        maxResults: { type: "number", description: "Maximum events (1-50, default 20)" },
        query: { type: "string", description: "Optional free-text search" },
      },
    },
  },
  {
    name: "calendar_create",
    description:
      "Create an event in the primary Google Calendar. start and end are ISO 8601 date-times, e.g. 2026-12-27T18:00:00. Add timeZone like America/New_York when needed.",
    inputSchema: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Event title" },
        start: { type: "string", description: "Start date-time (ISO 8601)" },
        end: { type: "string", description: "End date-time (ISO 8601)" },
        description: { type: "string", description: "Optional details" },
        location: { type: "string", description: "Optional location or meeting link" },
        timeZone: { type: "string", description: "Optional IANA time zone" },
        attendees: { type: "array", items: { type: "string" }, description: "Optional attendee email addresses" },
      },
      required: ["summary", "start", "end"],
    },
  },
  {
    name: "docs_get",
    description: "Read a Google Doc by document ID and return its text.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: { type: "string", description: "Google Docs document ID (from the URL)" },
        maxChars: { type: "number", description: "Text limit (default 30000 chars)" },
      },
      required: ["documentId"],
    },
  },
  {
    name: "docs_create",
    description: "Create a new Google Doc with a title and optional plain-text body.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Document title" },
        body: { type: "string", description: "Optional plain-text body" },
      },
      required: ["title"],
    },
  },
  {
    name: "sheets_get",
    description: "Read values from a Google Sheet range, e.g. Sheet1!A1:D20. Use the spreadsheet ID from its URL.",
    inputSchema: {
      type: "object",
      properties: {
        spreadsheetId: { type: "string", description: "Google Sheets spreadsheet ID" },
        range: { type: "string", description: "A1 notation range, e.g. Sheet1!A1:D20" },
      },
      required: ["spreadsheetId", "range"],
    },
  },
  {
    name: "sheets_append",
    description: "Append rows to a Google Sheet. values is a 2D array of rows, or a single row as a 1D array.",
    inputSchema: {
      type: "object",
      properties: {
        spreadsheetId: { type: "string", description: "Google Sheets spreadsheet ID" },
        range: { type: "string", description: "A1 notation range, e.g. Sheet1!A:D" },
        values: {
          type: "array",
          description: "Rows to append. Example: [[\"2026-12-27\",\"Video title\",\"scheduled\"]]",
          items: {},
        },
        valueInputOption: { type: "string", enum: ["RAW", "USER_ENTERED"], description: "Default USER_ENTERED" },
      },
      required: ["spreadsheetId", "range", "values"],
    },
  },
];

function gmailHeader(headers, name) {
  return headers?.find((h) => String(h.name || "").toLowerCase() === name.toLowerCase())?.value || "";
}

function decodeBody(data) {
  if (!data) return "";
  return Buffer.from(String(data).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function stripHtml(html) {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function collectBody(part, out) {
  if (!part) return;
  const mime = part.mimeType || "";
  if (part.body?.data) {
    if (mime === "text/plain") out.plain.push(decodeBody(part.body.data));
    else if (mime === "text/html") out.html.push(decodeBody(part.body.data));
  }
  for (const child of part.parts || []) collectBody(child, out);
}

function cleanHeader(value) {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim();
}

function assertInsideWorkspace(filePath) {
  const resolved = path.resolve(ROOT, String(filePath || "").replace(/^~(?=$|\/)/, process.env.HOME || ""));
  if (!fs.existsSync(resolved)) throw new Error(`File not found: ${filePath}`);
  const real = fs.realpathSync(resolved);
  const rootReal = fs.realpathSync(ROOT);
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) {
    throw new Error("drive_upload only accepts files inside this project workspace.");
  }
  return real;
}

const MIME_BY_EXT = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".json": "application/json",
  ".csv": "text/csv",
  ".srt": "text/plain",
  ".zip": "application/zip",
};

function extractDocText(doc) {
  const lines = [];
  const walk = (content) => {
    for (const block of content || []) {
      if (block.paragraph) {
        let text = "";
        for (const el of block.paragraph.elements || []) {
          if (el.textRun?.content) text += el.textRun.content;
        }
        lines.push(text);
      } else if (block.table) {
        for (const row of block.table.tableRows || []) {
          const cells = (row.tableCells || []).map((cell) => {
            const cellLines = [];
            for (const c of cell.content || []) {
              if (c.paragraph) {
                let t = "";
                for (const el of c.paragraph.elements || []) if (el.textRun?.content) t += el.textRun.content;
                cellLines.push(t.trim());
              }
            }
            return cellLines.join(" ").trim();
          });
          lines.push(cells.join(" | "));
        }
      } else if (block.tableOfContents) {
        walk(block.tableOfContents.content);
      }
    }
  };
  walk(doc.body?.content);
  return lines.join("").replace(/\n{3,}/g, "\n\n").trim();
}

async function callGmail(name, args, auth) {
  const gmail = google.gmail({ version: "v1", auth });
  if (name === "gmail_search") {
    const maxResults = Math.min(25, Math.max(1, Number(args.maxResults) || 10));
    const list = await gmail.users.messages.list({
      userId: "me",
      q: String(args.query || "in:inbox"),
      maxResults,
    });
    const messages = [];
    for (const item of list.data.messages || []) {
      try {
        const full = await gmail.users.messages.get({
          userId: "me",
          id: item.id,
          format: "metadata",
          metadataHeaders: ["From", "To", "Subject", "Date"],
        });
        const headers = full.data.payload?.headers || [];
        messages.push({
          id: full.data.id,
          threadId: full.data.threadId,
          from: gmailHeader(headers, "From"),
          to: gmailHeader(headers, "To"),
          subject: gmailHeader(headers, "Subject"),
          date: gmailHeader(headers, "Date"),
          snippet: full.data.snippet || "",
          labelIds: full.data.labelIds || [],
        });
      } catch (error) {
        messages.push({ id: item.id, error: error.message });
      }
    }
    return { query: String(args.query || "in:inbox"), count: messages.length, messages };
  }

  if (name === "gmail_read") {
    if (!args.messageId) throw new Error("messageId is required.");
    const full = await gmail.users.messages.get({ userId: "me", id: String(args.messageId), format: "full" });
    const headers = full.data.payload?.headers || [];
    const out = { plain: [], html: [] };
    collectBody(full.data.payload, out);
    let body = out.plain.join("\n").trim();
    if (!body) body = stripHtml(out.html.join("\n"));
    const maxChars = Math.min(100000, Math.max(500, Number(args.maxChars) || 20000));
    const truncated = body.length > maxChars;
    return {
      id: full.data.id,
      threadId: full.data.threadId,
      from: gmailHeader(headers, "From"),
      to: gmailHeader(headers, "To"),
      cc: gmailHeader(headers, "Cc"),
      subject: gmailHeader(headers, "Subject"),
      date: gmailHeader(headers, "Date"),
      labelIds: full.data.labelIds || [],
      body: body.slice(0, maxChars),
      truncated,
    };
  }

  if (name === "gmail_send") {
    if (args.confirm !== true) {
      throw new Error("gmail_send refused: set confirm: true only after the user approves this email.");
    }
    const to = cleanHeader(args.to);
    const subject = cleanHeader(args.subject);
    const body = String(args.body ?? "");
    if (!to.includes("@")) throw new Error("A valid 'to' address is required.");
    if (!subject) throw new Error("Subject is required.");
    const lines = [`To: ${to}`, `Subject: ${subject}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8"];
    const cc = cleanHeader(args.cc);
    const bcc = cleanHeader(args.bcc);
    if (cc) lines.push(`Cc: ${cc}`);
    if (bcc) lines.push(`Bcc: ${bcc}`);
    const raw = Buffer.from(lines.join("\r\n") + "\r\n\r\n" + body, "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const sent = await gmail.users.messages.send({ userId: "me", requestBody: { raw } });
    return { success: true, id: sent.data.id, threadId: sent.data.threadId, to, subject };
  }
  throw new Error(`Unknown Gmail tool: ${name}`);
}

async function callDrive(name, args, auth) {
  const drive = google.drive({ version: "v3", auth });
  if (name === "drive_list") {
    const pageSize = Math.min(100, Math.max(1, Number(args.maxResults) || 20));
    const clauses = [];
    if (args.query) clauses.push(`(${args.query})`);
    if (args.folderId) clauses.push(`'${String(args.folderId).replace(/'/g, "\\'")}' in parents`);
    clauses.push("trashed = false");
    const res = await drive.files.list({
      q: clauses.join(" and "),
      pageSize,
      orderBy: "modifiedTime desc",
      fields: "files(id,name,mimeType,webViewLink,modifiedTime,size,parents),nextPageToken",
    });
    return {
      count: res.data.files?.length || 0,
      files: (res.data.files || []).map((f) => ({ ...f, size: f.size ? Number(f.size) : undefined })),
      nextPageToken: res.data.nextPageToken || null,
    };
  }

  if (name === "drive_upload") {
    const abs = assertInsideWorkspace(args.filePath);
    const stat = fs.statSync(abs);
    if (stat.size > MAX_UPLOAD_BYTES) {
      throw new Error(`File is too large for drive_upload (${(stat.size / 1024 / 1024).toFixed(1)} MB). Limit is 100 MB.`);
    }
    const mimeType = args.mimeType || MIME_BY_EXT[path.extname(abs).toLowerCase()] || "application/octet-stream";
    const requestBody = {
      name: args.name || path.basename(abs),
      ...(args.folderId ? { parents: [String(args.folderId)] } : {}),
      ...(args.description ? { description: String(args.description) } : {}),
    };
    const res = await drive.files.create({
      requestBody,
      media: { mimeType, body: fs.createReadStream(abs) },
      fields: "id,name,mimeType,webViewLink,size",
    });
    return {
      success: true,
      id: res.data.id,
      name: res.data.name,
      mimeType: res.data.mimeType,
      webViewLink: res.data.webViewLink,
      size: res.data.size ? Number(res.data.size) : stat.size,
      uploadedFrom: rel(abs),
    };
  }
  throw new Error(`Unknown Drive tool: ${name}`);
}

async function callCalendar(name, args, auth) {
  const calendar = google.calendar({ version: "v3", auth });
  if (name === "calendar_list") {
    const timeMin = args.timeMin ? new Date(args.timeMin).toISOString() : new Date().toISOString();
    const timeMax = args.timeMax
      ? new Date(args.timeMax).toISOString()
      : new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    const res = await calendar.events.list({
      calendarId: "primary",
      timeMin,
      timeMax,
      maxResults: Math.min(50, Math.max(1, Number(args.maxResults) || 20)),
      singleEvents: true,
      orderBy: "startTime",
      q: args.query || undefined,
    });
    return {
      timeMin,
      timeMax,
      count: res.data.items?.length || 0,
      events: (res.data.items || []).map((e) => ({
        id: e.id,
        summary: e.summary,
        start: e.start?.dateTime || e.start?.date,
        end: e.end?.dateTime || e.end?.date,
        location: e.location || null,
        description: e.description ? e.description.slice(0, 1000) : null,
        htmlLink: e.htmlLink,
        attendees: (e.attendees || []).map((a) => ({ email: a.email, responseStatus: a.responseStatus })),
      })),
    };
  }

  if (name === "calendar_create") {
    for (const key of ["summary", "start", "end"]) {
      if (!args[key]) throw new Error(`${key} is required.`);
    }
    const start = new Date(args.start);
    const end = new Date(args.end);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new Error("start and end must be valid ISO 8601 date-times.");
    }
    if (end <= start) throw new Error("end must be after start.");
    const event = {
      summary: String(args.summary),
      description: args.description || undefined,
      location: args.location || undefined,
      start: { dateTime: start.toISOString(), ...(args.timeZone ? { timeZone: args.timeZone } : {}) },
      end: { dateTime: end.toISOString(), ...(args.timeZone ? { timeZone: args.timeZone } : {}) },
      attendees: Array.isArray(args.attendees) ? args.attendees.filter(Boolean).map((email) => ({ email })) : undefined,
    };
    const res = await calendar.events.insert({
      calendarId: "primary",
      requestBody: event,
      sendUpdates: "none",
    });
    return {
      success: true,
      id: res.data.id,
      summary: res.data.summary,
      start: res.data.start?.dateTime || res.data.start?.date,
      end: res.data.end?.dateTime || res.data.end?.date,
      htmlLink: res.data.htmlLink,
      timeZone: res.data.start?.timeZone || args.timeZone || null,
    };
  }
  throw new Error(`Unknown Calendar tool: ${name}`);
}

async function callDocs(name, args, auth) {
  const docs = google.docs({ version: "v1", auth });
  if (name === "docs_get") {
    if (!args.documentId) throw new Error("documentId is required.");
    const res = await docs.documents.get({ documentId: String(args.documentId) });
    const text = extractDocText(res.data);
    const maxChars = Math.min(100000, Math.max(500, Number(args.maxChars) || 30000));
    return {
      documentId: res.data.documentId,
      title: res.data.title,
      revisionId: res.data.revisionId,
      url: `https://docs.google.com/document/d/${res.data.documentId}/edit`,
      text: text.slice(0, maxChars),
      truncated: text.length > maxChars,
      characters: text.length,
    };
  }

  if (name === "docs_create") {
    if (!args.title) throw new Error("title is required.");
    const created = await docs.documents.create({ requestBody: { title: String(args.title) } });
    const documentId = created.data.documentId;
    let inserted = false;
    if (args.body) {
      await docs.documents.batchUpdate({
        documentId,
        requestBody: { requests: [{ insertText: { location: { index: 1 }, text: String(args.body) } }] },
      });
      inserted = true;
    }
    return {
      success: true,
      documentId,
      title: created.data.title,
      url: `https://docs.google.com/document/d/${documentId}/edit`,
      bodyInserted: inserted,
    };
  }
  throw new Error(`Unknown Docs tool: ${name}`);
}

async function callSheets(name, args, auth) {
  const sheets = google.sheets({ version: "v4", auth });
  if (name === "sheets_get") {
    if (!args.spreadsheetId || !args.range) throw new Error("spreadsheetId and range are required.");
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: String(args.spreadsheetId),
      range: String(args.range),
    });
    return {
      spreadsheetId: String(args.spreadsheetId),
      range: res.data.range,
      majorDimension: res.data.majorDimension,
      values: res.data.values || [],
      rows: (res.data.values || []).length,
    };
  }

  if (name === "sheets_append") {
    if (!args.spreadsheetId || !args.range) throw new Error("spreadsheetId and range are required.");
    if (!Array.isArray(args.values) || args.values.length === 0) throw new Error("values must be a non-empty array.");
    const values = Array.isArray(args.values[0]) ? args.values : [args.values];
    const res = await sheets.spreadsheets.values.append({
      spreadsheetId: String(args.spreadsheetId),
      range: String(args.range),
      valueInputOption: args.valueInputOption === "RAW" ? "RAW" : "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values },
    });
    return {
      success: true,
      spreadsheetId: String(args.spreadsheetId),
      tableRange: res.data.tableRange,
      updatedRange: res.data.updates?.updatedRange,
      updatedRows: res.data.updates?.updatedRows ?? values.length,
      updatedCells: res.data.updates?.updatedCells,
    };
  }
  throw new Error(`Unknown Sheets tool: ${name}`);
}

export async function callGoogleTool(name, args = {}) {
  if (name === "google_status") {
    const summary = tokenSummary();
    return {
      ...summary,
      next_step: summary.connected
        ? "Google is ready. If a call fails with an auth error, run ./yt connect again."
        : "Run ./yt connect. Use ./yt connect --manual when the browser and this machine are different.",
    };
  }
  const auth = getAuthorizedClient();
  if (name.startsWith("gmail_")) return callGmail(name, args, auth);
  if (name.startsWith("drive_")) return callDrive(name, args, auth);
  if (name.startsWith("calendar_")) return callCalendar(name, args, auth);
  if (name.startsWith("docs_")) return callDocs(name, args, auth);
  if (name.startsWith("sheets_")) return callSheets(name, args, auth);
  throw new Error(`Unknown Google tool: ${name}`);
}
