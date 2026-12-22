"use strict";

// Ticket storage in Neon Postgres.
//
// Driver: `pg` (node-postgres) with one module-level Pool that survives across
// requests. On Vercel the function runs on Fluid compute, so the pool is reused
// and `attachDatabasePool` lets the platform drain it between invocations.
// The connection string is the **pooled** one (`DATABASE_URL`, host contains
// `-pooler`); migrations use the direct string (`DATABASE_URL_UNPOOLED`).
//
// Schemas are code: `db/migrations/*.sql` applied by `npm run db:migrate`.
// Nothing is created at request time - a missing table says so explicitly.

const { ApiError } = require("../../shared/http");

const STATUSES = ["pending", "answered"];
const KINDS = ["idea", "critic", "problem"];

let poolPromise = null;

function connectionString() {
  return String(process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();
}

function isConfigured() {
  return Boolean(connectionString());
}

async function getPool() {
  if (!connectionString()) {
    throw new ApiError(503, "not_configured", "Feedback storage is not configured on this deployment.");
  }
  if (!poolPromise) {
    poolPromise = (async () => {
      const { Pool } = require("pg");
      const pool = new Pool({
        connectionString: connectionString(),
        max: Number(process.env.PG_POOL_MAX || 5),
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
        // Neon terminates TLS; the pooler needs it. Local/dev servers without
        // sslmode in the URL keep plain TCP.
        ssl: /sslmode=(require|verify-ca|verify-full)/.test(connectionString())
          ? { rejectUnauthorized: /sslmode=(verify-ca|verify-full)/.test(connectionString()) }
          : undefined
      });
      // A pooled client that dies (Neon scale-to-zero, network) must not crash
      // the function with an unhandled error event.
      pool.on("error", (error) => {
        console.error("[feedback] idle pg client error:", error.message);
      });
      if (process.env.VERCEL) {
        try {
          const { attachDatabasePool } = require("@vercel/functions");
          if (typeof attachDatabasePool === "function") attachDatabasePool(pool);
        } catch (_) {
          // Older bundles without @vercel/functions still work; the pool just
          // is not drained explicitly between invocations.
        }
      }
      return pool;
    })().catch((error) => {
      poolPromise = null;
      throw error;
    });
  }
  return poolPromise;
}

async function sql(query, params = []) {
  const pool = await getPool();
  try {
    const result = await pool.query(query, params);
    return { rows: result.rows || [], rowCount: result.rowCount || 0 };
  } catch (error) {
    // 42P01 = missing table, 42703 = missing column. Both mean "this deployment
    // is behind its migrations", and both are a configuration state rather than
    // an unexpected failure: they must never surface as a 500.
    if (error && (error.code === "42P01" || error.code === "42703")) {
      throw new ApiError(503, "schema_missing", "Feedback storage is behind its migrations; run `npm run db:migrate`.");
    }
    if (error && (error.code === "ECONNREFUSED" || error.code === "ENOTFOUND" || error.code === "ETIMEDOUT")) {
      throw new ApiError(503, "storage_unreachable", "The feedback database could not be reached.");
    }
    throw error;
  }
}

// Every table and column the handlers rely on. A half-applied schema is worse
// than none: health must name what is missing instead of saying "ready".
const REQUIRED_SCHEMA = [
  { name: "feedback_tickets", check: "to_regclass('public.feedback_tickets') IS NOT NULL" },
  { name: "feedback_tickets.device_id", check: "EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'feedback_tickets' AND column_name = 'device_id')" },
  { name: "devices", check: "to_regclass('public.devices') IS NOT NULL" },
  { name: "admin_auth_failures", check: "to_regclass('public.admin_auth_failures') IS NOT NULL" },
  { name: "telegram_messages", check: "to_regclass('public.telegram_messages') IS NOT NULL" }
];

async function missingSchema() {
  const { rows } = await sql(`SELECT ${REQUIRED_SCHEMA.map((item) => `(${item.check}) AS "${item.name}"`).join(", ")}`);
  const row = rows?.[0] || {};
  return REQUIRED_SCHEMA.filter((item) => !row[item.name]).map((item) => item.name);
}

async function schemaReady() {
  return (await missingSchema()).length === 0;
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

// Which columns this database actually has. Cached for the life of the process:
// a column cannot disappear without a redeploy, and this keeps the common path
// to a single query. The point is that a deployment whose migrations are behind
// still accepts a message instead of answering 500 - the ticket is the thing the
// person typed, and its optional bookkeeping (device id) must not cost it.
let feedbackColumns = null;

async function feedbackTicketColumns() {
  if (feedbackColumns) return feedbackColumns;
  const { rows } = await sql(
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'feedback_tickets'`
  );
  feedbackColumns = new Set((rows || []).map((row) => row.column_name));
  return feedbackColumns;
}

const INSERT_COLUMNS = [
  ["id", (t) => t.id],
  ["token_hash", (t) => t.tokenHash],
  ["kind", (t) => t.kind],
  ["body", (t) => t.body],
  ["contact", (t) => t.contact || null],
  ["contact_allowed", (t) => Boolean(t.contactAllowed)],
  ["locale", (t) => t.locale || null],
  ["app_version", (t) => t.appVersion || null],
  ["ip_hash", (t) => t.ipHash || null],
  ["device_id", (t) => t.deviceId || null]
];

async function insertTicket(ticket) {
  let present;
  try {
    present = await feedbackTicketColumns();
  } catch (_) {
    present = null; // fall back to naming every column and letting it fail
  }
  // Only the columns this database has; `status` keeps its 'pending' default.
  const used = INSERT_COLUMNS.filter(([name]) => !present || present.has(name));
  const names = [...used.map(([name]) => name), "status"];
  const values = [...used.map(([, value]) => value(ticket)), "pending"];
  const placeholders = values.map((_, index) => `$${index + 1}`);
  const { rows } = await sql(
    `INSERT INTO feedback_tickets (${names.join(", ")})
     VALUES (${placeholders.join(", ")})
     RETURNING id, status, created_at`,
    values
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

// A ticket also belongs to the device that sent it, so a device that lost its
// local list can still read and delete what it wrote.
async function findByDevice(id, deviceIdValue) {
  const { rows } = await sql(
    `SELECT id, kind, body, status, reply, replied_at, created_at, locale
       FROM feedback_tickets
      WHERE id = $1 AND device_id = $2
      LIMIT 1`,
    [id, deviceIdValue]
  );
  return rows?.[0] || null;
}

async function deleteByDevice(id, deviceIdValue) {
  const { rowCount } = await sql(`DELETE FROM feedback_tickets WHERE id = $1 AND device_id = $2`, [id, deviceIdValue]);
  return rowCount > 0;
}

async function listTickets({ status = "", limit = 50 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const wanted = STATUSES.includes(status) ? status : "";
  const { rows } = wanted
    ? await sql(
        `SELECT id, kind, body, contact, contact_allowed, locale, app_version, device_id, status, reply, replied_at, created_at
           FROM feedback_tickets
          WHERE status = $1
          ORDER BY created_at DESC
          LIMIT $2`,
        [wanted, String(safeLimit)]
      )
    : await sql(
        `SELECT id, kind, body, contact, contact_allowed, locale, app_version, device_id, status, reply, replied_at, created_at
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

async function deleteTicket(id) {
  const { rowCount } = await sql(`DELETE FROM feedback_tickets WHERE id = $1`, [String(id || "").trim().toUpperCase()]);
  return rowCount > 0;
}

async function pendingCount() {
  const { rows } = await sql(`SELECT count(*)::int AS total FROM feedback_tickets WHERE status = 'pending'`);
  return Number(rows?.[0]?.total || 0);
}

// Used by /api/health and by the local dev server.
async function doctor() {
  const report = { driver: "pg", storage: isConfigured() ? "configured" : "missing DATABASE_URL", database: "unknown", schema: "unknown" };
  if (!isConfigured()) return report;
  try {
    const { rows } = await sql("SELECT version() AS version");
    report.database = "ok";
    report.server = String(rows?.[0]?.version || "").split(" ").slice(0, 2).join(" ");
    const missing = await missingSchema();
    report.schema = missing.length ? `missing (${missing.join(", ")} — run npm run db:migrate)` : "ready";
  } catch (error) {
    report.database = String(error.message || error).slice(0, 200);
  }
  return report;
}

// --- Devices --------------------------------------------------------------
// A device proves itself with the random secret it generated locally; only its
// SHA-256 is stored, so the database cannot be used to impersonate a device.
function deviceSalt() {
  return process.env.IP_HASH_SALT || process.env.ADMIN_TOKEN || "accounting-assistant";
}

async function resolveDevice(deviceIdValue, secret) {
  const id = String(deviceIdValue || "").trim().toUpperCase();
  const raw = String(secret || "").trim();
  if (!/^DV-[0-9A-Z]{6}$/.test(id) || raw.length < 24) return null;
  const { sha256 } = require("../../shared/http");
  // A device identity is a convenience (it lets this install read back its own
  // tickets). It is never the reason a message fails to arrive, so a database
  // that has no `devices` table yet resolves to "no device" instead of throwing.
  let rows;
  try {
    ({ rows } = await sql(`SELECT id FROM devices WHERE id = $1 AND secret_hash = $2 LIMIT 1`, [id, sha256(raw, deviceSalt())]));
  } catch (error) {
    if (error && error.code === "schema_missing") return null;
    throw error;
  }
  if (!rows?.length) return null;
  sql(`UPDATE devices SET last_seen_at = now() WHERE id = $1`, [id]).catch(() => {});
  return rows[0].id;
}

async function listByDevice(deviceIdValue) {
  const { rows } = await sql(
    `SELECT id, kind, body, status, reply, replied_at, created_at
       FROM feedback_tickets
      WHERE device_id = $1
      ORDER BY created_at DESC
      LIMIT 50`,
    [deviceIdValue]
  );
  return rows || [];
}

async function countByDevice(deviceIdValue, windowMinutes = 60) {
  const { rows } = await sql(
    `SELECT count(*)::int AS total
       FROM feedback_tickets
      WHERE device_id = $1 AND created_at > now() - ($2 || ' minutes')::interval`,
    [deviceIdValue, String(windowMinutes)]
  );
  return Number(rows?.[0]?.total || 0);
}

// --- Telegram -------------------------------------------------------------
async function rememberTelegramMessage(chatId, messageId, ticketId) {
  await sql(
    `INSERT INTO telegram_messages (chat_id, message_id, ticket_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (chat_id, message_id) DO UPDATE SET ticket_id = EXCLUDED.ticket_id`,
    [String(chatId), String(messageId), ticketId]
  );
}

async function ticketForTelegramMessage(chatId, messageId) {
  const { rows } = await sql(
    `SELECT ticket_id FROM telegram_messages WHERE chat_id = $1 AND message_id = $2 LIMIT 1`,
    [String(chatId), String(messageId)]
  );
  return rows?.[0]?.ticket_id || null;
}

async function findTicket(id) {
  const { rows } = await sql(
    `SELECT id, kind, body, status, reply, replied_at, created_at FROM feedback_tickets WHERE id = $1 LIMIT 1`,
    [String(id || "").trim().toUpperCase()]
  );
  return rows?.[0] || null;
}

async function listPending(limit = 8) {
  const { rows } = await sql(
    `SELECT id, kind, body, created_at FROM feedback_tickets WHERE status = 'pending' ORDER BY created_at ASC LIMIT $1`,
    [String(Math.min(Math.max(Number(limit) || 8, 1), 20))]
  );
  return rows || [];
}

module.exports = {
  STATUSES,
  deviceSalt,
  resolveDevice,
  listByDevice,
  countByDevice,
  rememberTelegramMessage,
  ticketForTelegramMessage,
  findTicket,
  listPending,
  KINDS,
  isConfigured,
  sql,
  schemaReady,
  missingSchema,
  countRecentFrom,
  insertTicket,
  findByToken,
  deleteByToken,
  findByDevice,
  deleteByDevice,
  listTickets,
  answerTicket,
  deleteTicket,
  pendingCount,
  doctor,
  // test hook: drop the cached pool (the migration script and tests use it)
  _resetPool: () => {
    poolPromise = null;
    feedbackColumns = null;
  },
  // script hook: drop and close it. `migrate --deploy` reads this module's
  // report and must not stay alive for the 30s idle timeout afterwards.
  _closePool: async () => {
    const pending = poolPromise;
    poolPromise = null;
    feedbackColumns = null;
    if (!pending) return;
    try {
      await (await pending).end();
    } catch (_) {
      /* already closed */
    }
  }
};
