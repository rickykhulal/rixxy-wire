// RIXXY MODZ backend. Node built-ins only, so Railway and Discord hosting both work.
import "./load-env.js";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkLicense, makeRecord, randomKey } from "./license.js";
import { startAutoBackup, postBackup } from "./discord.js";
import { startBot } from "./bot.js";
import {
  getConfig,
  setConfig,
  allKeys,
  getKey,
  putKey,
  deleteKey,
  replaceAll,
  snapshot,
  addEvent,
  allEvents
} from "./store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "..", "public");
const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const APP_ID = process.env.APP_ID || "rixxy-modz";

startAutoBackup();
startBot();

function send(res, status, body, type = "application/json; charset=utf-8") {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, {
    "content-type": type,
    "content-length": Buffer.byteLength(text),
    "cache-control": "no-store, no-cache, max-age=0",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, x-admin-token",
    "access-control-allow-methods": "GET, POST, DELETE, OPTIONS"
  });
  res.end(text);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error("body too large");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function adminOk(req, url) {
  if (!ADMIN_TOKEN) return false;
  const header = req.headers["x-admin-token"];
  const token = header || url.searchParams.get("token");
  return token === ADMIN_TOKEN;
}

function needAdmin(req, res, url) {
  if (adminOk(req, url)) return true;
  send(res, 401, { error: "unauthorized" });
  return false;
}

const routes = [];
function route(method, pattern, handler) {
  routes.push({ method, pattern, handler });
}

// ---- app endpoints -------------------------------------------------------

// GET /api/apk-status?appId=...
route("GET", /^\/api\/apk-status$/, (req, res, url) => {
  const c = getConfig();
  send(res, 200, {
    state: c.maintenance ? "maintenance" : "active",
    message: c.maintenanceMessage,
    communityUrl: c.communityUrl,
    getKeyUrl: c.getKeyUrl,
    latestVersion: c.latestVersion,
    minVersion: c.minVersion,
    serverTime: Date.now()
  });
});

// POST /api/apk-activate  { key, device, appId, version }
route("POST", /^\/api\/apk-activate$/, async (req, res) => {
  let body;
  try {
    body = await readJson(req);
  } catch {
    return send(res, 400, { valid: false, error: "JSON invalido." });
  }
  const key = String(body.key || "").trim().toUpperCase();
  const device = String(body.device || "");
  if (!key) return send(res, 200, { valid: false, error: "Key vacia." });

  const result = checkLicense({ key, device });
  addEvent({
    type: "activate",
    key,
    device: device.slice(0, 16),
    ok: result.valid,
    code: result.code,
    ip: req.socket.remoteAddress
  });
  const out = {
    valid: result.valid,
    serverTime: Date.now()
  };
  if (result.valid) {
    if (result.expiresAt) out.expiresAt = result.expiresAt;
    out.message = result.message;
  } else {
    out.code = result.code;
    out.reason = result.message;
    out.error = result.message;
  }
  send(res, 200, out);
});

// POST /api/apk-heartbeat  { key, device }
route("POST", /^\/api\/(apk-heartbeat|heartbeat)$/, async (req, res) => {
  let body;
  try {
    body = await readJson(req);
  } catch {
    return send(res, 400, { ok: false, error: "JSON invalido." });
  }
  const key = String(body.key || "").trim().toUpperCase();
  const device = String(body.device || "");
  const result = checkLicense({ key, device });
  addEvent({
    type: "heartbeat",
    key,
    device: device.slice(0, 16),
    ok: result.valid,
    code: result.code
  });
  const out = { ok: result.valid, code: result.code, message: result.message, serverTime: Date.now() };
  if (result.valid && result.expiresAt) out.expiresAt = result.expiresAt;
  send(res, 200, out);
});

route("GET", /^\/(healthz|health)$/, (req, res) => {
  send(res, 200, { ok: true, app: APP_ID, keys: allKeys().length, at: Date.now() });
});

// ---- admin api -----------------------------------------------------------

route("GET", /^\/api\/admin\/state$/, (req, res, url) => {
  if (!needAdmin(req, res, url)) return;
  send(res, 200, { config: getConfig(), keys: allKeys().sort((a, b) => b.createdAt - a.createdAt) });
});

route("POST", /^\/api\/admin\/config$/, async (req, res, url) => {
  if (!needAdmin(req, res, url)) return;
  const body = await readJson(req).catch(() => null);
  if (!body) return send(res, 400, { error: "JSON invalido." });
  send(res, 200, { config: setConfig(body) });
});

route("POST", /^\/api\/admin\/keys$/, async (req, res, url) => {
  if (!needAdmin(req, res, url)) return;
  const body = await readJson(req).catch(() => null);
  if (!body) return send(res, 400, { error: "JSON invalido." });

  const count = Math.min(Math.max(Number(body.count || 1), 1), 100);
  const days = Number(body.days ?? 30);
  const created = [];
  for (let i = 0; i < count; i++) {
    let key = String(body.key || "").trim().toUpperCase();
    if (!key) {
      do {
        key = randomKey(body.prefix || "RIXXY");
      } while (getKey(key));
    } else if (getKey(key)) {
      return send(res, 409, { error: "La key ya existe." });
    }
    created.push(
      putKey(
        makeRecord({
          key,
          days,
          note: String(body.note || ""),
          deviceLimit: Number(body.deviceLimit ?? 1),
          lockDevice: Boolean(body.lockDevice)
        })
      )
    );
    if (body.key) break;
  }
  send(res, 201, { created });
});

