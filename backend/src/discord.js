// Discord webhook: post a copy of the data on every change (backup).
// Set DISCORD_WEBHOOK_URL. Optional DISCORD_BACKUP_THREAD_ID.
import { onChange, snapshot } from "./store.js";

const URL = process.env.DISCORD_WEBHOOK_URL || "";
const THREAD = process.env.DISCORD_BACKUP_THREAD_ID || "";
const DEBOUNCE_MS = Number(process.env.DISCORD_BACKUP_DEBOUNCE_MS || 8000);

let timer = null;
let lastHash = "";

function target() {
  if (!THREAD) return URL;
  const sep = URL.includes("?") ? "&" : "?";
  return `${URL}${sep}thread_id=${THREAD}`;
}

function hashOf(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) | 0;
  }
  return String(h);
}

export async function postBackup(reason = "change") {
  if (!URL) return { skipped: "DISCORD_WEBHOOK_URL not set" };
  const data = snapshot();
  const body = JSON.stringify({ reason, at: new Date().toISOString(), data }, null, 2);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");

  const form = new FormData();
  form.append(
    "payload_json",
    JSON.stringify({
      content: `RIXXY MODZ backup (${reason})`,
      allowed_mentions: { parse: [] }
    })
  );
  form.append(
    "files[0]",
    new Blob([body], { type: "application/json" }),
    `rixxy-backup-${stamp}.json`
  );

  const res = await fetch(target(), { method: "POST", body: form });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord ${res.status}: ${text.slice(0, 300)}`);
  }
  return { ok: true, bytes: body.length };
}

export function startAutoBackup() {
  if (!URL) {
    console.log("[discord] backup off: DISCORD_WEBHOOK_URL not set");
    return;
  }
  onChange((state) => {
    const text = JSON.stringify(state.keys) + JSON.stringify(state.config);
    const h = hashOf(text);
    if (h === lastHash) return;
    lastHash = h;
    clearTimeout(timer);
    timer = setTimeout(() => {
      postBackup("auto").catch((err) => console.error("[discord]", err.message));
    }, DEBOUNCE_MS);
  });
  console.log("[discord] auto backup on");
}
