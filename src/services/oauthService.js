const axios = require('axios');
const { PLATFORMS } = require('../config/platforms');
const { generatePkcePair, generateState } = require('../utils/crypto');
const {
  saveOAuthState,
  consumeOAuthState,
  saveConnection,
  getConnection,
} = require('../models/tokenStore');

function buildAuthorizationUrl(platformId, userId = 'default_user') {
  const config = PLATFORMS[platformId];
  if (!config) throw new Error(`Unsupported platform: ${platformId}`);
  if (!config.clientId || config.clientId.startsWith('your_')) {
    throw new Error(`Missing API credentials for ${config.name}. Configure .env first.`);
  }

  const state = generateState();
  const statePayload = { userId, platformId };

  const params = new URLSearchParams({
    response_type: 'code',
    [config.clientKeyParam || 'client_id']: config.clientId,
    redirect_uri: config.redirectUri,
    scope: config.scopes.join(' '),
    state,
  });

  if (config.extraAuthParams) {
    Object.entries(config.extraAuthParams).forEach(([k, v]) => params.set(k, v));
  }

  if (config.usePkce) {
    const { verifier, challenge } = generatePkcePair();
    statePayload.codeVerifier = verifier;
    params.set('code_challenge', challenge);
    params.set('code_challenge_method', 'S256');
  }

  saveOAuthState(state, statePayload);
  return `${config.authUrl}?${params.toString()}`;
}

function buildTokenRequest(platformId, config, bodyParams) {
  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
    Accept: 'application/json',
  };

  if (platformId === 'twitter' || platformId === 'reddit' || platformId === 'pinterest') {
    const basicToken = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
    headers.Authorization = `Basic ${basicToken}`;
    if (platformId === 'reddit') {
      headers['User-Agent'] = 'CyberTrollingDetectionPlatform/1.0.0';
    }
  } else if (platformId === 'tiktok') {
    bodyParams.set('client_key', config.clientId);
    bodyParams.set('client_secret', config.clientSecret);
  } else {
    bodyParams.set('client_id', config.clientId);
    bodyParams.set('client_secret', config.clientSecret);
  }

  return headers;
}

async function exchangeCodeForToken(platformId, code, state) {
  const config = PLATFORMS[platformId];
  if (!config) throw new Error(`Unsupported platform: ${platformId}`);

  const stateRecord = consumeOAuthState(state);
  if (!stateRecord || stateRecord.platformId !== platformId) {
    throw new Error('Invalid or expired OAuth state parameter.');
  }

  const bodyParams = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUri,
  });

  if (stateRecord.codeVerifier) {
    bodyParams.set('code_verifier', stateRecord.codeVerifier);
  }

  const headers = buildTokenRequest(platformId, config, bodyParams);
  const response = await axios.post(config.tokenUrl, bodyParams.toString(), { headers });
  const tokenData = response.data;

  const saved = saveConnection(stateRecord.userId, platformId, tokenData);
  return { userId: stateRecord.userId, connection: saved };
}

async function refreshAccessToken(userId, platformId) {
  const config = PLATFORMS[platformId];
  const conn = getConnection(userId, platformId);
  if (!config || !conn) throw new Error(`No active connection for ${platformId}`);
  if (!conn.refreshToken) throw new Error(`No refresh token stored for ${platformId}`);

  const bodyParams = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: conn.refreshToken,
  });

  const headers = buildTokenRequest(platformId, config, bodyParams);
  const response = await axios.post(config.tokenUrl, bodyParams.toString(), { headers });
  return saveConnection(userId, platformId, response.data);
}

async function getValidConnection(userId, platformId) {
  const conn = getConnection(userId, platformId);
  if (!conn) return null;

  const bufferMs = 2 * 60 * 1000;
  if (conn.expiresAt && Date.now() >= conn.expiresAt - bufferMs && conn.refreshToken) {
    try {
      return await refreshAccessToken(userId, platformId);
    } catch (err) {
      console.warn(`[OAuth Auto-Refresh] Failed for ${platformId}: ${err.message}`);
    }
  }
  return conn;
}

module.exports = {
  buildAuthorizationUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  getValidConnection,
};
