/**
 * @module routes/user
 * @description User-facing endpoints for account state & plan info.
 *
 * GET /v1/user/state
 *   - Returns the authenticated user's "Permitted Capacity":
 *     plan details, tokens used this cycle, and remaining budget.
 *   - The mobile app caches this for offline use.
 */

const { Router } = require("express");
const { requireAuth } = require("../middleware/clerkAuth");
const rateLimiter = require("../middleware/rateLimiter");
const userService = require("../services/userService");
const usageService = require("../services/usageService");
const planService = require("../services/planService");

const router = Router();

router.get("/state", requireAuth, rateLimiter, async (req, res, next) => {
  try {
    const userId = req.auth.userId;

    const user = await userService.getUserById(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const plan = await planService.getPlanById(user.plan_id);
    const tokensUsed = await usageService.getTokensUsedInCycle(
      userId,
      user.billing_cycle_anchor
    );

    return res.status(200).json({
      user: {
        id: user.id,
        email: user.email,
        plan: plan.id,
        plan_name: plan.name,
      },
      billing: {
        cycle_anchor: user.billing_cycle_anchor,
        token_limit: Number(plan.token_limit),
        tokens_used: tokensUsed,
        remaining_budget: Number(plan.token_limit) - tokensUsed,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
