/**
 * @module db/pool
 * @description Creates and exports a singleton PostgreSQL connection pool
 * backed by Neon. Uses SSL in production. The pool is shared by all
 * modules so connections are reused efficiently.
 */

const { Pool } = require("pg");
const { DATABASE_URL, NODE_ENV } = require("../config/env");

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (err) => {
  console.error("[pool] Unexpected idle-client error:", err.message);
});

module.exports = pool;
