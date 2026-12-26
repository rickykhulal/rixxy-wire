# RIXXY MODZ backend

License server for the RIXXY MODZ app. Node.js only. No database. Data is one JSON file.
The Discord bot makes the keys. A copy of the data goes to Discord on every change.

## What the app calls

| Method | Path | Body | Answer |
| --- | --- | --- | --- |
| GET | `/api/apk-status?appId=...` | - | `state`, `message`, `communityUrl` |
| POST | `/api/apk-activate` | `{key, device, appId, version}` | `{valid, expiresAt?, code?, reason?}` |
| POST | `/api/apk-heartbeat` | `{key, device}` | `{ok, code, message}` |

The app reads `expiresAt` as `yyyy-MM-dd'T'HH:mm:ss.SSS'Z'` (UTC). No `expiresAt` means a permanent key.

Codes the app understands: `VALID`, `INVALID_KEY`, `EXPIRED_KEY`, `REVOKED_KEY`, `BANNED`,
`DEVICE_LIMIT`, `DEVICE_MISMATCH`, `MAINTENANCE`, `DISABLED`.

## Device lock

The app sends a hardware ID. It is a SHA-256 hash of the Android ID, the boot ID, the serial and the
model. It stays the same after the app data is cleared, so one key stays on one device.

Each key has a device limit (default 1). The second device gets `DEVICE_LIMIT`.

## Discord bot

The bot name is `RIXXY MODZ WIRE`. Only the owner can use the key commands.

| Command | What it does |
| --- | --- |
| `/setup` | Makes `wire-keys`, `wire-logs`, `wire-panel`. Private channels. |
| `/key plan:<1d\|7d\|30d\|permanent> devices:<n> note:<name>` | Makes a key and posts it in the log |
| `/ban key:<key> reason:<text>` | Bans a key |
| `/unban key:<key>` | Makes a banned key active again |
| `/revoke key:<key>` | Revokes a key for good |
| `/keyinfo key:<key>` | Shows one key and the devices on it |
| `/keys` | Shows the last 15 keys |
| `/panel` | Shows the panel link, a "Make key" button and the counters |

Every key made or banned is posted in `wire-logs`.

## Admin API

All admin routes need the header `x-admin-token` or `?token=`.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/admin/state` | Config and all keys |
| GET | `/api/admin/live` | Who is online now (last 5 minutes) and totals |
| GET | `/api/admin/events?limit=200` | Audit log: activate, heartbeat, key changes |
| POST | `/api/admin/config` | Change config |
| POST | `/api/admin/keys` | Make 1 to 100 keys |
| POST | `/api/admin/keys/:key/:action` | ban, revoke, disable, enable, reset-devices, permanent |
| POST | `/api/admin/keys/:key/extend` | Add days |
| DELETE | `/api/admin/keys/:key` | Delete a key |
| POST | `/api/admin/backup` | Backup to Discord now |
| POST | `/api/admin/restore` | Load a backup |
| GET | `/api/admin/export` | Full data dump |

## Environment variables

| Name | Needed | Meaning |
| --- | --- | --- |
| `PORT` | no | Port. Railway sets it. Default 3000. |
| `ADMIN_TOKEN` | yes | Password for the panel and the admin API. Empty = admin locked. |
| `DATA_DIR` | no | Folder for `data.json`. Use `/data` on Railway. Default `./data`. |
| `DISCORD_BOT_TOKEN` | for the bot | Bot token |
| `DISCORD_GUILD_ID` | for the bot | Server id |
| `DISCORD_OWNER_ID` | for the bot | The only user that can make keys |
| `PANEL_URL` | no | Public URL, used by `/panel` |
| `DISCORD_WEBHOOK_URL` | no | Webhook for the backup |
| `DISCORD_BACKUP_THREAD_ID` | no | Post backups in one thread |
| `DISCORD_BACKUP_DEBOUNCE_MS` | no | Wait before a backup. Default 8000 |

Do not put the real values in git. Use `.env` on your machine and Railway **Variables** on the server.

## Run locally

```bash
cd backend
cp .env.example .env      # fill it in
npm install
npm start
```

Open `http://127.0.0.1:3000/admin` and paste the admin token.

## Host on Railway

1. Push this folder to GitHub.
2. Railway: **New Project → Deploy from GitHub repo** → pick the repo.
   If `backend` is a subfolder, set **Root Directory** to `backend`.
3. **Variables**: add `ADMIN_TOKEN`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `DISCORD_OWNER_ID`,
   `DATA_DIR=/data`, and `PANEL_URL` after Railway gives you the URL.
4. **Volume**: mount at `/data`. Without it, keys are lost on every deploy.
5. Railway runs `node src/server.js` and checks `/healthz`.

## Backup and restore

- Every change posts a `rixxy-backup-<date>.json` file to the Discord webhook channel.
- Manual backup: button in the panel, or `npm run backup`.
- Restore: `DISCORD_BOT_TOKEN=... DISCORD_CHANNEL_ID=... npm run restore`
- Export and import are also in the admin API.

## Point the app at this server

```bash
python work/repoint_server.py https://your-app.up.railway.app
```

Then rebuild, align and sign.
