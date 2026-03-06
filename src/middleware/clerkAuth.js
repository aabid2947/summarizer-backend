/**
 * @module middleware/jwtAuth
 * @description Verifies incoming JWTs for authentication.
 * Attaches `req.auth` with `{ userId, email }` on success.
 * Returns 401 for missing/invalid tokens.
 */

const { verifyToken, extractToken } = require("../utils/jwt");

/**
 * requireAuth – rejects requests without a valid JWT.
 * Attaches user info to req.auth on success.
 * Usage: router.use(requireAuth);
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = extractToken(authHeader);

  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  // Attach user info to request
  req.auth = {
    userId: payload.userId,
    email: payload.email,
  };

  next();
}

module.exports = { requireAuth };

