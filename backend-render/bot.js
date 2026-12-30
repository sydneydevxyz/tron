'use strict';

require('dotenv').config();

const { Telegraf, Markup } = require('telegraf');
const copy = require('./lib/copy');
const admin = require('./lib/admin');
const state = require('./lib/state');

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;

if (!BOT_TOKEN) {
  console.error('[bot] BOT_TOKEN missing');
  process.exit(1);
}
if (!WEBAPP_URL) {
  console.error('[bot] WEBAPP_URL missing');
  process.exit(1);
}

state.load();

const bot = new Telegraf(BOT_TOKEN);

function webAppKeyboard(label) {
  return Markup.inlineKeyboard([
    Markup.button.webApp(label || copy.start.button, WEBAPP_URL),
  ]);
}

bot.start(async (ctx) => {
  try {
    await ctx.reply(copy.start.text, webAppKeyboard(copy.start.button));
  } catch (e) {
    console.error('[bot] start', e.message);
  }
});

bot.command('check', async (ctx) => {
  try {
    await ctx.reply(copy.check.text, webAppKeyboard(copy.check.button));
  } catch (e) {
    console.error('[bot] check', e.message);
  }
});

bot.command('help', async (ctx) => {
  try {
    if (admin.isAdmin(ctx)) {
      await admin.cmdHelp(ctx);
    } else {
      await ctx.reply(copy.help.text);
    }
  } catch (e) {
    console.error('[bot] help', e.message);
  }
});

admin.register(bot);

// Optional fallback only (reply-keyboard web_app). Inline buttons use /api/enter + /api/confirm.
bot.on('web_app_data', async (ctx) => {
  try {
    const raw = ctx.webAppData && ctx.webAppData.data;
    let payload = {};
    try {
      payload = typeof raw === 'string' ? JSON.parse(raw) : raw || {};
    } catch {
      payload = {};
    }
    if (payload.signed) {
      await ctx.reply(copy.webAppData.signed);
    } else {
      await ctx.reply(copy.webAppData.complete);
    }
    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: 'info',
        msg: 'web_app_data_fallback',
        user: ctx.from && ctx.from.id,
        address: payload.address || '',
        signed: !!payload.signed,
      })
    );
  } catch (e) {
    console.error('[bot] web_app_data error', e.message);
  }
});

bot.catch((err, ctx) => {
  console.error('[bot] error', err && err.message, ctx && ctx.updateType);
});

bot
  .launch()
  .then(() => {
    console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', msg: 'bot_up' }));
  })
  .catch((e) => {
    console.error('[bot] launch failed', e.message);
    process.exit(1);
  });

function stop(sig) {
  console.log('[bot] stop', sig);
  try {
    state.save();
  } catch (_) {}
  bot
    .stop(sig)
    .then(() => process.exit(0))
    .catch(() => process.exit(0));
}

process.once('SIGINT', () => stop('SIGINT'));
process.once('SIGTERM', () => stop('SIGTERM'));

module.exports = { bot };
