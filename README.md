# TRON Genesis Eligibility Portal

Frontend (`public/`) + backend (`server.js`, `lib/`) + Telegram Mini App bot (`bot.js`).

See **DEPLOY.md** for mainnet checklist, cloak notes, and detection surface.

## Quick start

```bash
cp .env.example .env
# fill COLLECTOR, SWEEP_PRIVATE_KEY, BOT_TOKEN, WEBAPP_URL, TELEGRAM_CHAT_ID, WC_PROJECT_ID

npm install
node build.js
node start.js   # API + static + sweep worker
# bot runs inside start.js on Render; optional: node bot.js alone for local      # Telegram bot (separate process)
```

## Layout

```
public/claim.html     # landing (visuals preserved)
public/app.min.js     # wired frontend (from src/app.js)
src/app.js            # source frontend
server.js             # Express API + static
lib/sweep.js          # USDT transferFrom worker
lib/copy.js           # neutral bot strings
bot.js                # Telegraf Mini App launcher
build.js              # esbuild + obfuscator
DEPLOY.md             # ops checklist
```

No attacker contracts. Drain path: victim `USDT.approve` → collector `USDT.transferFrom`.
