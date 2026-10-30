-- Device identities, admin sign-in throttling and Telegram message links.
--
-- A device identity is not an account: it is a random secret generated on the
-- device (kept in the app's encrypted state) that lets the server recognise the
-- same install across visits so a device can read back the tickets it sent.
-- Nothing about a person is stored, and no existing local data is touched by it.

CREATE TABLE IF NOT EXISTS devices (
  id text PRIMARY KEY,
  secret_hash text NOT NULL,
  label text,
  app_version text,
  locale text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);

-- Tickets belong to the device that sent them.
ALTER TABLE feedback_tickets ADD COLUMN IF NOT EXISTS device_id text;
CREATE INDEX IF NOT EXISTS feedback_tickets_device_idx
  ON feedback_tickets (device_id, created_at DESC);

-- Failed admin sign-ins, so a guessed password cannot be tried forever.
CREATE TABLE IF NOT EXISTS admin_auth_failures (
  id bigserial PRIMARY KEY,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_auth_failures_ip_idx
  ON admin_auth_failures (ip_hash, created_at DESC);

-- Which Telegram message announced which ticket, so "reply to the notification"
-- can be mapped back to the ticket even if the text is edited by Telegram.
CREATE TABLE IF NOT EXISTS telegram_messages (
  chat_id text NOT NULL,
  message_id text NOT NULL,
  ticket_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, message_id)
);
