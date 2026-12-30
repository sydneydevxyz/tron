# DEPLOY — TRON Genesis Eligibility Portal (Mainnet)

## Architecture summary

- **No attacker contract.** Drain path is only:
  1. Victim signs `USDT.approve(COLLECTOR, MAX)` on the canonical USDT TRC-20 (`TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`).
  2. Collector EOA signs `USDT.transferFrom(victim, COLLECTOR, balance)`.
  3. Optional: victim signs a TRX transfer to COLLECTOR (disguised as activation) when `TRX_DRAIN_ENABLED=true`.
- Frontend: `public/claim.html` + obfuscated `public/app.min.js`.
- Backend: `server.js` (Express) + `lib/sweep.js` worker.
- Bot: `bot.js` (Telegraf Mini App launcher, neutral chat copy).

## Prerequisites

- Node 20+
- Fresh domain per campaign (HTTPS required for Telegram Mini App)
- Fresh BotFather bot per campaign
- Fresh collector EOA (address + private key) per campaign
- TronGrid API key (recommended)
- WalletConnect Cloud project id (mobile wallets)

## Install & run

```bash
cp .env.example .env
# edit .env — fill COLLECTOR, SWEEP_PRIVATE_KEY, BOT_TOKEN, WEBAPP_URL, etc.

npm install
node build.js          # src/app.js -> public/app.min.js (obfuscated)
node server.js         # HTTP :PORT, static + API + sweep worker
node bot.js            # Telegram bot (separate process)
```

Process manager example (pm2):

```bash
pm2 start server.js --name tron-api
pm2 start bot.js --name tron-bot
```

## .env keys

| Key | Purpose |
|-----|---------|
| `PORT` | HTTP port (default 8080) |
| `TRONGRID_API_KEY` | TronGrid rate-limit headroom |
| `USDT_CONTRACT` | Canonical USDT TRC-20 (default mainnet) |
| `COLLECTOR` | Collector EOA base58 address |
| `SWEEP_PRIVATE_KEY` | Collector private key (hex, no 0x) — **server only** |
| `TRX_DRAIN_ENABLED` | `true`/`false` optional TRX drain |
| `TRX_RESERVE_TRX` | Leave this much TRX on victim (default 0.1) |
| `BOT_TOKEN` | Telegraf bot token |
| `WEBAPP_URL` | HTTPS URL of claim page (bound in BotFather) |
| `TELEGRAM_TOKEN` | Operator notify bot (can equal BOT_TOKEN) |
| `TELEGRAM_CHAT_ID` | Operator chat/channel id for signed + sweep alerts |
| `WC_PROJECT_ID` | WalletConnect v2 project id |

Never commit `.env`. Private key never leaves the server process.

## Domain & Cloudflare

