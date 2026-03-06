/**
 * @module config/env
 * @description Loads and validates required environment variables.
 * Throws on startup if any critical variable is missing so the
 * process fails fast rather than at the first request.
 */

const dotenv = require("dotenv");
dotenv.config();

const required = [
  "DATABASE_URL",
  "JWT_SECRET",
];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required env variable: ${key}`);
  }
}

module.exports = {
  PORT: parseInt(process.env.PORT, 10) || 4000,
  NODE_ENV: process.env.NODE_ENV || "development",
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_SECRET: process.env.JWT_SECRET,
  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 60_000,
  RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 30,
  CORS_ORIGIN: process.env.CORS_ORIGIN || "http://localhost:3000",
};
