/**
 * @module routes/webhook
 * @description Clerk Webhook Listener.
 * Receives signed webhook events from Clerk and keeps the local
 * `users` table in sync (user.created, user.updated, user.deleted).
 *
 * POST /webhooks/clerk
 *   - Verifies the Svix signature using CLERK_WEBHOOK_SECRET.
 *   - Upserts or deletes users in the Neon DB.
 *   - Returns 200 to acknowledge; Clerk retries on non-2xx.
 *
 * IMPORTANT: This route must receive the **raw** body (not JSON-parsed)
 * for signature verification. The server mounts it before express.json().
 */

const { Router } = require("express");
const { Webhook } = require("svix");
const { CLERK_WEBHOOK_SECRET } = require("../config/env");
const userService = require("../services/userService");

const router = Router();

router.post(
  "/clerk",
  // raw body parser — needed for HMAC verification
  require("express").raw({ type: "application/json" }),
  async (req, res) => {
    const wh = new Webhook(CLERK_WEBHOOK_SECRET);

    let event;
    try {
      event = wh.verify(req.body, {
        "svix-id": req.headers["svix-id"],
        "svix-timestamp": req.headers["svix-timestamp"],
        "svix-signature": req.headers["svix-signature"],
      });
    } catch (err) {
      console.error("[webhook] Signature verification failed:", err.message);
      return res.status(400).json({ error: "Invalid signature." });
    }

    const { type, data } = event;

    try {
      switch (type) {
        case "user.created":
        case "user.updated": {
          const email =
            data.email_addresses?.[0]?.email_address || null;
          await userService.upsertUser({ clerkId: data.id, email });
          break;
        }
        case "user.deleted": {
          await userService.deleteUser(data.id);
          break;
        }
        default:
          // Ignore events we don't handle
          break;
      }

      return res.status(200).json({ received: true });
    } catch (err) {
      console.error(`[webhook] Error processing ${type}:`, err.message);
      return res.status(500).json({ error: "Webhook processing failed." });
    }
  }
);

module.exports = router;
