const jwt = require('jsonwebtoken');

/**
 * Decodes the bearer token if present and sets req.userId, but does NOT
 * reject requests that lack a valid token. Use on endpoints that should be
 * publicly browsable but want to know the viewer when they are signed in
 * (e.g. so a logged-in seeker can be filtered out of "browse open orders").
 */
function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.sub;
  } catch {
    // invalid / expired token — treat as anonymous
  }
  next();
}

module.exports = optionalAuth;
