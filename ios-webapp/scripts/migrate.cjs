#!/usr/bin/env node
"use strict";

// Applies db/migrations/*.sql in order, once each, and records them in
// schema_migrations. Uses the DIRECT (unpooled) connection string when it is
// configured; the pooler cannot hold an advisory lock across statements, so the
// lock is best-effort (see applyMigrations) and every file is idempotent.
//
//   DATABASE_URL_UNPOOLED=postgresql://… npm run db:migrate
//   npm run db:migrate -- --dry-run
//   npm run db:migrate -- --deploy    # what the Vercel build runs
//
// `--deploy` is the deploy gate, not a manual command:
//
//   • no DATABASE_URL in the build  → nothing to migrate, the build continues;
//   • VERCEL_ENV is not production  → preview builds never change the shared
//     schema (a preview must not apply a migration that has not been merged);
//     MIGRATE_ON_DEPLOY=always overrides that for a deliberate one-off;
//   • database unreachable          → warn and continue: the ledger is local-first
//     and must still ship, and /api/health keeps naming what is missing;
//   • a migration itself fails      → exit 1 and block the deploy. That is a code
//     problem, not weather, and shipping code whose schema it cannot create is
//     how the feedback tables went missing in the first place.
//
// The bookkeeping table is the same one /api/admin/migrate uses, so a migration
// applied from a build, from the endpoint or from this script is seen by all.

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MIGRATIONS_DIR = path.join(__dirname, "..", "db", "migrations");
// The same key api/admin/migrate holds, so the two cannot apply at once.
const LOCK_KEY = 812_345_678;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const deploy = args.includes("--deploy");
const migrateOnAnyEnvironment = /^(1|true|yes|always)$/i.test(String(process.env.MIGRATE_ON_DEPLOY || "").trim());

// A failed migration means the deploy must stop; an unreachable database does not.
class MigrationError extends Error {}

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key]) continue;
    process.env[key] = rawValue.replace(/^["']|["']$/g, "");
  }
}

function checksum(sqlText) {
  return crypto.createHash("sha256").update(sqlText).digest("hex").slice(0, 32);
}

function listMigrations() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => ({
      file,
      sqlText: fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8")
    }));
}

// Where should this run, if at all? Returns a reason to skip, or null to go on.
function skipReason(url) {
  if (!deploy) return null;
  if (!url) return "no DATABASE_URL in this build — nothing to migrate";
  const venv = String(process.env.VERCEL_ENV || "").trim();
  if (venv && venv !== "production" && !migrateOnAnyEnvironment) {
    return `${venv} build — migrations run on production deployments only (MIGRATE_ON_DEPLOY=always overrides)`;
  }
  return null;
}

// What GET /api/health reports, read through the same query layer the deployed
// functions use. Never throws: a diagnostic is not worth failing a build over.
async function deployReport() {
  const vercel = process.env.VERCEL;
  let tickets = null;
  try {
    if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL && process.env.DATABASE_URL_UNPOOLED) {
      process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
    }
    // A build has no request scope, so attachDatabasePool would only warn.
    delete process.env.VERCEL;
    tickets = require("../server/modules/support/tickets.js");
    tickets._resetPool();
    const report = await tickets.doctor();
    return report.schema === "ready" ? "schema ready" : String(report.schema || "schema unknown");
  } catch (error) {
    return `schema unknown — ${String((error && error.message) || error).slice(0, 120)}`;
  } finally {
    if (vercel !== undefined) process.env.VERCEL = vercel;
    if (tickets) await tickets._closePool().catch(() => {});
  }
}

