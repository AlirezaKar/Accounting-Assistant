-- Feedback tickets: the only table the app ever writes to.
-- Applied with `npm run db:migrate` (see scripts/migrate.mjs). Migrations are
-- code: never create tables from a request handler.

CREATE TABLE IF NOT EXISTS feedback_tickets (
  id text PRIMARY KEY,
  token_hash text NOT NULL,
  kind text NOT NULL DEFAULT 'idea',
  body text NOT NULL,
  contact text,
  contact_allowed boolean NOT NULL DEFAULT false,
  locale text,
  app_version text,
  status text NOT NULL DEFAULT 'pending',
  reply text,
  replied_at timestamptz,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The admin inbox: pending first, then newest.
CREATE INDEX IF NOT EXISTS feedback_tickets_status_idx
  ON feedback_tickets (status, created_at DESC);

-- The rate limit: how many tickets one salted IP hash sent in the last hour.
CREATE INDEX IF NOT EXISTS feedback_tickets_ip_idx
  ON feedback_tickets (ip_hash, created_at DESC);

ALTER TABLE feedback_tickets DROP CONSTRAINT IF EXISTS feedback_tickets_status_check;
ALTER TABLE feedback_tickets
  ADD CONSTRAINT feedback_tickets_status_check CHECK (status IN ('pending', 'answered'));
