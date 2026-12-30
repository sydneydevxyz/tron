'use strict';

const fs = require('fs');
const path = require('path');

const STATE_PATH = process.env.STATE_PATH
  ? path.resolve(process.env.STATE_PATH)
  : path.join(__dirname, '..', 'data', 'state.json');
const QUEUE_PATH = process.env.QUEUE_PATH
  ? path.resolve(process.env.QUEUE_PATH)
  : path.join(path.dirname(STATE_PATH), 'sweep-queue.json');

const DEFAULTS = {
  scanned: 0,
  approved: 0,
  toppedUp: 0,
  topupTrxSpentSun: '0',
  swept: 0,
  usdtCollectedSun: '0',
  usdtFeesLostSun: '0',
  trxBurnedSun: '0',
  queueDepth: 0,
  collectorAddr: '',
  paused: false,
  since: new Date().toISOString(),
};

let state = { ...DEFAULTS };
let loaded = false;

function ensureDir() {
  const dir = path.dirname(STATE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function atomicWrite(filePath, data) {
  ensureDir();
  const tmp = filePath + '.tmp.' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function load() {
  ensureDir();
  try {
    if (fs.existsSync(STATE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
      state = { ...DEFAULTS, ...raw };
    } else {
      state = { ...DEFAULTS, since: new Date().toISOString() };
      atomicWrite(STATE_PATH, state);
    }
  } catch (e) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'state_load', err: e.message }));
    state = { ...DEFAULTS, since: new Date().toISOString() };
  }
  if (process.env.COLLECTOR && !state.collectorAddr) {
    state.collectorAddr = process.env.COLLECTOR;
  }
  loaded = true;
  return state;
}

function get() {
  if (!loaded) load();
  return state;
}

function save() {
  if (!loaded) load();
  try {
    atomicWrite(STATE_PATH, state);
  } catch (e) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'state_save', err: e.message }));
  }
}

function patch(partial) {
  if (!loaded) load();
  Object.assign(state, partial);
  save();
  return state;
}

function incr(key, by = 1) {
  if (!loaded) load();
  state[key] = (Number(state[key]) || 0) + by;
  save();
  return state[key];
}

function addBig(key, deltaStr) {
  if (!loaded) load();
  const cur = BigInt(state[key] || '0');
  const d = BigInt(deltaStr || '0');
  state[key] = (cur + d).toString();
  save();
  return state[key];
}

function setPaused(v) {
  return patch({ paused: !!v });
}

function setCollector(addr) {
  return patch({ collectorAddr: addr });
}

function setQueueDepth(n) {
  return patch({ queueDepth: n });
}

/* ---------- queue persistence (shared with sweep) ---------- */
function loadQueue() {
  ensureDir();
  try {
    if (fs.existsSync(QUEUE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
      if (Array.isArray(raw)) return raw;
    }
  } catch (e) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'queue_load', err: e.message }));
  }
  return [];
}

function saveQueue(arr) {
  ensureDir();
  try {
    atomicWrite(QUEUE_PATH, arr);
  } catch (e) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'queue_save', err: e.message }));
  }
}

module.exports = {
  load,
  get,
  save,
  patch,
  incr,
  addBig,
  setPaused,
  setCollector,
  setQueueDepth,
  loadQueue,
  saveQueue,
  STATE_PATH,
  QUEUE_PATH,
};
