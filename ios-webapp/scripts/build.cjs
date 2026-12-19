#!/usr/bin/env node
"use strict";

// The app is a static site, so "build" is a verification pass rather than a
// bundling step: it proves the files Vercel will serve are complete, that the
// serverless functions load, and that every env var the code reads is either
// documented or optional. Exit code 1 blocks a deploy.

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createRequire } = require("node:module");
const typescript = require("typescript");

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
  const missing = assets.map((m) => m[1]).filter((file) => {
    if (exists(file)) return false;
    const clientTypeScript = file.startsWith("js/")
      ? file.replace(/^js\//, "src/client/").replace(/\.js$/, ".ts")
      : null;
    return !clientTypeScript || !exists(clientTypeScript);
  });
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
    if (!fromSw.has(asset)) throw new Error(asset + " is missing from the offline cache");
    if (fromSw.get(asset) !== version) throw new Error(`${asset} is v${version} in index.html but v${fromSw.get(asset)} in sw.js`);
  }
  const cache = /const CACHE_NAME = "accounting-assistant-ios-v(\d+)"/.exec(sw);
  if (!cache) throw new Error("sw.js has no versioned cache name");
  return `cache v${cache[1]}, ${fromSw.size} pinned assets`;
});

// 3. JavaScript parses and the TypeScript entrypoints pass strict type checking.
function listFiles(directory, prefix = "") {
  return fs.readdirSync(path.join(ROOT, directory), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) return listFiles(path.posix.join(directory, entry.name), relative);
    return [relative];
  });
}

check("javascript syntax", () => {
  const files = [
    ...listFiles("js").filter((file) => file.endsWith(".js")).map((file) => `js/${file}`),
    "sw.js",
    ...listFiles("api").filter((file) => file.endsWith(".js")).map((file) => `api/${file}`)
  ];
  for (const file of files) execFileSync(process.execPath, ["--check", path.join(ROOT, file)], { stdio: "pipe" });
  execFileSync(process.execPath, [path.join(ROOT, "node_modules/typescript/bin/tsc"), "--noEmit", "-p", path.join(ROOT, "tsconfig.json")], { stdio: "pipe" });
  execFileSync(process.execPath, [path.join(ROOT, "node_modules/typescript/bin/tsc"), "--noEmit", "-p", path.join(ROOT, "tsconfig.client.json")], { stdio: "pipe" });
  return `${files.length} JavaScript files + strict API/client TypeScript`;
});

function loadHandler(relativeFile) {
  const file = path.join(ROOT, relativeFile);
  if (!relativeFile.endsWith(".ts")) return require(file);
  const output = typescript.transpileModule(read(relativeFile), {
    compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: file
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", output)(createRequire(file), module, module.exports);
  return module.exports;
}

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
    "api/health.ts",
    "api/exchange-rates.js"
  ];
  for (const file of handlers) {
    const mod = loadHandler(file);
    if (typeof mod !== "function" && typeof mod.default !== "function") throw new Error(`${file} exports no handler`);
  }
  const tickets = require(path.join(ROOT, "server/modules/support/tickets.js"));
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
    const handlerSources = [
    "api/feedback.js",
    "api/feedback/lookup.js",
    "api/feedback/[id].js",
    "api/admin/tickets.js",
    "api/admin/session.js",
    "api/admin/migrate.js",
    "api/devices/register.js",
    "api/telegram/webhook.js",
    "api/health.ts",
    "server/modules/admin/auth.js"
  ]
    .map(read)
    .join("\n");
  const lib = read("server/modules/support/tickets.js");
  if (/CREATE TABLE/i.test(handlerSources)) throw new Error("a handler creates tables; use db/migrations");
  if (/CREATE TABLE/i.test(lib)) throw new Error("server/modules/support/tickets.js creates tables; use db/migrations");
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
  const sources = [read("server/modules/support/tickets.js"), read("server/modules/notifications/telegram.js"), read("api/health.ts"), read("api/feedback.js"), read("api/admin/tickets.js")].join("\n");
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
  execFileSync(process.execPath, [path.join(ROOT, "scripts/build-client.cjs")], { stdio: "pipe" });
  if (!fs.existsSync(path.join(out, "index.html"))) throw new Error("public/index.html was not written");
  const emittedMissing = [...read("index.html").matchAll(/(?:href|src)="\.\/([^"?]+)/g)]
    .map((match) => match[1])
    .filter((file) => !fs.existsSync(path.join(out, file)));
  if (emittedMissing.length) throw new Error(`missing emitted assets ${emittedMissing.join(", ")}`);
  files = listFiles("public").filter((file) => fs.statSync(path.join(out, file)).isFile()).length;
  for (const forbidden of ["api", "src", "node_modules", "tests", "scripts", ".env.local"]) {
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
