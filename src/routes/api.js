const express = require('express');
const {
  listPlatforms,
  connectPlatform,
  handleCallback,
  refreshPlatformToken,
  disconnectPlatform,
} = require('../controllers/authController');
const {
  getConnectedAccounts,
  analyzeSingleText,
  scanConnectedPlatform,
  getModerationLogs,
} = require('../controllers/trollingController');

const router = express.Router();

// Multi-Platform OAuth 2.0 Connector
router.get('/platforms', listPlatforms);
router.get('/auth/:platform/connect', connectPlatform);
router.get('/auth/:platform/callback', handleCallback);
router.post('/auth/:platform/refresh', refreshPlatformToken);
router.delete('/auth/:platform/disconnect', disconnectPlatform);
router.get('/social/accounts', getConnectedAccounts);

// Cyber Trolling Detection & Live Feed Scanning
router.post('/trolling/analyze', analyzeSingleText);
router.post('/trolling/scan/:platform', scanConnectedPlatform);
router.get('/trolling/logs', getModerationLogs);

module.exports = router;
