# Summarizer Backend — Architecture & Reference

> **Stateless Policy Engine** — This backend never sees, stores, or processes user content.
> It only answers: _"Is this user allowed to consume more tokens?"_

---

## Folder Structure

```
backend/
├── .env.example               # Template for required environment variables
├── .gitignore
├── package.json
│
└── src/
    ├── server.js               # Express entry point — wires everything together
    │
    ├── config/
    │   └── env.js              # Loads & validates env vars; exports typed config
    │
    ├── db/
    │   ├── pool.js             # Singleton pg Pool connected to Neon PostgreSQL
    │   └── migrate.js          # Idempotent DDL script (run via `npm run db:init`)
    │
    ├── middleware/
    │   ├── clerkAuth.js        # Clerk JWT session + requireAuth guards
    │   ├── rateLimiter.js      # Fixed-window rate limiter keyed by userId / IP
    │   ├── privacyGuard.js     # Rejects requests containing user-content keys
    │   ├── usageVerifier.js    # "Smell test" — flags statistically impossible usage
    │   └── errorHandler.js     # Global error → JSON response handler
    │
    ├── routes/
    │   ├── usage.js            # POST /v1/usage/sync
    │   ├── user.js             # GET  /v1/user/state
    │   ├── webhook.js          # POST /webhooks/clerk
    │   └── health.js           # GET  /healthz
    │
    └── services/
        ├── userService.js      # CRUD for the `users` table
        ├── usageService.js     # Token-budget queries & batch inserts
        └── planService.js      # Read-only helpers for the `plans` table
```

---

## Database Schema (Neon / PostgreSQL)

### `plans`

| Column        | Type                     | Description                          |
|---------------|--------------------------|--------------------------------------|
| `id`          | `TEXT` PK                | Tier slug (`free`, `pro`, `enterprise`) |
| `name`        | `TEXT NOT NULL`          | Human-readable tier name             |
| `token_limit` | `BIGINT NOT NULL`       | Max tokens per billing cycle         |
| `created_at`  | `TIMESTAMPTZ`           | Row creation time                    |

**Seed data** (applied by `migrate.js`):

| id           | name         | token_limit |
|--------------|--------------|-------------|
| `free`       | Free         | 500 000     |
| `pro`        | Pro          | 2 000 000   |
| `enterprise` | Enterprise   | 10 000 000  |

---

### `users`

| Column                  | Type                     | Description                                     |
|-------------------------|--------------------------|-------------------------------------------------|
| `clerk_id`              | `TEXT` PK                | Clerk-issued user ID (synced via webhook)        |
| `email`                 | `TEXT`                   | Primary email from Clerk                         |
| `plan_id`               | `TEXT` FK → `plans.id`   | Current subscription tier (default: `free`)      |
| `billing_cycle_anchor`  | `TIMESTAMPTZ`            | Start of the current billing period              |
| `created_at`            | `TIMESTAMPTZ`            | Row creation time                                |
| `updated_at`            | `TIMESTAMPTZ`            | Last modification time                           |

---

### `usage_logs`

| Column            | Type                     | Description                                       |
|-------------------|--------------------------|----------------------------------------------------|
| `id`              | `UUID` PK                | Auto-generated via `gen_random_uuid()`             |
| `user_id`         | `TEXT` FK → `users.clerk_id` | Owner of this usage entry                     |
| `tokens_consumed` | `INTEGER NOT NULL`       | Tokens reported in this entry (must be > 0)        |
| `feature_type`    | `TEXT`                   | One of `summarize`, `chat`, `embedding`            |
| `device_id`       | `TEXT`                   | Client device identifier (fraud detection)         |
| `idempotency_key` | `TEXT UNIQUE`            | Client-generated key — prevents double-billing     |
| `created_at`      | `TIMESTAMPTZ`            | When the usage occurred                            |

**Index:** `idx_usage_user_created` on `(user_id, created_at)` — fast billing-cycle aggregation.

---

## API Endpoints

### `POST /v1/usage/sync`

Batch-sync locally accumulated token usage to the server.

| Aspect          | Detail |
|-----------------|--------|
| **Auth**        | Clerk JWT (Bearer token) |
| **Rate Limit**  | Fixed window per `userId` |
| **Middleware**   | `privacyGuard` → `usageVerifier` |

**Request body:**

```json
{
  "entries": [
    {
      "tokens": 1500,
      "feature": "summarize",
      "device_id": "device-abc",
      "idempotency_key": "uuid-client-generated-1",
      "timestamp": "2026-02-15T10:00:00Z"
    }
  ]
}
```

**Success 200:**

```json
{
  "accepted": 1,
  "duplicatesSkipped": 0,
  "remaining": 498500
}
```

**Error 429** (budget exceeded):

```json
{
  "error": "Token budget exceeded for this billing cycle.",
  "remaining": 200,
  "plan": "free"
}
```

---

### `GET /v1/user/state`

Returns the authenticated user's "Permitted Capacity" — the mobile app caches this for offline use.

| Aspect          | Detail |
|-----------------|--------|
| **Auth**        | Clerk JWT (Bearer token) |
| **Rate Limit**  | Fixed window per `userId` |

**Success 200:**

```json
{
  "user": {
    "clerk_id": "user_2abc...",
    "email": "user@example.com",
    "plan": "pro",
    "plan_name": "Pro"
  },
  "billing": {
    "cycle_anchor": "2026-02-01T00:00:00.000Z",
    "token_limit": 2000000,
    "tokens_used": 125000,
    "remaining_budget": 1875000
  }
}
```

