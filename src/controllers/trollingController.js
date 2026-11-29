const { listConnections, recordScanLog, getScanLogs } = require('../models/tokenStore');
const { getValidConnection } = require('../services/oauthService');
const { adapters } = require('../services/platforms');
const { analyzeContent } = require('../services/trollingDetector');

function getConnectedAccounts(req, res) {
  const accounts = listConnections(req.userId);
  res.json({ userId: req.userId, count: accounts.length, accounts });
}

async function analyzeSingleText(req, res) {
  const { text, platform = 'manual', author = 'anonymous' } = req.body;
  if (!text || !String(text).trim()) {
    return res.status(400).json({ error: 'Provide non-empty text to analyze.' });
  }

  const analysis = await analyzeContent(text, { platform, author });
  recordScanLog(req.userId, {
    source: platform,
    author,
    ...analysis,
  });

  res.json({ analysis });
}

async function scanConnectedPlatform(req, res) {
  const { platform } = req.params;
  const conn = await getValidConnection(req.userId, platform);
  if (!conn) {
    return res.status(404).json({ error: `Platform '${platform}' is not connected.` });
  }

  const adapter = adapters[platform];
  if (!adapter?.fetchFeedItems) {
    return res.status(400).json({ error: `Live comment/feed ingestion is not supported on ${platform}.` });
  }

  try {
    const items = await adapter.fetchFeedItems(conn);
    const scanned = await Promise.all(
      items.map(async (item) => {
        const analysis = await analyzeContent(item.text, {
          platform: item.platform,
          itemId: item.itemId,
          author: item.author,
          createdAt: item.createdAt,
        });
        if (analysis.riskScore >= 20) {
          recordScanLog(req.userId, { source: platform, author: item.author, ...analysis });
        }
        return { ...item, analysis };
      })
    );

    const flaggedCount = scanned.filter((s) => s.analysis.isTrolling).length;
    res.json({
      platform,
      totalScanned: scanned.length,
      flaggedCount,
      items: scanned,
    });
  } catch (err) {
    res.status(502).json({
      error: `Failed to ingest feed from ${platform}`,
      details: err.response?.data || err.message,
    });
  }
}

function getModerationLogs(req, res) {
  const logs = getScanLogs(req.userId);
  const flaggedCount = logs.filter((l) => l.isTrolling).length;
  res.json({ totalScans: logs.length, flaggedCount, logs });
}

module.exports = {
  getConnectedAccounts,
  analyzeSingleText,
  scanConnectedPlatform,
  getModerationLogs,
};
