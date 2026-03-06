/**
 * @module server
 * @description Application entry point.
 *
 * Wiring order:
 *   1. Global middleware (helmet, cors, morgan, json parser).
 *   2. Auth routes (/auth/*).
 *   3. Versioned API routes (/v1/*).
 *   4. Health check.
 *   5. Global error handler.
 *
 * Zero-Log Policy:
 *   Morgan is configured with a custom format that logs method, url,
 *   status, and response time — but NEVER request bodies.
 */

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");

const { PORT, CORS_ORIGIN, NODE_ENV } = require("./config/env");
const errorHandler = require("./middleware/errorHandler");

// Routes
const authRouter = require("./routes/auth");
const usageRouter = require("./routes/usage");
const userRouter = require("./routes/user");
const healthRouter = require("./routes/health");

const app = express();

// ─── 1. Global middleware ──────────────────────────────────────
app.use(helmet());
// app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
// allow all for now
app.use(cors());

// Zero-Log Policy: only log method + path + status + time
app.use(
  morgan(":method :url :status :response-time ms", {
    skip: () => NODE_ENV === "test",
  })
);

app.use(express.json({ limit: "100kb" }));

// ─── 2. Auth routes ───────────────────────────────────────────
app.use("/auth", authRouter);

// ─── 3. API v1 routes ─────────────────────────────────────────
app.use("/v1/usage", usageRouter);
app.use("/v1/user", userRouter);

// ─── 4. Health ─────────────────────────────────────────────────
app.use("/healthz", healthRouter);

// ─── 5. Global error handler ──────────────────────────────────
app.use(errorHandler);

// ─── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[server] Listening on :${PORT}  (${NODE_ENV})`);
});

module.exports = app; // for testing
