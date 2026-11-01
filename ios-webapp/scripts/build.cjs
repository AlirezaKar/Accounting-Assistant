#!/usr/bin/env node
"use strict";

// The app is a static site, so "build" is a verification pass rather than a
// bundling step: it proves the files Vercel will serve are complete, that the
// serverless functions load, and that every env var the code reads is either
// documented or optional. Exit code 1 blocks a deploy.

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const problems = [];
const notes = [];

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const exists = (file) => fs.existsSync(path.join(ROOT, file));

function check(label, fn) {
  try {
    const detail = fn();
    console.log(`✓ ${label}${detail ? ` — ${detail}` : ""}`);
  } catch (error) {
    problems.push(`${label}: ${error.message}`);
    console.log(`✗ ${label} — ${error.message}`);
  }
}

// 1. Static shell and the assets its versioned URLs point at.
check("static shell", () => {
  const html = read("index.html");
  const assets = [...html.matchAll(/(?:href|src)="\.\/([^"?]+)(\?v=([\d.]+))?"/g)];
  const missing = assets.map((m) => m[1]).filter((file) => !exists(file));
  if (missing.length) throw new Error(`missing ${missing.join(", ")}`);
  if (!/<script src="\.\/js\/app\.js\?v=/.test(html)) throw new Error("app.js is not cache-busted");
  return `${assets.length} assets`;
});

// 2. index.html and sw.js must agree on every cache-busted asset version,
//    otherwise a stale worker serves the previous build forever.
check("service worker versions", () => {
  const html = read("index.html");
  const sw = read("sw.js");
  const versions = (source) =>
    new Map([...source.matchAll(/\.\/((?:css|js)\/[^"?]+)\?v=([\d.]+)/g)].map((m) => [m[1], m[2]]));
  const fromHtml = versions(html);
  const fromSw = versions(sw);
  for (const [asset, version] of fromHtml) {
    if (!fromSw.has(asset)) continue;
    if (fromSw.get(asset) !== version) throw new Error(`${asset} is v${version} in index.html but v${fromSw.get(asset)} in sw.js`);
  }
  const cache = /const CACHE_NAME = "accounting-assistant-ios-v(\d+)"/.exec(sw);
  if (!cache) throw new Error("sw.js has no versioned cache name");
  return `cache v${cache[1]}, ${fromSw.size} pinned assets`;
});

// 3. Every script parses.
check("javascript syntax", () => {
  const files = [
    ...fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`),
    "sw.js",
    ...fs.readdirSync(path.join(ROOT, "api")).filter((f) => f.endsWith(".js")).map((f) => `api/${f}`),
    ...fs.readdirSync(path.join(ROOT, "api/_lib")).filter((f) => f.endsWith(".js")).map((f) => `api/_lib/${f}`),
    ...["feedback", "admin", "devices", "telegram"]
      .flatMap((dir) =>
        fs
          .readdirSync(path.join(ROOT, "api", dir))
          .filter((f) => f.endsWith(".js"))
          .map((f) => `api/${dir}/${f}`)
      )
  ];
  for (const file of files) execFileSync(process.execPath, ["--check", path.join(ROOT, file)], { stdio: "pipe" });
  return `${files.length} files`;
});

// 4. Serverless functions must load without a database and expose a handler.
check("api handlers", () => {
  const handlers = [
    "api/feedback.js",
    "api/feedback/lookup.js",
    "api/feedback/[id].js",
    "api/admin/tickets.js",
    "api/admin/session.js",
    "api/admin/migrate.js",
    "api/devices/register.js",
    "api/telegram/webhook.js",
    "api/health.js"
  ];
  for (const file of handlers) {
    const mod = require(path.join(ROOT, file));
    if (typeof mod !== "function" && typeof mod.default !== "function") throw new Error(`${file} exports no handler`);
  }
  const tickets = require(path.join(ROOT, "api/_lib/tickets.js"));
  if (tickets.isConfigured()) notes.push("DATABASE_URL is set in this shell (build does not use it)");
  return `${handlers.length} routes`;
});

// 5. Dependencies the functions need must be declared where Vercel installs them.
check("function dependencies", () => {
  const pkg = JSON.parse(read("package.json"));
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  for (const name of ["pg", "@vercel/functions"]) {
    if (!deps[name]) throw new Error(`${name} is not in package.json`);
  }
  if (!exists("node_modules/pg")) throw new Error("pg is declared but not installed — run npm install");
  return "pg + @vercel/functions";
});

// 6. Schema lives in migrations, never in a request handler.
check("migrations", () => {
  const dir = path.join(ROOT, "db", "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  if (!files.length) throw new Error("no migrations found");
  const schema = files.map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
  if (!/CREATE TABLE IF NOT EXISTS feedback_tickets/.test(schema)) throw new Error("feedback_tickets is not created by a migration");
  for (const file of fs.readdirSync(path.join(ROOT, "api")).concat(["feedback", "admin", "_lib"])) {
    void file;
  }
  const handlerSources = [
    "api/feedback.js",
    "api/feedback/lookup.js",
    "api/feedback/[id].js",
    "api/admin/tickets.js",
    "api/admin/session.js",
    "api/admin/migrate.js",
    "api/devices/register.js",
    "api/telegram/webhook.js",
    "api/health.js",
    "api/_lib/adminAuth.js"
  ]
    .map(read)
    .join("\n");
  const lib = read("api/_lib/tickets.js");
  if (/CREATE TABLE/i.test(handlerSources)) throw new Error("a handler creates tables; use db/migrations");
  if (/CREATE TABLE/i.test(lib)) throw new Error("api/_lib/tickets.js creates tables; use db/migrations");
  // Every table the query layer touches must be created by a migration. This is
  // the drift that broke admin sign-in in production: the code and REQUIRED_SCHEMA
  // knew about admin_auth_failures, the deployment never had it.
  const created = new Set(
    [...schema.matchAll(/CREATE TABLE(?: IF NOT EXISTS)?\s+([a-z_][a-z0-9_]*)/gi)].map((m) => m[1].toLowerCase())
  );
  const used = new Set(
    [...lib.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_][a-z0-9_]*)/gi)]
      .map((m) => m[1].toLowerCase())
      .filter((name) => !["select", "where", "set", "values", "information_schema"].includes(name))
  );
  const inRequired = new Set(
    [...lib.matchAll(/name:\s*"([a-z_][a-z0-9_]*)"/gi)].map((m) => m[1].toLowerCase())
  );
  const orphans = [...new Set([...used, ...inRequired])].filter((name) => !created.has(name));
  if (orphans.length) throw new Error(`no migration creates ${orphans.join(", ")}`);
  return `${files.length} migration(s), ${created.size} tables`;
});

// 7. Env vars the code reads must be documented for the next person.
check("environment documentation", () => {
  const sources = [read("api/_lib/tickets.js"), read("api/_lib/notify.js"), read("api/health.js"), read("api/feedback.js"), read("api/admin/tickets.js")].join("\n");
  const readVars = new Set([...sources.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((m) => m[1]));
  const documented = read(".env.example");
  // VERCEL is set by the platform, not by the operator; everything else must
  // be written down or a fresh clone cannot be deployed.
  const platformVars = new Set(["VERCEL"]);
  const undocumented = [...readVars].filter((name) => !platformVars.has(name) && !documented.includes(name));
  if (undocumented.length) throw new Error(`.env.example is missing ${undocumented.join(", ")}`);
  return `${readVars.size} variables documented`;
});

// Vercel serves `public/`: once a package.json has a build script the project is
// built, not copied, so the static shell has to be emitted explicitly. `api/`
// stays out of it - the functions are detected from the project root.
check("publishable output", () => {
  const out = path.join(ROOT, "public");
  fs.rmSync(out, { recursive: true, force: true });
  const entries = ["index.html", "manifest.json", "sw.js", "robots.txt", "feedback-admin.html", "js", "css", "assets"];
  let files = 0;
  for (const entry of entries) {
    const from = path.join(ROOT, entry);
    if (!fs.existsSync(from)) throw new Error(`${entry} is missing`);
    const to = path.join(out, entry);
    const stat = fs.statSync(from);
    if (stat.isDirectory()) {
      fs.cpSync(from, to, { recursive: true });
      files += fs.readdirSync(to, { recursive: true }).filter((name) => fs.statSync(path.join(to, name)).isFile()).length;
    } else {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      files += 1;
    }
  }
  if (!fs.existsSync(path.join(out, "index.html"))) throw new Error("public/index.html was not written");
  for (const forbidden of ["api", "node_modules", "tests", "scripts", ".env.local"]) {
    if (fs.existsSync(path.join(out, forbidden))) throw new Error(`${forbidden} must not be published`);
  }
  return `${files} files in public/`;
});

console.log("");
console.log(notes.length ? notes.map((note) => `· ${note}`).join("\n") : "· no warnings");
if (problems.length) {
  console.error(`\nBUILD FAILED — ${problems.length} problem(s)`);
  process.exit(1);
}
console.log("\nBUILD OK — static shell, functions and schema are consistent.");