async function applyMigrations(pool) {
  const client = await pool.connect();
  let locked = false;
  try {
    // Session-level advisory locks need a direct connection; Neon's pooler
    // rejects them. Without the lock two concurrent runners are still safe: the
    // table statements are IF NOT EXISTS and the bookkeeping insert is
    // ON CONFLICT DO NOTHING.
    try {
      await client.query(`SELECT pg_advisory_lock($1)`, [LOCK_KEY]);
      locked = true;
    } catch (error) {
      console.log(`· advisory lock unavailable (${String(error.message || error).slice(0, 80)}) — continuing without it`);
    }

    // The same bookkeeping table the deployed /api/admin/migrate uses.
    await client.query(require("./schema-bookkeeping.cjs").CREATE_SQL);
    // An older runner made the table without a checksum column.
    await client.query(`ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum text`);
    const { rows } = await client.query("SELECT name FROM schema_migrations");
    const done = new Set(rows.map((row) => row.name));

    const migrations = listMigrations();
    let applied = 0;
    for (const migration of migrations) {
      if (done.has(migration.file)) {
        console.log(`• ${migration.file} — already applied`);
        continue;
      }
      if (dryRun) {
        console.log(`• ${migration.file} — would apply (${migration.sqlText.length} bytes)`);
        continue;
      }
      await client.query("BEGIN");
      try {
        await client.query(migration.sqlText);
        await client.query(
          `INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)
           ON CONFLICT (name) DO NOTHING`,
          [migration.file, checksum(migration.sqlText)]
        );
        await client.query("COMMIT");
        applied += 1;
        console.log(`✓ ${migration.file} — applied`);
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw new MigrationError(`${migration.file}: ${error.message}`);
      }
    }

    const { rows: tableRows } = await client.query("SELECT to_regclass('public.feedback_tickets') AS tbl");
    const present = Boolean(tableRows[0] && tableRows[0].tbl);
    if (deploy) {
      console.log(`✓ deploy: ${applied ? `applied ${applied} migration(s)` : "schema was already up to date"}`);
      // Say exactly what /api/health would say, so a build log answers "why is
      // the inbox unavailable?" without needing a second deployment to ask.
      console.log(`→ deploy: ${await deployReport()}`);
    } else {
      console.log(
        applied === 0
          ? `✓ schema up to date (${migrations.length} migrations, feedback_tickets: ${present ? "present" : "MISSING"})`
          : `✓ applied ${applied} migration(s)`
      );
    }
    return applied;
  } finally {
    if (locked) await client.query(`SELECT pg_advisory_unlock($1)`, [LOCK_KEY]).catch(() => {});
    client.release();
  }
}

async function main() {
  // `neon deploy` / `neon env pull` write .env.local (or .env); read both.
  loadEnvFile(path.join(__dirname, "..", ".env.local"));
  loadEnvFile(path.join(__dirname, "..", ".env"));

  const url = String(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "").trim();
  const reason = skipReason(url);
  if (reason) {
    console.log(`· deploy: migrations skipped — ${reason}`);
    return;
  }
  if (!url) {
    console.error("✗ No DATABASE_URL. Run `neon env pull` first (it writes .env.local).");
    process.exitCode = 1;
    return;
  }

  const { Pool } = require("pg");
  const pool = new Pool({
    connectionString: url,
    max: 1,
    connectionTimeoutMillis: 15_000,
    ssl: /sslmode=(require|verify-ca|verify-full)/.test(url)
      ? { rejectUnauthorized: /sslmode=(verify-ca|verify-full)/.test(url) }
      : undefined
  });
  const host = (() => {
    try {
      return new URL(url).host;
    } catch (_) {
      return "?";
    }
  })();
  console.log(`→ ${host}${url.includes("-pooler") ? " (pooled)" : " (direct)"}${dryRun ? " · dry run" : ""}`);

  try {
    await applyMigrations(pool);
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((error) => {
  const detail = String((error && error.message) || error);
  if (deploy && !(error instanceof MigrationError)) {
    // A local-first app must deploy even when its optional inbox cannot reach
    // the database; /api/health then reports exactly which tables are missing.
    console.warn(`! deploy: migrations were not applied — ${detail}`);
    console.warn("! the app still deploys; GET /api/health will report the missing schema");
    return;
  }
  console.error(`✗ ${detail}`);
  process.exitCode = 1;
});
