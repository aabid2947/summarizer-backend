/**
 * @module db/migrate
 * @description Runs idempotent DDL to create/update all tables.
 * Execute via `npm run db:init`. Safe to run repeatedly — uses
 * IF NOT EXISTS / ON CONFLICT semantics.
 *
 * Tables created:
 *   - plans        – subscription tiers and their hard token limits
 *   - users        – user accounts with JWT-based authentication
 *   - usage_logs   – per-batch token-consumption records with idempotency
 */

const pool = require("./pool");

const SQL = `
-- ============================================================
-- PLANS – subscription tier definitions
-- ============================================================
CREATE TABLE IF NOT EXISTS plans (
    id              TEXT PRIMARY KEY,                 -- e.g. 'free', 'pro', 'enterprise'
    name            TEXT NOT NULL,
    token_limit     BIGINT NOT NULL,                  -- max tokens per billing cycle
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- seed default plans (idempotent)
INSERT INTO plans (id, name, token_limit)
VALUES
    ('free',       'Free',       500000),
    ('pro',        'Pro',        2000000),
    ('enterprise', 'Enterprise', 10000000)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- USERS – JWT-based authentication
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email                 TEXT NOT NULL UNIQUE,
    password_hash         TEXT NOT NULL,                -- bcrypt hash
    plan_id               TEXT NOT NULL DEFAULT 'free' REFERENCES plans(id),
    billing_cycle_anchor  TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ============================================================
-- USAGE_LOGS – batched token consumption records
-- ============================================================
CREATE TABLE IF NOT EXISTS usage_logs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users(id),
    tokens_consumed   INTEGER NOT NULL CHECK (tokens_consumed > 0),
    feature_type      TEXT CHECK (feature_type IN ('summarize', 'chat', 'embedding')),
    device_id         TEXT,
    idempotency_key   TEXT UNIQUE,              -- client-generated, prevents double-billing
    created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usage_user_created
    ON usage_logs (user_id, created_at);
`;

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(SQL);
    console.log("[migrate] Schema applied successfully.");
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error("[migrate] Failed:", err.message);
  process.exit(1);
});
