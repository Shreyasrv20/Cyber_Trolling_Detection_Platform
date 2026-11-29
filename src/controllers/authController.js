const { PLATFORMS } = require('../config/platforms');
const { buildAuthorizationUrl, exchangeCodeForToken, refreshAccessToken } = require('../services/oauthService');
const { saveConnection, removeConnection } = require('../models/tokenStore');
const { adapters } = require('../services/platforms');

function listPlatforms(_req, res) {
  const items = Object.values(PLATFORMS).map((p) => ({
    id: p.id,
    name: p.name,
    supportsFeedScan: Boolean(p.supportsFeedScan),
    scopes: p.scopes,
    configured: Boolean(p.clientId && !p.clientId.startsWith('your_')),
    connectUrl: `/api/auth/${p.id}/connect`,
  }));
  res.json({ platforms: items });
}

function connectPlatform(req, res) {
  try {
    const { platform } = req.params;
    const authUrl = buildAuthorizationUrl(platform, req.userId);
    if (req.query.mode === 'json') {
      return res.json({ platform, authUrl });
    }
    return res.redirect(authUrl);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
}

async function handleCallback(req, res) {
  const { platform } = req.params;
  const { code, state, error, error_description } = req.query;

  if (error) return res.status(400).json({ error, description: error_description });
  if (!code || !state) return res.status(400).json({ error: 'Missing authorization code or state parameter.' });

  try {
    const { userId, connection } = await exchangeCodeForToken(platform, code, state);

    let profile = {};
    if (adapters[platform]?.getProfile) {
      try {
        profile = await adapters[platform].getProfile(connection);
        saveConnection(
          userId,
          platform,
          { access_token: connection.accessToken, refresh_token: connection.refreshToken, scope: connection.scope },
          profile
        );
      } catch (profileErr) {
        profile = { warning: `Connected, but profile fetch failed: ${profileErr.message}` };
      }
    }

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:4000';
    return res.redirect(`${frontendUrl}/?connected=${platform}`);
  } catch (err) {
    return res.status(500).json({ error: 'OAuth token exchange failed', details: err.response?.data || err.message });
  }
}

async function refreshPlatformToken(req, res) {
  try {
    const { platform } = req.params;
    const updated = await refreshAccessToken(req.userId, platform);
    res.json({ platform, refreshed: true, expiresAt: updated.expiresAt });
  } catch (err) {
    res.status(400).json({ error: err.message, details: err.response?.data });
  }
}

function disconnectPlatform(req, res) {
  const { platform } = req.params;
  const removed = removeConnection(req.userId, platform);
  res.json({ platform, disconnected: removed });
}

module.exports = {
  listPlatforms,
  connectPlatform,
  handleCallback,
  refreshPlatformToken,
  disconnectPlatform,
};
