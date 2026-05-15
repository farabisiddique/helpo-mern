const jwt = require('jsonwebtoken');

/**
 * Verifies an admin JWT. Admin tokens are signed with the same secret as user
 * tokens but include `kind: 'admin'` so they can't be confused.
 *
 * On success: req.adminId is set.
 */
module.exports = function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.kind !== 'admin') {
      return res.status(403).json({ error: 'Admin token required' });
    }
    req.adminId = decoded.sub;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};