route("POST", /^\/api\/admin\/keys\/([^/]+)\/(ban|revoke|disable|enable|reset-devices|permanent)$/, (req, res, url, key, action) => {
  if (!needAdmin(req, res, url)) return;
  const record = getKey(decodeURIComponent(key));
  if (!record) return send(res, 404, { error: "Key no existe." });

  if (action === "ban") record.status = "banned";
  if (action === "revoke") record.status = "revoked";
  if (action === "disable") record.status = "disabled";
  if (action === "enable") record.status = "active";
  if (action === "reset-devices") record.devices = [];
  if (action === "permanent") {
    record.days = 0;
    record.expiresAt = null;
  }
  putKey(record);
  send(res, 200, { key: record });
});

route("POST", /^\/api\/admin\/keys\/([^/]+)\/extend$/, async (req, res, url, key) => {
  if (!needAdmin(req, res, url)) return;
  const record = getKey(decodeURIComponent(key));
  if (!record) return send(res, 404, { error: "Key no existe." });
  const body = await readJson(req).catch(() => ({}));
  const days = Number(body.days || 30);
  const base = record.expiresAt && record.expiresAt > Date.now() ? record.expiresAt : Date.now();
  record.expiresAt = base + days * 86400000;
  record.days = (record.days || 0) + days;
  putKey(record);
  send(res, 200, { key: record });
});

route("DELETE", /^\/api\/admin\/keys\/([^/]+)$/, (req, res, url, key) => {
  if (!needAdmin(req, res, url)) return;
  const ok = deleteKey(decodeURIComponent(key));
  send(res, ok ? 200 : 404, { ok });
});

route("POST", /^\/api\/admin\/backup$/, async (req, res, url) => {
  if (!needAdmin(req, res, url)) return;
  try {
    send(res, 200, await postBackup("manual"));
  } catch (err) {
    send(res, 502, { error: err.message });
  }
});

route("POST", /^\/api\/admin\/restore$/, async (req, res, url) => {
  if (!needAdmin(req, res, url)) return;
  const body = await readJson(req).catch(() => null);
  const data = body && (body.data || body);
  if (!data || typeof data !== "object" || (!data.keys && !data.config)) {
    return send(res, 400, { error: "Formato de backup invalido." });
  }
  replaceAll(data);
  send(res, 200, { ok: true, config: getConfig(), keys: allKeys().length });
});

route("GET", /^\/api\/admin\/export$/, (req, res, url) => {
  if (!needAdmin(req, res, url)) return;
  send(res, 200, snapshot());
});

// Live monitor: who is online now, and the audit log.
route("GET", /^\/api\/admin\/events$/, (req, res, url) => {
  if (!needAdmin(req, res, url)) return;
  const limit = Math.min(Number(url.searchParams.get("limit") || 200), 1000);
  send(res, 200, { events: allEvents(limit) });
});

route("GET", /^\/api\/admin\/live$/, (req, res, url) => {
  if (!needAdmin(req, res, url)) return;
  const now = Date.now();
  const keys = allKeys();
  const online = [];
  for (const r of keys) {
    if (r.status !== "active") continue;
    for (const d of r.devices || []) {
      if (now - (d.lastSeen || 0) < 5 * 60 * 1000) {
        online.push({ key: r.key, device: d.id.slice(0, 12), lastSeen: d.lastSeen, uses: d.uses });
      }
    }
  }
  send(res, 200, {
    online,
    totals: {
      keys: keys.length,
      active: keys.filter((k) => k.status === "active").length,
      banned: keys.filter((k) => k.status === "banned").length,
      devices: keys.reduce((n, k) => n + (k.devices?.length || 0), 0)
    },
    serverTime: now
  });
});

// ---- static --------------------------------------------------------------

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

function serveStatic(res, file) {
  const full = path.join(PUBLIC_DIR, file);
  if (!full.startsWith(PUBLIC_DIR)) return send(res, 403, { error: "forbidden" });
  fs.readFile(full, (err, buf) => {
    if (err) return send(res, 404, "Not found", "text/plain; charset=utf-8");
    send(res, 200, buf, MIME[path.extname(full)] || "application/octet-stream");
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "OPTIONS") return send(res, 204, "");

  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = r.pattern.exec(url.pathname);
    if (!m) continue;
    try {
      return await r.handler(req, res, url, ...m.slice(1));
    } catch (err) {
      console.error("[server]", err.message);
      return send(res, 500, { error: err.message });
    }
  }

  if (req.method === "GET") {
    if (url.pathname === "/" || url.pathname === "/admin") {
      return serveStatic(res, "index.html");
    }
    return serveStatic(res, url.pathname.replace(/^\/+/, ""));
  }

  send(res, 404, { error: "not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`RIXXY MODZ backend on :${PORT}`);
  console.log(`admin panel: /admin  (ADMIN_TOKEN ${ADMIN_TOKEN ? "set" : "NOT SET - admin is locked"})`);
});
