"use strict";

// Ticket storage on Neon Postgres, reached over its HTTP SQL endpoint so the
// functions need no dependencies and no connection pool. The connection string
// only ever lives in the server environment.
//
// The table is created on the first request of a cold start, which keeps setup
// to "paste one environment variable".

const { ApiError } = require("./http");

const STATUSES = ["pending", "answered"];
const KINDS = ["idea", "critic", "problem"];

let schemaPromise = null;

function connectionString() {
  return String(process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();
}

function isConfigured() {
  return Boolean(connectionString());
}

async function sql(query, params = []) {
  const url = connectionString();
  if (!url) {
    throw new ApiError(503, "not_configured", "Feedback storage is not configured on this deployment.");
  }
  let endpoint = String(process.env.NEON_HTTP_ENDPOINT || "").trim();
  if (!endpoint) {
    let host = "";
    try {
      host = new URL(url).host;
    } catch (_) {
      throw new ApiError(503, "bad_config", "DATABASE_URL is not a valid connection string.");
    }
    endpoint = `https://${host}/sql`;
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Neon-Connection-String": url,
      "Neon-Raw-Text-Output": "true",
      "Neon-Array-Mode": "false"
    },
    body: JSON.stringify({ query, params })
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch (_) {
    payload = null;
  }
  if (!response.ok || (payload && payload.message && !payload.rows)) {
    const detail = payload && (payload.message || payload.error) ? payload.message || payload.error : `Storage returned ${response.status}.`;
    throw new ApiError(502, "storage_error", String(detail).slice(0, 300));
  }
  return { rows: (payload && payload.rows) || [], rowCount: (payload && payload.rowCount) || 0 };
}

async function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await sql(
        `CREATE TABLE IF NOT EXISTS feedback_tickets (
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
         )`
      );
      await sql(
        `CREATE INDEX IF NOT EXISTS feedback_tickets_status_idx
           ON feedback_tickets (status, created_at DESC)`
      );
      await sql(
        `CREATE INDEX IF NOT EXISTS feedback_tickets_ip_idx
           ON feedback_tickets (ip_hash, created_at DESC)`
      );
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

async function countRecentFrom(ipHash, windowMinutes = 60) {
  const { rows } = await sql(
    `SELECT count(*)::int AS total
       FROM feedback_tickets
      WHERE ip_hash = $1 AND created_at > now() - ($2 || ' minutes')::interval`,
    [ipHash, String(windowMinutes)]
  );
  return Number(rows?.[0]?.total || 0);
}

async function insertTicket(ticket) {
  const { rows } = await sql(
    `INSERT INTO feedback_tickets
       (id, token_hash, kind, body, contact, contact_allowed, locale, app_version, status, ip_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9)
     RETURNING id, status, created_at`,
    [
      ticket.id,
      ticket.tokenHash,
      ticket.kind,
      ticket.body,
      ticket.contact || null,
      Boolean(ticket.contactAllowed),
      ticket.locale || null,
      ticket.appVersion || null,
      ticket.ipHash || null
    ]
  );
  return rows?.[0] || null;
}

async function findByToken(id, tokenHash) {
  const { rows } = await sql(
    `SELECT id, kind, body, status, reply, replied_at, created_at, locale
       FROM feedback_tickets
      WHERE id = $1 AND token_hash = $2
      LIMIT 1`,
    [id, tokenHash]
  );
  return rows?.[0] || null;
}

async function deleteByToken(id, tokenHash) {
  const { rowCount } = await sql(`DELETE FROM feedback_tickets WHERE id = $1 AND token_hash = $2`, [id, tokenHash]);
  return rowCount > 0;
}

async function listTickets({ status = "", limit = 50 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const wanted = STATUSES.includes(status) ? status : "";
  const { rows } = wanted
    ? await sql(
        `SELECT id, kind, body, contact, contact_allowed, locale, app_version, status, reply, replied_at, created_at
           FROM feedback_tickets
          WHERE status = $1
          ORDER BY created_at DESC
          LIMIT $2`,
        [wanted, String(safeLimit)]
      )
    : await sql(
        `SELECT id, kind, body, contact, contact_allowed, locale, app_version, status, reply, replied_at, created_at
           FROM feedback_tickets
          ORDER BY (status = 'pending') DESC, created_at DESC
          LIMIT $1`,
        [String(safeLimit)]
      );
  return rows || [];
}

async function answerTicket(id, reply) {
  const { rows } = await sql(
    `UPDATE feedback_tickets
        SET status = 'answered', reply = $2, replied_at = now()
      WHERE id = $1
      RETURNING id, status, replied_at`,
    [id, reply]
  );
  return rows?.[0] || null;
}

async function pendingCount() {
  const { rows } = await sql(`SELECT count(*)::int AS total FROM feedback_tickets WHERE status = 'pending'`);
  return Number(rows?.[0]?.total || 0);
}

module.exports = {
  STATUSES,
  KINDS,
  isConfigured,
  sql,
  ensureSchema,
  countRecentFrom,
  insertTicket,
  findByToken,
  deleteByToken,
  listTickets,
  answerTicket,
  pendingCount
};
