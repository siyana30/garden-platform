-- Version 1: one designer role, client briefs.
-- Idempotent so the migration can be re-run safely.

CREATE TABLE IF NOT EXISTS designers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  text PRIMARY KEY,
  designer_id uuid NOT NULL REFERENCES designers(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS briefs (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  designer_id           uuid NOT NULL REFERENCES designers(id) ON DELETE CASCADE,
  client_name           text NOT NULL,
  household_size        integer NOT NULL CHECK (household_size BETWEEN 1 AND 20),
  lifestyle             text NOT NULL DEFAULT '',
  zones_wanted          text[] NOT NULL DEFAULT '{}',
  budget_min            integer CHECK (budget_min >= 0),
  budget_max            integer CHECK (budget_max >= 0),
  currency              char(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  maintenance_tolerance text NOT NULL CHECK (maintenance_tolerance IN ('low', 'medium', 'high')),
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (budget_min IS NULL OR budget_max IS NULL OR budget_min <= budget_max)
);

CREATE INDEX IF NOT EXISTS briefs_designer_idx ON briefs (designer_id, updated_at DESC);
