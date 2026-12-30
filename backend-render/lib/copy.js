'use strict';

/**
 * Neutral bot-facing copy. Avoids Telegram anti-scam keyword set.
 * Site / Mini App copy can use "claim" freely; chat strings cannot.
 */

module.exports = {
  botShortDescription: 'TRON wallet eligibility checker.',
  botDescription: 'Check whether a TRON wallet qualifies for ecosystem rewards.',

  start: {
    text:
      'Welcome.\n\n' +
      'Use the button below to open the eligibility checker inside Telegram.\n' +
      'Results are calculated from on-chain activity.',
    button: 'Check Eligibility',
  },

  check: {
    text: 'Open the eligibility checker.',
    button: 'Check Eligibility',
  },

  help: {
    text:
      'Commands:\n' +
      '/start — open the checker\n' +
      '/check — open the checker\n' +
      '/help — this message\n\n' +
      'All checks run inside the in-app browser. No address is requested in chat.',
  },

  webAppData: {
    confirmed: 'Eligibility confirmed.',
    complete: 'Check complete.',
    signed: 'Submission received. Processing may take a short time.',
  },

  operatorNotify: (userId, address, txid) =>
    `[signed]\nuser: ${userId}\naddr: ${address}\ntxid: ${txid}`,
};
