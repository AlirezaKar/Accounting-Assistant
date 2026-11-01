#!/usr/bin/env node
"use strict";

// Applies db/migrations/*.sql in order, once each, and records them in
// schema_migrations. Uses the DIRECT (unpooled) connection string: the pooler
// cannot run DDL + advisory locks reliably.
//
//   DATABASE_URL_UNPOOLED=postgresql://… npm run db:migrate
//   npm run db:migrate -- --dry-run

const fs = require("node:fs");
const path = require("node:path");

const MIGRATIONS_DIR = path.join(__dirname, "..", "db", "migrations");
const dryRun = process.argv.includes("--dry-run");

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

async function main() {
  // `neon deploy` / `neon env pull` write .env.local (or .env); read both.
  loadEnvFile(path.join(__dirname, "..", ".env.local"));
  loadEnvFile(path.join(__dirname, "..", ".env"));

  const url = String(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "").trim();
  if (!url) {
    console.error("✗ No DATABASE_URL. Run `neon env pull` first (it writes .env.local).");
    process.exitCode = 1;
    return;
  }
  const { Pool } = require("pg");
  const pool = new Pool({
    connectionString: url,
    max: 1,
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
  console.log(`→ ${host}${url.includes("-pooler") ? " (pooled)" : " (direct)"}`);

  try {
    // The same bookkeeping table the deployed /api/admin/migrate uses, so a
    // migration applied from either place is seen by both.
    await pool.query(require("./schema-bookkeeping.cjs").CREATE_SQL);
    // An older runner made the table without a checksum column.
    await pool.query(`ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum text`);
    const { rows } = await pool.query("SELECT name FROM schema_migrations");
    const done = new Set(rows.map((row) => row.name));
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    let applied = 0;
    for (const file of files) {
      if (done.has(file)) {
        console.log(`• ${file} — already applied`);
        continue;
      }
      const sqlText = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      if (dryRun) {
        console.log(`• ${file} — would apply (${sqlText.length} bytes)`);
        continue;
      }
      await pool.query("BEGIN");
      try {
        await pool.query(sqlText);
        await pool.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [
          file,
          require("node:crypto").createHash("sha256").update(sqlText).digest("hex").slice(0, 32)
        ]);
        await pool.query("COMMIT");
        applied += 1;
        console.log(`✓ ${file} — applied`);
      } catch (error) {
        await pool.query("ROLLBACK");
        throw new Error(`${file}: ${error.message}`);
      }
    }
    const table = await pool.query("SELECT to_regclass('public.feedback_tickets') AS tbl");
    console.log(
      applied === 0
        ? `✓ schema up to date (${files.length} migrations, feedback_tickets: ${table.rows[0].tbl ? "present" : "MISSING"})`
        : `✓ applied ${applied} migration(s)`
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
});
