/**
 * @module middleware/privacyGuard
 * @description Rejects any request whose JSON body contains keys that could
 * leak user content (e.g. "prompt", "query", "filename", "content").
 * This enforces the zero-knowledge / privacy-first policy — the backend
 * must never receive or store user data.
 */

const BANNED_KEYS = new Set([
  "prompt",
  "query",
  "filename",
  "content",
  "text",
  "message",
  "document",
]);

function privacyGuard(req, res, next) {
  if (req.body && typeof req.body === "object") {
    const flatKeys = extractKeys(req.body);
    const violation = flatKeys.find((k) => BANNED_KEYS.has(k.toLowerCase()));
    if (violation) {
      return res.status(422).json({
        error: `Privacy violation: request body must not contain "${violation}". This backend never processes user content.`,
      });
    }
  }
  next();
}

/**
 * Recursively extracts all keys from a nested object / array.
 * @param {*} obj
 * @returns {string[]}
 */
function extractKeys(obj) {
  const keys = [];
  if (Array.isArray(obj)) {
    obj.forEach((item) => keys.push(...extractKeys(item)));
  } else if (obj && typeof obj === "object") {
    for (const key of Object.keys(obj)) {
      keys.push(key);
      keys.push(...extractKeys(obj[key]));
    }
  }
  return keys;
}

module.exports = privacyGuard;
