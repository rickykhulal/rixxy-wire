// Small JSON file store. No database. Atomic writes, backup chain to Discord.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "data.json");
const TMP_FILE = DATA_FILE + ".tmp";
const MAX_EVENTS = 5000;

export const DEFAULT_CONFIG = {
  maintenance: false,
  maintenanceTitle: "RIXXY MODZ en mantenimiento",
  maintenanceMessage: "Estamos realizando tareas de mantenimiento. Vuelve muy pronto.",
  communityUrl: "https://whatsapp.com/channel/0029VbChtri1XquVW0gsJz3h",
  getKeyUrl: "https://whatsapp.com/channel/0029VbChtri1XquVW0gsJz3h",
  latestVersion: "23.0.0",
  minVersion: "1.0.0",
  // Server nonce. The app signs every request with it (HMAC).
  apiSecret: ""
};

let state = null;
const listeners = [];

function fresh() {
  return {
    config: { ...DEFAULT_CONFIG, apiSecret: crypto.randomBytes(24).toString("hex") },
    keys: {},
    events: [],
    updatedAt: Date.now()
  };
}

export function load() {
  if (state) return state;
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    state = {
      config: { ...DEFAULT_CONFIG, ...(parsed.config || {}) },
      keys: parsed.keys || {},
      events: parsed.events || [],
      updatedAt: parsed.updatedAt || Date.now()
    };
    if (!state.config.apiSecret) state.config.apiSecret = crypto.randomBytes(24).toString("hex");
  } catch {
    state = fresh();
    save();
  }
  return state;
}

export function save() {
  load();
  state.updatedAt = Date.now();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TMP_FILE, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(TMP_FILE, DATA_FILE);
  for (const fn of listeners) {
    try {
      fn(state);
    } catch (err) {
      console.error("[store] listener failed:", err.message);
    }
  }
}

export function onChange(fn) {
  listeners.push(fn);
}

export function getConfig() {
  return load().config;
}

export function setConfig(patch) {
  load();
  const clean = { ...patch };
  delete clean.apiSecret; // never change the secret from the panel
  state.config = { ...state.config, ...clean };
  save();
  return state.config;
}

export function allKeys() {
  return Object.values(load().keys);
}

export function getKey(key) {
  return load().keys[key] || null;
}

export function putKey(record) {
  load();
  state.keys[record.key] = record;
  save();
  return record;
}

export function deleteKey(key) {
  load();
  if (!state.keys[key]) return false;
  delete state.keys[key];
  save();
  return true;
}

// Append one event to the audit log. Old events fall off the end.
export function addEvent(event) {
  load();
  state.events.unshift({ at: Date.now(), ...event });
  if (state.events.length > MAX_EVENTS) state.events.length = MAX_EVENTS;
  save();
  return state.events[0];
}

export function allEvents(limit = 200) {
  return load().events.slice(0, limit);
}

export function snapshot() {
  return load();
}

export function replaceAll(next) {
  state = {
    config: { ...DEFAULT_CONFIG, ...(next.config || {}) },
    keys: next.keys || {},
    events: next.events || [],
    updatedAt: Date.now()
  };
  if (!state.config.apiSecret) state.config.apiSecret = crypto.randomBytes(24).toString("hex");
  save();
  return state;
}

export { DATA_FILE };
