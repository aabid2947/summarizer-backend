/**
 * @module middleware/rateLimiter
 * @description Fixed-window rate limiter keyed by authenticated user ID.
 * Falls back to IP-based limiting for unauthenticated routes.
 * Prevents a compromised client from flooding the DB with fake usage logs.
 */

const rateLimit = require("express-rate-limit");
const { RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_REQUESTS } = require("../config/env");

const rateLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: RATE_LIMIT_MAX_REQUESTS,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // prefer Clerk userId when available, else fallback to IP
    return req.auth?.userId || req.ip;
  },
  message: {
    error: "Too many requests. Please try again later.",
  },
});

module.exports = rateLimiter;
