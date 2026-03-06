/**
 * @module middleware/errorHandler
 * @description Global Express error handler. Returns a consistent JSON
 * envelope and avoids leaking stack traces in production.
 */

const { NODE_ENV } = require("../config/env");

function errorHandler(err, _req, res, _next) {
  const status = err.status || err.statusCode || 500;
  const message =
    status === 500 && NODE_ENV === "production"
      ? "Internal server error"
      : err.message || "Unknown error";

  console.error(`[error] ${status} – ${err.message}`);

  res.status(status).json({
    error: message,
    ...(NODE_ENV !== "production" && { stack: err.stack }),
  });
}

module.exports = errorHandler;