---

### `POST /webhooks/clerk`

Receives signed events from Clerk to sync user lifecycle.

| Event           | Action                                  |
|-----------------|------------------------------------------|
| `user.created`  | Upsert into `users` (default plan: free) |
| `user.updated`  | Update email in `users`                  |
| `user.deleted`  | Delete row from `users`                  |

Signature verified via Svix HMAC using `CLERK_WEBHOOK_SECRET`.

---

### `GET /healthz`

Liveness / readiness probe.

```json
{ "status": "ok", "db": "connected", "timestamp": "2026-02-15T..." }
```

---

## Middleware Reference

| Middleware          | File                           | Purpose |
|---------------------|--------------------------------|---------|
| **clerkSession**    | `middleware/clerkAuth.js`      | Initialises Clerk session context on every request. |
| **requireClerkAuth**| `middleware/clerkAuth.js`      | Rejects requests without a valid Clerk JWT (401). |
| **rateLimiter**     | `middleware/rateLimiter.js`    | Fixed-window rate limiter keyed by `userId` (falls back to IP). Configurable via `RATE_LIMIT_WINDOW_MS` and `RATE_LIMIT_MAX_REQUESTS`. |
| **privacyGuard**    | `middleware/privacyGuard.js`   | Scans request body keys recursively; rejects if any match banned set (`prompt`, `query`, `filename`, `content`, `text`, `message`, `document`). Returns 422. |
| **usageVerifier**   | `middleware/usageVerifier.js`  | The "Smell Test" — blocks batches that claim > 500 000 tokens/entry or exceed 50 000 tokens/second velocity. Returns 422 with `flagged: true`. |
| **errorHandler**    | `middleware/errorHandler.js`   | Catches thrown errors; returns JSON `{ error }`. Hides stack traces in production. |

---

## Service Layer Reference

### `userService.js`

| Function            | Signature                                         | Description |
|---------------------|---------------------------------------------------|-------------|
| `upsertUser`        | `({ clerkId, email }) → user`                     | Insert or update a user row (Clerk webhook sync). |
| `getUserByClerkId`  | `(clerkId) → user \| null`                        | Fetch a single user by Clerk ID. |
| `deleteUser`        | `(clerkId) → void`                                | Remove a user; usage logs kept for audit. |
| `updateUserPlan`    | `(clerkId, planId) → user`                        | Change subscription tier; resets billing anchor. |

### `usageService.js`

| Function              | Signature                                          | Description |
|-----------------------|----------------------------------------------------|-------------|
| `getTokensUsedInCycle`| `(clerkId, cycleStart) → number`                   | Sum of `tokens_consumed` since the billing cycle anchor. |
| `insertBatch`         | `(clerkId, entries[]) → number`                    | Atomic multi-row insert with `ON CONFLICT DO NOTHING` on idempotency key. Returns count of newly inserted rows. |

### `planService.js`

| Function      | Signature              | Description |
|---------------|------------------------|-------------|
| `getPlanById` | `(planId) → plan \| null` | Fetch a single plan by ID. |
| `getAllPlans`  | `() → plan[]`            | List all plans ordered by `token_limit`. |

---

## Security & Privacy Summary

| Concern                   | Implementation |
|---------------------------|----------------|
| **Authentication**        | Clerk JWT verification on all `/v1/*` routes. |
| **Webhook Integrity**     | Svix HMAC signature verification on `/webhooks/clerk`. |
| **Rate Limiting**         | `express-rate-limit` fixed window, keyed by `userId`. |
| **Anti-Fraud (Smell Test)** | `usageVerifier` blocks impossible token velocities. |
| **Privacy Guard**         | Request bodies scanned for content-leaking keys; rejected with 422. |
| **Zero-Log Policy**       | Morgan logs only `method url status time` — never request bodies. |
| **Idempotency**           | Client-generated `idempotency_key` prevents double-billing on retries. |
| **Device Tracking**       | `device_id` logged per entry to detect cross-device fraud. |

---

## Scripts

| Command            | Description |
|--------------------|-------------|
| `npm start`        | Start the server (`node src/server.js`). |
| `npm run dev`      | Start with `--watch` for auto-restart on file changes. |
| `npm run db:init`  | Run the migration script to create/seed tables. |

---

## Environment Variables

| Variable                  | Required | Default           | Description |
|---------------------------|----------|-------------------|-------------|
| `PORT`                    | No       | `4000`            | HTTP listen port. |
| `NODE_ENV`                | No       | `development`     | `development` / `production` / `test`. |
| `DATABASE_URL`            | **Yes**  | —                 | Neon PostgreSQL connection string. |
| `CLERK_SECRET_KEY`        | **Yes**  | —                 | Clerk backend secret key. |
| `CLERK_PUBLISHABLE_KEY`   | **Yes**  | —                 | Clerk publishable key. |
| `CLERK_WEBHOOK_SECRET`    | **Yes**  | —                 | Svix signing secret for Clerk webhooks. |
| `RATE_LIMIT_WINDOW_MS`    | No       | `60000`           | Rate-limit window in milliseconds. |
| `RATE_LIMIT_MAX_REQUESTS` | No       | `30`              | Max requests per window per user. |
| `CORS_ORIGIN`             | No       | `http://localhost:3000` | Allowed CORS origin. |
