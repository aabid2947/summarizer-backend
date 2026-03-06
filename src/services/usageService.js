/**
 * @module services/usageService
 * @description Data-access layer for the `usage_logs` table and related
 * billing queries (remaining budget, batch inserts, etc.).
 */

const pool = require("../db/pool");

/**
 * Returns total tokens consumed in the user's current billing cycle.
 * @param {string} userId - UUID
 * @param {Date}   cycleStart – billing_cycle_anchor from the users table
 * @returns {Promise<number>}
 */
async function getTokensUsedInCycle(userId, cycleStart) {
  const sql = `
    SELECT COALESCE(SUM(tokens_consumed), 0)::int AS total
    FROM usage_logs
    WHERE user_id = $1 AND created_at >= $2;
  `;
  const { rows } = await pool.query(sql, [userId, cycleStart]);
  return rows[0].total;
}

/**
 * Atomically inserts a batch of usage entries, skipping any whose
 * idempotency_key already exists (prevents double-billing).
 *
 * @param {string} userId - UUID
 * @param {{ tokens: number, feature: string, device_id?: string, idempotency_key: string, timestamp?: string }[]} entries
 * @returns {Promise<number>} number of rows actually inserted
 */
async function insertBatch(userId, entries) {
  const client = await pool.connect();
  let inserted = 0;

  try {
    await client.query("BEGIN");

    for (const entry of entries) {
      const sql = `
        INSERT INTO usage_logs (user_id, tokens_consumed, feature_type, device_id, idempotency_key, created_at)
        VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, NOW()))
        ON CONFLICT (idempotency_key) DO NOTHING;
      `;
      const result = await client.query(sql, [
        userId,
        entry.tokens,
        entry.feature || null,
        entry.device_id || null,
        entry.idempotency_key,
        entry.timestamp || null,
      ]);
      inserted += result.rowCount;
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  return inserted;
}

module.exports = {
  getTokensUsedInCycle,
  insertBatch,
};
