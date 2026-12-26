// Read the newest backup file from a Discord channel and restore it.
// Use: DISCORD_BOT_TOKEN=... DISCORD_CHANNEL_ID=... npm run restore
import { replaceAll } from "../src/store.js";

const BOT = process.env.DISCORD_BOT_TOKEN || "";
const CHANNEL = process.env.DISCORD_CHANNEL_ID || "";

if (!BOT || !CHANNEL) {
  console.error("Set DISCORD_BOT_TOKEN and DISCORD_CHANNEL_ID first.");
  process.exit(1);
}

const api = (path) =>
  fetch(`https://discord.com/api/v10${path}`, {
    headers: { authorization: `Bot ${BOT}` }
  });

const list = await api(`/channels/${CHANNEL}/messages?limit=50`);
if (!list.ok) {
  console.error("Discord list failed:", list.status, await list.text());
  process.exit(1);
}

const messages = await list.json();
let file = null;
for (const m of messages) {
  for (const a of m.attachments || []) {
    if (a.filename.startsWith("rixxy-backup-") && a.filename.endsWith(".json")) {
      file = a;
      break;
    }
  }
  if (file) break;
}

if (!file) {
  console.error("No rixxy-backup-*.json file found in the channel.");
  process.exit(1);
}

console.log("restoring from", file.filename);
const res = await fetch(file.url);
if (!res.ok) {
  console.error("download failed:", res.status);
  process.exit(1);
}

const data = await res.json();
replaceAll(data);
console.log("restored keys:", Object.keys(data.keys || {}).length);
