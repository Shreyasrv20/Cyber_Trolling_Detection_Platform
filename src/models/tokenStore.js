const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { encrypt, decrypt } = require('../utils/crypto');

const DATA_DIR = path.join(__dirname, '../../data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const DEFAULT_DB = {
  oauthStates: {},
  connections: {},
  scanLogs: [],
};

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_DB, null, 2));
  }
}

function readStore() {
  ensureStore();
  const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  return { ...DEFAULT_DB, ...parsed };
}

function writeStore(data) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2));
}

function saveOAuthState(state, payload) {
  const db = readStore();
  db.oauthStates[state] = { ...payload, createdAt: Date.now() };
  writeStore(db);
}

function consumeOAuthState(state) {
  const db = readStore();
  const record = db.oauthStates[state];
  if (!record) return null;
  delete db.oauthStates[state];
  writeStore(db);
  if (Date.now() - record.createdAt > 10 * 60 * 1000) return null;
  return record;
}

function saveConnection(userId, platform, tokenData, profile = {}) {
  const db = readStore();
  if (!db.connections[userId]) {
    db.connections[userId] = {};
  }
  const existing = db.connections[userId][platform];

  db.connections[userId][platform] = {
    platform,
    connectedAt: existing?.connectedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    expiresAt: tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : existing?.expiresAt || null,
    scope: tokenData.scope || existing?.scope || '',
    accessTokenEncrypted: encrypt(tokenData.access_token),
    refreshTokenEncrypted: tokenData.refresh_token
      ? encrypt(tokenData.refresh_token)
      : existing?.refreshTokenEncrypted || null,
    webhookUrlEncrypted: tokenData.webhook?.url
      ? encrypt(tokenData.webhook.url)
      : existing?.webhookUrlEncrypted || null,
    profile: Object.keys(profile).length > 0 ? profile : existing?.profile || {},
  };

  writeStore(db);
  return getConnection(userId, platform);
}

function getConnection(userId, platform) {
  const db = readStore();
  const entry = db.connections?.[userId]?.[platform];
  if (!entry) return null;

  return {
    platform: entry.platform,
    connectedAt: entry.connectedAt,
    updatedAt: entry.updatedAt,
    expiresAt: entry.expiresAt,
    scope: entry.scope,
    profile: entry.profile,
    accessToken: decrypt(entry.accessTokenEncrypted),
    refreshToken: entry.refreshTokenEncrypted ? decrypt(entry.refreshTokenEncrypted) : null,
    webhookUrl: entry.webhookUrlEncrypted ? decrypt(entry.webhookUrlEncrypted) : null,
  };
}

function listConnections(userId) {
  const db = readStore();
  const userConns = db.connections?.[userId] || {};
  return Object.values(userConns).map((entry) => ({
    platform: entry.platform,
    connectedAt: entry.connectedAt,
    updatedAt: entry.updatedAt,
    expiresAt: entry.expiresAt,
    isExpired: entry.expiresAt ? Date.now() >= entry.expiresAt : false,
    hasRefreshToken: Boolean(entry.refreshTokenEncrypted),
    scope: entry.scope,
    profile: entry.profile,
  }));
}

function removeConnection(userId, platform) {
  const db = readStore();
  if (db.connections?.[userId]?.[platform]) {
    delete db.connections[userId][platform];
    writeStore(db);
    return true;
  }
  return false;
}

function recordScanLog(userId, entry) {
  const db = readStore();
  db.scanLogs.unshift({
    id: uuidv4(),
    userId,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  db.scanLogs = db.scanLogs.slice(0, 300);
  writeStore(db);
}

function getScanLogs(userId) {
  const db = readStore();
  return db.scanLogs.filter((item) => item.userId === userId);
}

module.exports = {
  saveOAuthState,
  consumeOAuthState,
  saveConnection,
  getConnection,
  listConnections,
  removeConnection,
  recordScanLog,
  getScanLogs,
};
