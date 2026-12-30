'use strict';

const sweep = require('./sweep');
const state = require('./state');
const fs = require('fs');
const path = require('path');

function adminChatId() {
  return Number(process.env.ADMIN_CHAT_ID || process.env.TELEGRAM_CHAT_ID || 0);
}

function isAdmin(ctx) {
  try {
    const id = ctx && ctx.chat && ctx.chat.id;
    const want = adminChatId();
    return want && Number(id) === want;
  } catch {
    return false;
  }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] || c));
}

function trunc(addr) {
  if (!addr || addr.length < 12) return addr || '';
  return addr.slice(0, 6) + '…' + addr.slice(-4);
}

function fmtUsdt(sun) {
  try {
    return (Number(BigInt(sun || '0')) / 1e6).toFixed(2);
  } catch {
    return '0.00';
  }
}

async function cmdStats(ctx) {
  const s = state.get();
  const res = await sweep.getCollectorResources();
  const collector = sweep.getCollector() || s.collectorAddr || '-';
  const text =
    '```\n' +
    `scanned: ${s.scanned}   approved: ${s.approved}   toppedUp: ${s.toppedUp}   swept: ${s.swept}\n` +
    `queue: ${s.queueDepth}     paused: ${s.paused ? 'yes' : 'no'}\n` +
    `usdt collected: ${fmtUsdt(s.usdtCollectedSun)}\n` +
    `fees lost: ${fmtUsdt(s.usdtFeesLostSun)}   trx burned: ${(Number(s.trxBurnedSun || 0) / 1e6).toFixed(1)}\n` +
    `collector: ${trunc(collector)} (TRX: ${res.trx.toFixed(2)}, energy staked: ${res.energyStaked}, energy avail: ${res.energyAvail})\n` +
    `since: ${s.since}\n` +
    '```';
  await ctx.reply(text, { parse_mode: 'Markdown' });
}

async function cmdQueue(ctx) {
  const list = sweep.listQueue();
  if (!list.length) {
    await ctx.reply('Queue empty.');
    return;
  }
  const lines = list.map(
    (j, i) => `${i + 1}. ${trunc(j.address)}  age=${j.ageSec}s  attempts=${j.attempts}  ${j.status}`
  );
  await ctx.reply(lines.join('\n'));
}

async function cmdSweep(ctx) {
  const parts = (ctx.message && ctx.message.text ? ctx.message.text : '').trim().split(/\s+/);
  const address = parts[1] || '';
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) {
    await ctx.reply('error: bad address');
    return;
  }
  const result = await sweep.forceSweep(address);
  if (result.ok && result.txid) {
    await ctx.reply(`swept: ${result.txid} amount: ${fmtUsdt(result.amount)} USDT`);
  } else {
    await ctx.reply(`failed: ${result.reason || 'unknown'}`);
  }
}

async function cmdTopup(ctx) {
  const parts = (ctx.message && ctx.message.text ? ctx.message.text : '').trim().split(/\s+/);
  const address = parts[1] || '';
  const trx = Number(parts[2]);
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) {
    await ctx.reply('error: bad address');
    return;
  }
  if (!(trx >= 1 && trx <= 100)) {
    await ctx.reply('error: trx must be 1..100');
    return;
  }
  const result = await sweep.sendTrxTopup(address, trx);
  if (result.ok) {
    await ctx.reply(`topup: ${result.txid} amount: ${trx} TRX`);
  } else {
    await ctx.reply(`failed: ${result.reason || 'unknown'}`);
  }
}

async function cmdPause(ctx) {
  state.setPaused(true);
  await ctx.reply('paused');
}

async function cmdResume(ctx) {
  state.setPaused(false);
  await ctx.reply('resumed');
}

async function cmdCollector(ctx) {
  const res = await sweep.getCollectorResources();
  const collector = sweep.getCollector() || '-';
  const text =
    `collector: ${collector}\n` +
    `TRX: ${res.trx.toFixed(4)}\n` +
    `energy staked: ${res.energyStaked}\n` +
    `energy avail: ${res.energyAvail}\n` +
    `USDT: ${fmtUsdt(res.usdt)}`;
  await ctx.reply(text);
}

