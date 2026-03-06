/**
 * @module services/userService
 * @description Data-access layer for the `users` table.
 * Provides CRUD helpers for user management with JWT authentication.
 */

const pool = require("../db/pool");

/**
 * Creates a new user.
 * @param {{ email: string, passwordHash: string }} data
 * @returns {Promise<Object>} The created user record
 */
async function createUser({ email, passwordHash }) {
  const sql = `
    INSERT INTO users (email, password_hash)
    VALUES ($1, $2)
    RETURNING id, email, plan_id, billing_cycle_anchor, created_at, updated_at;
  `;
  const { rows } = await pool.query(sql, [email, passwordHash]);
  return rows[0];
}

/**
 * Fetches a user by UUID.
 * @param {string} userId - UUID
 * @returns {Promise<Object|null>}
 */
async function getUserById(userId) {
  const { rows } = await pool.query(
    "SELECT id, email, password_hash, plan_id, billing_cycle_anchor, created_at, updated_at FROM users WHERE id = $1",
    [userId]
  );
  return rows[0] || null;
}

/**
 * Fetches a user by email address.
 * @param {string} email
 * @returns {Promise<Object|null>}
 */
async function getUserByEmail(email) {
  const { rows } = await pool.query(
    "SELECT id, email, password_hash, plan_id, billing_cycle_anchor, created_at, updated_at FROM users WHERE email = $1",
    [email]
  );
  return rows[0] || null;
}

/**
 * Deletes a user by UUID.
 * Usage logs are intentionally kept for auditing.
 * @param {string} userId - UUID
 */
async function deleteUser(userId) {
  await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

/**
 * Updates the user's plan.
 * @param {string} userId - UUID
 * @param {string} planId
 * @returns {Promise<Object>} Updated user record
 */
async function updateUserPlan(userId, planId) {
  const sql = `
    UPDATE users
    SET plan_id = $2,
        billing_cycle_anchor = NOW(),
        updated_at = NOW()
    WHERE id = $1
    RETURNING id, email, plan_id, billing_cycle_anchor, created_at, updated_at;
  `;
  const { rows } = await pool.query(sql, [userId, planId]);
  return rows[0];
}

module.exports = {
  createUser,
  getUserById,
  getUserByEmail,
  deleteUser,
  updateUserPlan,
};
