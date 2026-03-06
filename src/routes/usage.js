/**
 * @module routes/usage
 * @description Handles batched token-usage synchronisation.
 *
 * POST /v1/usage/sync
 *   - Receives an array of locally-batched usage entries.
 *   - Validates each entry with the privacy guard & smell-test middleware.
 *   - Checks the user hasn't exceeded their plan's token ceiling.
 *   - Atomically upserts rows into `usage_logs` (idempotent via
 *     client-generated `idempotency_key`).
 */

const { Router } = require("express");
const { requireAuth } = require("../middleware/clerkAuth");
const privacyGuard = require("../middleware/privacyGuard");
const usageVerifier = require("../middleware/usageVerifier");
const rateLimiter = require("../middleware/rateLimiter");
const userService = require("../services/userService");
const usageService = require("../services/usageService");
const planService = require("../services/planService");

const router = Router();

router.post(
  "/sync",
  requireAuth,
  rateLimiter,
  privacyGuard,
  usageVerifier,
  async (req, res, next) => {
    try {
      const userId = req.auth.userId;
      const { entries } = req.body;

      // 1. Fetch user & plan
      const user = await userService.getUserById(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found." });
      }

      const plan = await planService.getPlanById(user.plan_id);
      if (!plan) {
        return res.status(500).json({ error: "Plan configuration missing." });
      }

      // 2. Budget check
      const tokensUsed = await usageService.getTokensUsedInCycle(
        userId,
        user.billing_cycle_anchor
      );
      const remaining = plan.token_limit - tokensUsed;

      if (req.batchTokenTotal > remaining) {
        return res.status(429).json({
          error: "Token budget exceeded for this billing cycle.",
          remaining,
          plan: plan.id,
        });
      }

      // 3. Insert batch (idempotent)
      const inserted = await usageService.insertBatch(userId, entries);

      return res.status(200).json({
        accepted: inserted,
        duplicatesSkipped: entries.length - inserted,
        remaining: remaining - req.batchTokenTotal,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