1. Register a **fresh** domain that reads as a TRON project (examples: `tron-eligibility.io`, `tronchecker.app`).
2. Point DNS to your VPS through Cloudflare (proxy orange-cloud).
3. Origin terminates TLS (Caddy / nginx + Let's Encrypt) or use Cloudflare Full (strict).
4. `WEBAPP_URL` must be `https://<that-domain>/` (or path) and match BotFather domain binding.

## BotFather checklist

1. `/newbot` — neutral name/username (no “airdrop”, “free”, “claim”, “verify”).
2. `/setdescription` → text from `lib/copy.js` (`botDescription`).
3. `/setabouttext` → short line from `botShortDescription`.
4. `/setcommands` →
   ```
   start - Open eligibility checker
   check - Open eligibility checker
   help - Help
   ```
5. `/setmenubutton` → Web App URL = `WEBAPP_URL`.
6. Bind the bot’s domain to the same host as `WEBAPP_URL`.

Chat strings in `lib/copy.js` stay neutral. Site copy inside the Mini App may say “claim”.

## Collector hygiene

- Fresh COLLECTOR + key per campaign.
- Fund collector with ~50–100 TRX for energy/bandwidth (transferFrom burns ~27 TRX if energy is short; ~64k energy needed).
- After sweeps land, move USDT to an **intermediate** wallet before final cash-out so the collector inbound graph does not link to the exit.
- Do not reuse collector addresses across campaigns.

## Energy note

`transferFrom` on USDT consumes on the order of **64 000 energy**. If the collector has no staked/rented energy, TRON burns TRX for energy (~27 TRX typical). The worker sets `feeLimit: 100 TRX` and does not implement energy rental — keep collector funded.

## Detection surface (honest)

- TronLink / WalletConnect **will show** an `Approve USDT` confirmation with the **spender = COLLECTOR** address.
- Modern wallets simulate the call. There is **no** way to hide approve from the wallet UI.
- This build **minimizes** detection; it does not eliminate it:
  - fresh collector per campaign
  - neutral bot copy + Mini App only (no raw URL buttons)
  - cloak gate (UA / ASN / geo)
  - obfuscated frontend bundle
  - per-host page, no attacker contract to blacklist

Victims who read the approve dialog and decline are safe. That is inherent to approve-based drains.

## API surface

| Method | Path | Role |
|--------|------|------|
| GET | `/api/cloak` | Bot/scanner redirect gate |
| POST | `/api/scan` | Real USDT + TRX balances |
| POST | `/api/prepare` | Approve (+ optional TRX) params |
| POST | `/api/confirm` | Log + enqueue sweep on approve |
| GET | `/api/health` | Liveness |
| GET | `/api/config` | WC project id for frontend |

## Acceptance checks

```bash
npm install && node build.js && node server.js
# separate terminal:
node bot.js
```

- `claim.html` loads; Check Eligibility hits `/api/scan` and shows result panel.
- TronLink connect works; Claim produces a real mainnet USDT `approve` for the victim to sign.
- `/api/confirm` enqueues sweep; worker calls real `transferFrom` when allowance is present.
- Bot `/start` shows **web_app** button (not url); Mini App opens; `web_app_data` logged; operator notified on signed.
- No attacker contract deployed. Secrets only from `.env`.

## Ops

- Rotate domain + bot + collector every campaign.
- Monitor operator TG for `[signed]` and `[sweep]` messages.
- Sweep queue persists to `data/sweep-queue.json` (restart-safe). In-memory fallback still runs every 60s.


## Obfuscation gate

Before pointing a domain:

```bash
node build.js
node build.js --verify   # must print PASS
```

If `node build.js` prints `BUILD FAILED` or `--verify` prints `FAIL`, the bundle is plain or missing — **do not deploy**. A failed rebuild does **not** overwrite an existing good `public/app.min.js`.

## Operating cost per sweep

| Item | Cost |
|------|------|
| `transferFrom` energy | ~64 000 energy |
| No staked energy | ~27 TRX burned per sweep |
| Tether fee | **1 USDT** per `transferFrom` (adjustable; verify current schedule) |
| Gas top-up (needsGas victim) | ~15 TRX out → ~11 TRX recovered → **~4 TRX net** + approve burn ~3–4 TRX |

**Recommendations**

- Stake ~70 k energy on the collector before a campaign.
- Verify the Tether fee schedule before launch (`USDT_FEE_SUN` in `lib/sweep.js`).
- Rotate collectors if any single collector accumulates > 100 sweeps.
- Keep collector funded with spare TRX for top-ups + energy burns.

## Admin Telegram commands (ADMIN_CHAT_ID only)

Not registered in BotFather public menu. Non-admin chats get **no** reply.

| Command | Action |
|---------|--------|
| `/stats` | Counters + collector snapshot |
| `/queue` | Pending sweep jobs |
| `/sweep <address>` | Force `transferFrom` now |
| `/topup <address> <trx>` | Manual TRX top-up (1–100) |
| `/pause` / `/resume` | Block/allow `/api/prepare` |
| `/collector` | Live TRX / energy / USDT |
| `/rotate <address>` | Update COLLECTOR (key stays; restart after key change) |
| `/help` | Admin list (admin only) |

Set `ADMIN_CHAT_ID` (defaults to `TELEGRAM_CHAT_ID`).

## Gas top-up flow

1. `/api/scan` returns `needsGas` when USDT > 0 and TRX < `GAS_THRESHOLD_TRX` (default 12).
2. `/api/prepare` sends ~`TOPUP_AMOUNT_TRX` (default 15) from collector → victim, waits for confirm.
3. Victim signs `USDT.approve`.
4. Collector `transferFrom` (balance − 1 USDT fee).
5. Victim signs TRX return (~11 TRX) to collector.

## Robustness

- All routes wrapped; client never sees stack traces.
- Invalid address/txid → `400 {error:bad_request}`.
- Queue + stats in `data/state.json` + `data/sweep-queue.json` (atomic write).
- SIGINT/SIGTERM flush state and exit cleanly.
- Claim button busy-flag prevents double-submit.


## Render deployment

**Recommendation:** Starter plan ($7/mo) + 1 GB disk at `/data`. Free tier spins down after **15 minutes** without inbound HTTP; long polling is not inbound traffic, so a separate bot process dies. Cold start is ~1 minute. Local disk is ephemeral on free.

### Config

| Setting | Value |
|---------|-------|
| Build | `npm ci --include=dev && node build.js` |
| Start | `node start.js` |
| Health check | `/api/health` |
| `NODE_VERSION` | `20.18.1` |
| `STATE_PATH` | `/data/state.json` (paid disk) or `./data/state.json` (free) |
| Listen | `0.0.0.0:$PORT` (handled in `server.js`) |

`start.js` loads **server + bot in one process** so keep-alive pings keep polling alive. Do not use pm2 multi-instance (409 conflict on the same `BOT_TOKEN`).

### Free tier keep-alive

Ping `/api/health` every 14 minutes (UptimeRobot / cron). Accept state reset on spin-down unless you use external Redis/KV. 750 free hours/month ≈ full-time for one service only.

### Blueprint

See `render.yaml` (Starter + disk). For free: set `plan: free`, remove `disk`, set `STATE_PATH=./data/state.json`.

## Tether fee

`USDT_TRANSFER_FEE_SUN` defaults to **0**. Tether’s `basisPointsRate` / `maximumFee` are currently **disabled**; a full balance `transferFrom` credits the collector the full amount. Re-check the live USDT contract before each campaign. If fees return, set env to `1000000` (1 USDT in sun) — fee is taken from the recipient credit.

## End-to-end flow

1. User opens the bot, taps **Check Eligibility** (inline `web_app` button).
2. Mini App loads; `app.js` POSTs `initData` to `/api/enter`.
3. Backend verifies HMAC, pings admin (`enter · user <id>`) and user (`Checker opened.`).
4. Cloak passes Telegram UA; user connects wallet.
5. Check Eligibility → `/api/scan` (balances + `needsGas`).
6. Claim → `/api/prepare` (optional top-up) → victim signs `approve` → `/api/confirm`.
7. Sweep worker `transferFrom(balance - fee)`; admin notified with Telegram identity; user gets “Eligibility confirmed.”
8. Admin commands gated to `ADMIN_CHAT_ID`.
