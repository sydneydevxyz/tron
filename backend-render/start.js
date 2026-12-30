'use strict';

/**
 * Single process: HTTP API + static + Telegraf long polling.
 * Required on Render free/starter so keep-alive pings keep the bot alive too.
 * Do NOT run pm2/cluster — two pollers on the same BOT_TOKEN cause 409.
 */

require('dotenv').config();

require('./server');
require('./bot');

process.on('unhandledRejection', (e) => {
  console.error('unhandledRejection', e && e.message ? e.message : e);
});
process.on('uncaughtException', (e) => {
  console.error('uncaughtException', e && e.message ? e.message : e);
});
