# RIXXY WIRE

Backend and Discord bot for the RIXXY MODZ app.

- `backend/` — license server. Node.js, no database, one JSON file.
  Discord bot for key generation, admin panel for monitoring.

## Start

```bash
cd backend
cp .env.example .env   # fill in the values
npm install
npm start
```

Panel: `http://127.0.0.1:3000/admin`

See `backend/README.md` for the API, the bot commands and the Railway deploy steps.
