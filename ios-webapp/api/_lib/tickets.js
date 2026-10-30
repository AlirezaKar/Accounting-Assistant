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

const { ApiError } = require("./http");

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
    if (error && error.code === "42P01") {
      throw new ApiError(503, "schema_missing", "Feedback table is missing; run `npm run db:migrate`.");
    }
    if (error && (error.code === "ECONNREFUSED" || error.code === "ENOTFOUND" || error.code === "ETIMEDOUT")) {
      throw new ApiError(503, "storage_unreachable", "The feedback database could not be reached.");
    }
    throw error;
  }
}

async function schemaReady() {
  const { rows } = await sql(`SELECT to_regclass('public.feedback_tickets') IS NOT NULL AS ready`);
  return Boolean(rows?.[0]?.ready);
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

// Used by /api/health and by the local dev server.
async function doctor() {
  const report = { driver: "pg", storage: isConfigured() ? "configured" : "missing DATABASE_URL", database: "unknown", schema: "unknown" };
  if (!isConfigured()) return report;
  try {
    const { rows } = await sql("SELECT version() AS version");
    report.database = "ok";
    report.server = String(rows?.[0]?.version || "").split(" ").slice(0, 2).join(" ");
    report.schema = (await schemaReady()) ? "ready" : "missing (run npm run db:migrate)";
  } catch (error) {
    report.database = String(error.message || error).slice(0, 200);
  }
  return report;
}

module.exports = {
  STATUSES,
  KINDS,
  isConfigured,
  sql,
  schemaReady,
  countRecentFrom,
  insertTicket,
  findByToken,
  deleteByToken,
  listTickets,
  answerTicket,
  pendingCount,
  doctor,
  // test hook: drop the cached pool (the migration script and tests use it)
  _resetPool: () => {
    poolPromise = null;
  }
};
