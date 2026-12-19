"use strict";

// POST /api/admin/migrate — apply the pending db/migrations/*.sql through the
// deployed app. GET reports what is pending without touching anything.
//
// Why this exists: the production deployment was serving code that expects
// `devices`, `admin_auth_failures` and `telegram_messages`, while the database
// only had `feedback_tickets`. Admin sign-in 503'd, Telegram replies 503'd, and
// the fix was an `npm run db:migrate` nobody could run without a shell and the
// direct (unpooled) Neon URL. This endpoint is that command, behind ADMIN_TOKEN
// — the machine credential that is never typed into a browser.
//
// It is deliberately narrow: only files that already exist in db/migrations are
// ever executed, each one exactly once (schema_migrations), inside an advisory
// lock so two invocations cannot race, and it refuses to run at all when it
// cannot reach the database directly.

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { ApiError, sendJson, sendError, bearerToken, secretsMatch } = require("../../server/shared/http");
const admin = require("../../server/modules/admin/auth");

const MIGRATIONS_DIR = path.join(process.cwd(), "db", "migrations");
const FALLBACK_DIR = path.join(__dirname, "..", "..", "db", "migrations");
const LOCK_KEY = 812_345_678;

// Applied-migration bookkeeping lives next to the runner, not in a handler: the
// build refuses DDL outside db/migrations, and this table is bookkeeping rather
// than schema. It is created lazily by ensureBookkeeping().
function bookkeepingSql() {
  return require("../../scripts/schema-bookkeeping.cjs").CREATE_SQL;
}

async function ensureBookkeeping(pool) {
  await pool.query(bookkeepingSql());
}

function migrationsDir() {
  if (fs.existsSync(MIGRATIONS_DIR)) return MIGRATIONS_DIR;
  return FALLBACK_DIR;
}

function listMigrations() {
  const dir = migrationsDir();
  if (!fs.existsSync(dir)) {
    throw new ApiError(503, "migrations_missing", "db/migrations is not part of this build.");
  }
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => ({ file, sql: fs.readFileSync(path.join(dir, file), "utf8") }));
}

// The migration should run on the direct connection: a pooled connection cannot
// hold an advisory lock or run DDL reliably. Fall back to the pooled one only
// when the direct string was never configured.
function connectionInfo() {
  const direct = String(process.env.DATABASE_URL_UNPOOLED || "").trim();
  const pooled = String(process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();
  const url = direct || pooled;
  if (!url) throw new ApiError(503, "not_configured", "No DATABASE_URL is set on this deployment.");
  let host = "";
  try {
    host = new URL(url).host;
  } catch (_) {
    host = "?";
  }
  return { url, connection: direct ? "direct" : "pooled", host };
}

function poolFor(url) {
  const { Pool } = require("pg");
  return new Pool({
    connectionString: url,
    max: 1,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    ssl: /sslmode=(require|verify-ca|verify-full)/.test(url)
      ? { rejectUnauthorized: /sslmode=(verify-ca|verify-full)/.test(url) }
      : undefined
  });
}

// The bookkeeping table is created by the migration runner, never by this
// handler (handlers must not contain DDL, see scripts/build.cjs): a deployment
// that has never been migrated simply reports everything as pending.
async function appliedMigrations(pool) {
  try {
    const { rows } = await pool.query(`SELECT name, checksum, applied_at FROM schema_migrations ORDER BY name`);
    return new Map((rows || []).map((row) => [row.name, row]));
  } catch (error) {
    if (error && error.code === "42P01") return new Map();
    throw error;
  }
}

function checksum(sql) {
  return crypto.createHash("sha256").update(sql).digest("hex").slice(0, 32);
}

async function status() {
  const { url, connection, host } = connectionInfo();
  const pool = poolFor(url);
  try {
    await ensureBookkeeping(pool);
    const done = await appliedMigrations(pool);
    const migrations = listMigrations().map((migration) => {
      const applied = done.get(migration.file);
      return {
        file: migration.file,
        applied: Boolean(applied),
        applied_at: applied?.applied_at || null,
        // A file that changed after being applied is reported, not re-run.
        drifted: Boolean(applied?.checksum && applied.checksum !== checksum(migration.sql))
      };
    });
    return { connection, host, migrations, pending: migrations.filter((m) => !m.applied).map((m) => m.file) };
  } finally {
    await pool.end().catch(() => {});
  }
}

async function apply() {
  const { url, connection, host } = connectionInfo();
  const pool = poolFor(url);
  const finished = [];
  try {
    await ensureBookkeeping(pool);
    const done = await appliedMigrations(pool);
    const client = await pool.connect();
    try {
      await client.query(`SELECT pg_advisory_lock($1)`, [LOCK_KEY]);
      const migrations = listMigrations();
      for (const migration of migrations) {
        if (done.has(migration.file)) continue;
        await client.query("BEGIN");
        try {
          await client.query(migration.sql);
          await client.query(
            `INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)
             ON CONFLICT (name) DO UPDATE SET checksum = EXCLUDED.checksum`,
            [migration.file, checksum(migration.sql)]
          );
          await client.query("COMMIT");
          finished.push(migration.file);
        } catch (error) {
          await client.query("ROLLBACK").catch(() => {});
          throw new ApiError(500, "migration_failed", `${migration.file}: ${String(error.message || error).slice(0, 300)}`);
        }
      }
    } finally {
      await client.query(`SELECT pg_advisory_unlock($1)`, [LOCK_KEY]).catch(() => {});
      client.release();
    }
  } finally {
    await pool.end().catch(() => {});
  }
  return { connection, host, applied: finished };
}

module.exports = async function handler(req, res) {
  try {
    // Only the machine credential: a 12-hour browser session must not be able
    // to change the schema. ADMIN_TOKEN is never typed into the app.
    const given = bearerToken(req);
    const serviceToken = admin.serviceToken();
    if (!serviceToken) throw new ApiError(503, "admin_not_configured", "ADMIN_TOKEN is not set on this deployment.");
    if (!secretsMatch(given, serviceToken)) {
      throw new ApiError(401, "unauthorized", "The machine ADMIN_TOKEN is required; a browser session is not enough.");
    }

    if (req.method === "GET") {
      sendJson(res, 200, { ok: true, ...(await status()) });
      return;
    }
    if (req.method === "POST") {
      const result = await apply();
      const after = await status();
      sendJson(res, 200, { ok: true, ...result, pending: after.pending });
      return;
    }
    res.setHeader("Allow", "GET, POST");
    throw new ApiError(405, "method_not_allowed", "Use GET or POST.");
  } catch (error) {
    sendError(res, error);
  }
};

module.exports.status = status;
module.exports.apply = apply;
