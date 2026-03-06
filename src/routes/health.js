/**
 * @module routes/health
 * @description Liveness / readiness probe.
 *
 * GET /healthz
 *   - Returns 200 with { status: "ok", db: "connected" | "error" }.
 */

const { Router } = require("express");
const pool = require("../db/pool");

const router = Router();

router.get("/", async (_req, res) => {
  let dbStatus = "connected";
  try {
    await pool.query("SELECT 1");
  } catch {
    dbStatus = "error";
  }
  res.status(dbStatus === "connected" ? 200 : 503).json({
    status: dbStatus === "connected" ? "ok" : "degraded",
    db: dbStatus,
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
