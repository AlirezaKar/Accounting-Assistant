#!/usr/bin/env node
"use strict";

// Local dev server: the static app plus the real api/ handlers, so the Feedback
// page can be exercised against a real Postgres before deploying.
//
//   npm run dev            # http://localhost:8080
//   PORT=8787 npm run dev
//
// It is deliberately a thin stand-in for Vercel: same handler signature, same
// /api routing, same env vars (DATABASE_URL, ADMIN_TOKEN, …). No dev-only
// behavior lives in the handlers themselves.

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const typescript = require("typescript");
const { CLIENT_SOURCE_ROOT, transpileClientFile } = require("./client-typescript.cjs");

const WEB_DIR = path.join(__dirname, "..");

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

loadEnvFile(path.join(WEB_DIR, ".env.local"));
loadEnvFile(path.join(WEB_DIR, ".env"));

const PORT = Number(process.env.PORT || 8080);

// Same routing table Vercel derives from the file tree.
const ROUTES = [
  { pattern: /^\/api\/feedback$/, file: "api/feedback.js" },
  { pattern: /^\/api\/feedback\/lookup$/, file: "api/feedback/lookup.js" },
  { pattern: /^\/api\/feedback\/([^/]+)$/, file: "api/feedback/[id].js", param: "id" },
  { pattern: /^\/api\/admin\/tickets$/, file: "api/admin/tickets.js" },
  { pattern: /^\/api\/admin\/session$/, file: "api/admin/session.js" },
  { pattern: /^\/api\/admin\/migrate$/, file: "api/admin/migrate.js" },
  { pattern: /^\/api\/devices\/register$/, file: "api/devices/register.js" },
  { pattern: /^\/api\/telegram\/webhook$/, file: "api/telegram/webhook.js" },
  { pattern: /^\/api\/exchange-rates$/, file: "api/exchange-rates.js" },
  { pattern: /^\/api\/health$/, file: "api/health.ts" }
];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve(undefined);
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        resolve(raw);
      }
    });
  });
}

function decorateResponse(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    if (!res.headersSent) res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(payload));
    return res;
  };
  res.send = (payload) => {
    res.end(typeof payload === "string" ? payload : JSON.stringify(payload));
    return res;
  };
  return res;
}

function loadHandler(relativeFile) {
  const file = path.join(WEB_DIR, relativeFile);
  if (!relativeFile.endsWith(".ts")) {
    // Keep development aligned with Vercel's default-export wrapper behavior.
    return import(`file://${file}`).then((module) => module.default || module);
  }
  const source = fs.readFileSync(file, "utf8");
  const output = typescript.transpileModule(source, {
    compilerOptions: {
      module: typescript.ModuleKind.CommonJS,
      target: typescript.ScriptTarget.ES2022,
      esModuleInterop: true
    },
    fileName: file
  }).outputText;
  const module = { exports: {} };
  const localRequire = createRequire(file);
  new Function("require", "module", "exports", output)(localRequire, module, module.exports);
  return Promise.resolve(module.exports.default || module.exports);
}

async function handleApi(req, res, pathname, query) {
  for (const route of ROUTES) {
    const match = route.pattern.exec(pathname);
    if (!match) continue;
    const handler = await loadHandler(route.file);
    req.query = { ...query };
    if (route.param) req.query[route.param] = decodeURIComponent(match[1]);
    req.body = await readJsonBody(req);
    await handler(req, decorateResponse(res));
    return true;
  }
  return false;
}

function serveStatic(req, res, pathname) {
  const relative = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  const filePath = path.join(WEB_DIR, relative);
  if (!filePath.startsWith(WEB_DIR)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  const target = fs.existsSync(filePath) && fs.statSync(filePath).isDirectory() ? path.join(filePath, "index.html") : filePath;
  // /feedback-admin -> feedback-admin.html, like Vercel's cleanUrls.
  const resolved = fs.existsSync(target) ? target : `${target}.html`;
  if (!fs.existsSync(resolved)) {
    const clientMatch = /^\/js\/(.+)\.js$/.exec(pathname);
    if (clientMatch) {
      const sourcePath = path.resolve(CLIENT_SOURCE_ROOT, `${clientMatch[1]}.ts`);
      if (sourcePath.startsWith(`${CLIENT_SOURCE_ROOT}${path.sep}`) && fs.existsSync(sourcePath)) {
        try {
          res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" });
          res.end(transpileClientFile(clientMatch[1]));
          return;
        } catch (error) {
          console.error("[dev] client TypeScript compile failed:", error);
          res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" }).end("Client build failed");
          return;
        }
      }
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": MIME[path.extname(resolved)] || "application/octet-stream",
    "Cache-Control": "no-cache"
  });
  fs.createReadStream(resolved).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      const handled = await handleApi(req, res, url.pathname, Object.fromEntries(url.searchParams));
      if (!handled) res.writeHead(404, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "not_found" }));
      return;
    }
    serveStatic(req, res, url.pathname);
  } catch (error) {
    console.error("[dev] handler crashed:", error);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "server_error", message: error.message }));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  const storage = process.env.DATABASE_URL ? "DATABASE_URL set" : "DATABASE_URL missing (feedback will 503)";
  console.log("============================================================");
  console.log("🍏 Accounting Assistant — dev server (static + real api/)");
  console.log(`   http://localhost:${PORT}`);
  console.log(`   inbox: /feedback-admin  ·  health: /api/health`);
  console.log(`   storage: ${storage}  ·  admin: ${process.env.ADMIN_TOKEN ? "ADMIN_TOKEN set" : "ADMIN_TOKEN missing"}`);
  console.log("============================================================");
});
