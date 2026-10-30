#!/usr/bin/env node
"use strict";

// `npm run dev:demo` — the app with a throwaway Postgres, for people who want
// to click through the Feedback page without a Neon account yet.
//
// It starts a real Postgres (embedded binaries, data in a temp dir), applies the
// same migrations and serves the same handlers as production. Everything is
// thrown away when the process exits; nothing here runs on Vercel.

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function run(command, args, env) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: ROOT, env, stdio: "inherit" });
    child.on("exit", resolve);
  });
}

(async () => {
  if (process.env.DATABASE_URL) {
    // A real database is configured: just serve it.
    await run(process.execPath, [path.join(__dirname, "dev-api.cjs")], process.env);
    return;
  }
  let EmbeddedPostgres;
  try {
    ({ default: EmbeddedPostgres } = require("embedded-postgres"));
  } catch (_) {
    console.error("✗ npm run dev:demo needs the dev dependencies: run `npm install` first.");
    process.exit(1);
  }
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "aa-demo-pg-"));
  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/accounting`;
  console.log(`→ starting a temporary Postgres on 127.0.0.1:${port} (data in ${dataDir})`);
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: false,
    // Persian tickets must round-trip through the demo database.
    initdbFlags: ["--encoding=UTF8"]
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("accounting");

  const env = {
    ...process.env,
    DATABASE_URL: url,
    DATABASE_URL_UNPOOLED: url,
    ADMIN_TOKEN: process.env.ADMIN_TOKEN || "dev-admin",
    IP_HASH_SALT: process.env.IP_HASH_SALT || "dev-salt"
  };
  await run(process.execPath, [path.join(__dirname, "migrate.cjs")], env);

  const cleanup = async () => {
    await pg.stop().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
    process.exit(0);
  };
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  console.log("→ demo inbox token: " + env.ADMIN_TOKEN);
  await run(process.execPath, [path.join(__dirname, "dev-api.cjs")], env);
  await cleanup();
})().catch((error) => {
  console.error("demo failed:", error);
  process.exit(1);
});
