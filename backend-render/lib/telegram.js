'use strict';

/**
 * Telegram WebApp initData verification (HMAC per official spec).
 * secret_key = HMAC_SHA256(key="WebAppData", msg=bot_token)
 * hash == hex(HMAC_SHA256(key=secret_key, msg=data_check_string))
 */

const crypto = require('crypto');
const axios = require('axios');

function verifyInitData(initData, botToken) {
  if (!initData || typeof initData !== 'string' || !botToken) {
    return { ok: false, reason: 'missing' };
  }
  let params;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return { ok: false, reason: 'parse' };
  }
  const hash = params.get('hash');
  if (!hash) return { ok: false, reason: 'no_hash' };

  const pairs = [];
  for (const [k, v] of params.entries()) {
    if (k === 'hash') continue;
    pairs.push(`${k}=${v}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calculated = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  if (calculated !== hash) {
    return { ok: false, reason: 'bad_hash' };
  }

  let user = null;
  const userRaw = params.get('user');
  if (userRaw) {
    try {
      user = JSON.parse(userRaw);
    } catch {
      user = null;
    }
  }

  return {
    ok: true,
    user: user
      ? {
          id: user.id,
          username: user.username || '',
          first_name: user.first_name || '',
          language_code: user.language_code || '',
        }
      : null,
    authDate: params.get('auth_date'),
  };
}

async function sendMessage(token, chatId, text) {
  if (!token || !chatId) return { ok: false, reason: 'no_token_or_chat' };
  try {
    await axios.post(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        chat_id: chatId,
        text: String(text).slice(0, 4000),
        disable_web_page_preview: true,
      },
      { timeout: 8000 }
    );
    return { ok: true };
  } catch (e) {
    const msg = (e.response && e.response.data && JSON.stringify(e.response.data)) || e.message;
    return { ok: false, reason: msg };
  }
}

module.exports = {
  verifyInitData,
  sendMessage,
};
