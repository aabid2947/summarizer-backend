/**
 * @module services/planService
 * @description Data-access helpers for the `plans` table.
 */

const pool = require("../db/pool");

/**
 * Fetches a plan by its ID.
 * @param {string} planId
 */
async function getPlanById(planId) {
  const { rows } = await pool.query("SELECT * FROM plans WHERE id = $1", [
    planId,
  ]);
  return rows[0] || null;
}

/**
 * Returns all available plans.
 */
async function getAllPlans() {
  const { rows } = await pool.query("SELECT * FROM plans ORDER BY token_limit ASC");
  return rows;
}

module.exports = { getPlanById, getAllPlans };
