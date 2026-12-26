// Send the current data to Discord now. Use: npm run backup
import "node:process";
import { load } from "../src/store.js";
import { postBackup } from "../src/discord.js";

load();
try {
  const out = await postBackup("manual");
  console.log("backup ok:", out);
} catch (err) {
  console.error("backup failed:", err.message);
  process.exit(1);
}