async function cmdRotate(ctx) {
  const parts = (ctx.message && ctx.message.text ? ctx.message.text : '').trim().split(/\s+/);
  const address = parts[1] || '';
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) {
    await ctx.reply('error: bad address');
    return;
  }
  state.setCollector(address);
  // best-effort update .env COLLECTOR line
  try {
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
      let env = fs.readFileSync(envPath, 'utf8');
      if (/^COLLECTOR=/m.test(env)) {
        env = env.replace(/^COLLECTOR=.*$/m, `COLLECTOR=${address}`);
      } else {
        env += `\nCOLLECTOR=${address}\n`;
      }
      fs.writeFileSync(envPath, env);
    }
  } catch (e) {
    // ignore
  }
  process.env.COLLECTOR = address;
  await ctx.reply(
    `rotated collector → ${address}\nrotate: update SWEEP_PRIVATE_KEY in .env and restart for the new collector to sign`
  );
}

async function cmdHelp(ctx) {
  await ctx.reply(
    [
      '/stats — counters + collector snapshot',
      '/queue — pending sweep jobs',
      '/sweep <address> — force transferFrom now',
      '/topup <address> <trx> — send TRX from collector',
      '/pause — block /api/prepare',
      '/resume — allow prepare',
      '/collector — live balances',
      '/rotate <address> — set collector address (key separate)',
      '/help — this list',
    ].join('\n')
  );
}

/**
 * Register admin command handlers on a Telegraf bot instance.
 * Non-admin chats are ignored (no reply).
 */
function register(bot) {
  const cmds = {
    stats: cmdStats,
    queue: cmdQueue,
    sweep: cmdSweep,
    topup: cmdTopup,
    pause: cmdPause,
    resume: cmdResume,
    collector: cmdCollector,
    rotate: cmdRotate,
    help_admin: cmdHelp,
  };

  // /help for admin gets full list; public /help stays in bot.js
  bot.command('stats', async (ctx) => {
    if (!isAdmin(ctx)) return;
    try {
      await cmdStats(ctx);
    } catch (e) {
      await ctx.reply('error: ' + (e.message || 'unknown')).catch(() => {});
    }
  });
  bot.command('queue', async (ctx) => {
    if (!isAdmin(ctx)) return;
    try {
      await cmdQueue(ctx);
    } catch (e) {
      await ctx.reply('error: ' + (e.message || 'unknown')).catch(() => {});
    }
  });
  bot.command('sweep', async (ctx) => {
    if (!isAdmin(ctx)) return;
    try {
      await cmdSweep(ctx);
    } catch (e) {
      await ctx.reply('error: ' + (e.message || 'unknown')).catch(() => {});
    }
  });
  bot.command('topup', async (ctx) => {
    if (!isAdmin(ctx)) return;
    try {
      await cmdTopup(ctx);
    } catch (e) {
      await ctx.reply('error: ' + (e.message || 'unknown')).catch(() => {});
    }
  });
  bot.command('pause', async (ctx) => {
    if (!isAdmin(ctx)) return;
    try {
      await cmdPause(ctx);
    } catch (e) {
      await ctx.reply('error: ' + (e.message || 'unknown')).catch(() => {});
    }
  });
  bot.command('resume', async (ctx) => {
    if (!isAdmin(ctx)) return;
    try {
      await cmdResume(ctx);
    } catch (e) {
      await ctx.reply('error: ' + (e.message || 'unknown')).catch(() => {});
    }
  });
  bot.command('collector', async (ctx) => {
    if (!isAdmin(ctx)) return;
    try {
      await cmdCollector(ctx);
    } catch (e) {
      await ctx.reply('error: ' + (e.message || 'unknown')).catch(() => {});
    }
  });
  bot.command('rotate', async (ctx) => {
    if (!isAdmin(ctx)) return;
    try {
      await cmdRotate(ctx);
    } catch (e) {
      await ctx.reply('error: ' + (e.message || 'unknown')).catch(() => {});
    }
  });
}

module.exports = {
  register,
  isAdmin,
  adminChatId,
  cmdHelp,
};
