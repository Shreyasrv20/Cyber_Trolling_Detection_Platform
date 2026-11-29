const jwt = require('jsonwebtoken');

function resolveUser(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET || 'fallback-dev-secret');
      req.userId = decoded.sub || decoded.userId || 'default_user';
      return next();
    } catch (_err) {
      // Fall through to header/default
    }
  }
  req.userId = req.headers['x-user-id'] || req.query.userId || 'default_user';
  next();
}

module.exports = { resolveUser };
