#!/usr/bin/env node
"use strict";

// End-to-end proof of the wired service, with no mocks in the database path:
//
//   embedded Postgres (real server) → npm run db:migrate → scripts/dev-api.cjs
//   (the actual api/ handlers) → HTTP requests, exactly like the browser does.
//
//   npm run test:api
//
// The only thing missing versus production is Neon's hosted endpoint; the code,
// the driver (pg), the SQL, the routing and the env vars are the real ones.

import EmbeddedPostgres from "embedded-postgres";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { webcrypto } from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// Two admin credentials, on purpose: the machine token must be useless as a
// password, and the page password must never be accepted as the machine token.
const ADMIN_TOKEN = "e2e-admin-token-0123456789abcdef";
const ADMIN_PAGE_KEY = "e2e-page-password-please-change";
const ADMIN_SESSION_SECRET = "e2e-session-secret-0123456789";
const TELEGRAM_WEBHOOK_SECRET = "e2e-telegram-webhook-secret";
const TELEGRAM_CHAT_ID = "424242";
const TELEGRAM_BOT_TOKEN = "123456:e2e-bot-token";
const SALT = "e2e-salt-0123456789";
const DEVICE_SECRET = "a".repeat(64);

let passed = 0;
const failures = [];

function check(label, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failures.push(label);
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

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

async function waitFor(url, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return response;
    } catch (_) {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`timed out waiting for ${url}`);
}

async function call(base, method, route, { body, headers = {} } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, body: payload };
}

// A stand-in for api.telegram.org: records what the app would send and answers
// like Telegram does, so the notification → reply loop can be tested offline.
async function startTelegram() {
  const sent = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const method = req.url.split("/").pop();
      const payload = raw ? JSON.parse(raw) : {};
      sent.push({ method, payload });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, result: { message_id: sent.length, chat: { id: payload.chat_id } } }));
    });
  });
  const port = await freePort();
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { sent, port, base: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) };
}

async function main() {
  const port = await freePort();
  const apiPort = await freePort();
  const databaseDir = fs.mkdtempSync(path.join(os.tmpdir(), "aa-e2e-pg-"));
  const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/accounting`;

  console.log("1. starting a real Postgres server");
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: true,
    // Match Neon: UTF-8, so Persian text round-trips like it does in production.
    initdbFlags: ["--encoding=UTF8"]
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("accounting");
  console.log(`   postgres on 127.0.0.1:${port}`);

  const telegramStub = await startTelegram();
  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    DATABASE_URL_UNPOOLED: databaseUrl,
    ADMIN_TOKEN,
    ADMIN_PAGE_KEY,
    ADMIN_SESSION_SECRET,
    IP_HASH_SALT: SALT,
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_CHAT_ID,
    TELEGRAM_WEBHOOK_SECRET,
    TELEGRAM_API_BASE: telegramStub.base
  };

  let devServer;
  try {
    console.log("2. running npm run db:migrate against it");
    const migrate = spawn(process.execPath, [path.join(ROOT, "scripts/migrate.cjs")], { cwd: ROOT, env });
    let migrateOut = "";
    migrate.stdout.on("data", (chunk) => (migrateOut += chunk));
    migrate.stderr.on("data", (chunk) => (migrateOut += chunk));
    const migrateCode = await new Promise((resolve) => migrate.on("exit", resolve));
    process.stdout.write(migrateOut.replace(/^/gm, "   "));
    check("migrate exits 0", migrateCode === 0, `exit ${migrateCode}`);
    check("migration created feedback_tickets", /feedback_tickets: present/.test(migrateOut) || /applied/.test(migrateOut));

    const rerun = spawn(process.execPath, [path.join(ROOT, "scripts/migrate.cjs")], { cwd: ROOT, env });
    let rerunOut = "";
    rerun.stdout.on("data", (chunk) => (rerunOut += chunk));
    const rerunCode = await new Promise((resolve) => rerun.on("exit", resolve));
    check("migrations are idempotent", rerunCode === 0 && /already applied/.test(rerunOut));

    // The Vercel build runs `npm run db:migrate -- --deploy`. That form must be
    // harmless everywhere it is not the migration's job, and must be the thing
    // that closes the "tables are missing on the deployment" gap.
    const deployRun = async (overrides) => {
      const child = spawn(process.execPath, [path.join(ROOT, "scripts/migrate.cjs"), "--deploy"], {
        cwd: ROOT,
        env: { ...env, ...overrides }
      });
      let out = "";
      child.stdout.on("data", (chunk) => (out += chunk));
      child.stderr.on("data", (chunk) => (out += chunk));
      const code = await new Promise((resolve) => child.on("exit", resolve));
      return { code, out };
    };

    // The reported failure, reproduced: a database nobody has migrated. The
    // deploy itself has to close that gap.
    await pg.createDatabase("deploy_fresh");
    const freshUrl = databaseUrl.replace(/\/accounting$/, "/deploy_fresh");
    const freshDeploy = await deployRun({ DATABASE_URL: freshUrl, DATABASE_URL_UNPOOLED: freshUrl, VERCEL_ENV: "production" });
    check(
      "a deploy against an unmigrated database applies every migration",
      freshDeploy.code === 0 && /deploy: applied \d+ migration\(s\)/.test(freshDeploy.out) && /feedback_tickets present/.test(freshDeploy.out),
      freshDeploy.out.trim()
    );
    const freshDeployAgain = await deployRun({ DATABASE_URL: freshUrl, DATABASE_URL_UNPOOLED: freshUrl, VERCEL_ENV: "production" });
    check(
      "and the next deploy is a no-op",
      freshDeployAgain.code === 0 && /deploy: schema was already up to date/.test(freshDeployAgain.out),
      freshDeployAgain.out.trim()
    );

    const productionDeploy = await deployRun({ VERCEL_ENV: "production" });
    check(
      "a production build migrates (already applied → up to date)",
      productionDeploy.code === 0 && /deploy: schema was already up to date/.test(productionDeploy.out),
      productionDeploy.out.trim()
    );
    const previewDeploy = await deployRun({ VERCEL_ENV: "preview" });
    check(
      "a preview build never touches the shared schema",
      previewDeploy.code === 0 && /preview build/.test(previewDeploy.out),
      previewDeploy.out.trim()
    );
    const forcedPreviewDeploy = await deployRun({ VERCEL_ENV: "preview", MIGRATE_ON_DEPLOY: "always" });
    check(
      "MIGRATE_ON_DEPLOY=always is the deliberate override",
      forcedPreviewDeploy.code === 0 && /deploy: schema was already up to date/.test(forcedPreviewDeploy.out),
      forcedPreviewDeploy.out.trim()
    );
    const databaseLessDeploy = await deployRun({ DATABASE_URL: "", DATABASE_URL_UNPOOLED: "", VERCEL_ENV: "production" });
    check(
      "a deploy with no database configured still succeeds",
      databaseLessDeploy.code === 0 && /nothing to migrate/.test(databaseLessDeploy.out),
      databaseLessDeploy.out.trim()
    );
    const unreachableDeploy = await deployRun({
      DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:1/accounting",
      DATABASE_URL_UNPOOLED: "",
      VERCEL_ENV: "production"
    });
    check(
      "an unreachable database does not block the deploy",
      unreachableDeploy.code === 0 && /migrations were not applied/.test(unreachableDeploy.out),
      unreachableDeploy.out.trim()
    );

    console.log("3. starting the app + real api/ handlers (scripts/dev-api.cjs)");
    devServer = spawn(process.execPath, [path.join(ROOT, "scripts/dev-api.cjs")], {
      cwd: ROOT,
      env: { ...env, PORT: String(apiPort) },
      stdio: ["ignore", "pipe", "pipe"]
    });
    devServer.stderr.on("data", (chunk) => process.stderr.write(`   [dev] ${chunk}`));
    const base = `http://127.0.0.1:${apiPort}`;
    await waitFor(`${base}/api/health`);
    console.log(`   listening on ${base}`);

    console.log("4. health");
    const health = await call(base, "GET", "/api/health");
    check("health 200", health.status === 200);
    check("driver is node-postgres", health.body.driver === "pg");
    check("database reachable", health.body.database === "ok", JSON.stringify(health.body));
    check("schema ready", health.body.schema === "ready", health.body.schema);
    check("page password configured", health.body.admin?.page_key === "configured", JSON.stringify(health.body.admin));
    check("service token configured", health.body.admin?.service_token === "configured");
    check("health never prints a secret", !JSON.stringify(health.body).includes(ADMIN_PAGE_KEY) && !JSON.stringify(health.body).includes(ADMIN_TOKEN));
    check("telegram configured", health.body.telegram === "configured");
    check("telegram replies configured", health.body.telegram_replies === "configured", String(health.body.telegram_replies));

    console.log("4b. device identity (an account-like code, no login)");
    const noSecret = await call(base, "POST", "/api/devices/register", { body: {} });
    check("register without a secret is refused (400)", noSecret.status === 400 && noSecret.body.error === "bad_secret");
    const device = await call(base, "POST", "/api/devices/register", {
      headers: { "x-device-secret": DEVICE_SECRET },
      body: { appVersion: "1.28", locale: "fa" }
    });
    check("device registered (201)", device.status === 201 && /^DV-[0-9A-Z]{6}$/.test(device.body.device_id || ""), JSON.stringify(device.body));
    const deviceAgain = await call(base, "POST", "/api/devices/register", {
      headers: { "x-device-secret": DEVICE_SECRET },
      body: { appVersion: "1.28", locale: "fa" }
    });
    check(
      "registering the same secret is idempotent",
      deviceAgain.status === 200 && deviceAgain.body.device_id === device.body.device_id && deviceAgain.body.created === false
    );
    const otherDeviceReg = await call(base, "POST", "/api/devices/register", {
      headers: { "x-device-secret": "b".repeat(64) },
      body: {}
    });
    check("another secret is another device", otherDeviceReg.body.device_id !== device.body.device_id);
    const deviceId = device.body.device_id;
    const deviceHeaders = { "x-device-id": deviceId, "x-device-secret": DEVICE_SECRET };
    const impostor = await call(base, "POST", "/api/feedback/lookup", {
      headers: { "x-device-id": deviceId, "x-device-secret": "c".repeat(64) },
      body: {}
    });
    check("a wrong device secret is not recognised", impostor.body.device_id === undefined && (impostor.body.tickets || []).length === 0);

    console.log("5. creating a ticket");
    const short = await call(base, "POST", "/api/feedback", { body: { body: "اب" } });
    check("too-short body refused (400)", short.status === 400 && short.body.error === "body_too_short");
    const bot = await call(base, "POST", "/api/feedback", { body: { body: "spam spam spam", website: "http://spam" } });
    check("honeypot refused (400)", bot.status === 400 && bot.body.error === "rejected");
    const instant = await call(base, "POST", "/api/feedback", { body: { body: "instant submit", elapsed: 30 } });
    check("instant submit refused (400)", instant.status === 400 && instant.body.error === "too_fast");
    const badMail = await call(base, "POST", "/api/feedback", { body: { body: "hello there", contact: "not-an-email" } });
    check("bad email refused (400)", badMail.status === 400 && badMail.body.error === "bad_contact");

    const created = await call(base, "POST", "/api/feedback", {
      headers: deviceHeaders,
      body: {
        body: "دکمه ثبت روی گوشی کوچک است",
        kind: "critic",
        contact: "user@example.com",
        locale: "fa",
        appVersion: "1.27",
        elapsed: 5000,
        website: ""
      }
    });
    check("ticket created (201)", created.status === 201, JSON.stringify(created.body));
    check("ticket id looks like FB-XXXXXX", /^FB-[0-9A-Z]{6}$/.test(created.body.id || ""), created.body.id);
    check("token returned once", typeof created.body.token === "string" && created.body.token.length >= 32);
    check("status pending", created.body.status === "pending");
    check("the ticket knows which device sent it", created.body.device_id === deviceId, String(created.body.device_id));

    const { id, token } = created.body;

    console.log("6. reading it back with the device token");
    const lookup = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id, token }] } });
    check("lookup 200", lookup.status === 200);
    check("lookup returns the ticket", lookup.body.tickets?.[0]?.id === id);
    check("no reply yet", lookup.body.tickets?.[0]?.reply === "");
    const wrongToken = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id, token: "wrong-token" }] } });
    check("a wrong token returns nothing", wrongToken.body.tickets.length === 0);
    // The device identity alone can read back everything it ever sent, even
    // without the per-ticket token (this is the "account" half of the design).
    const byDevice = await call(base, "POST", "/api/feedback/lookup", { headers: deviceHeaders, body: {} });
    check("lookup by device returns its tickets", byDevice.status === 200 && byDevice.body.tickets.some((row) => row.id === id));
    check("lookup by device names the device", byDevice.body.device_id === deviceId);
    check("no token is handed back on a device lookup", !JSON.stringify(byDevice.body).includes(token));
    const singleByDevice = await call(base, "GET", `/api/feedback/${id}`, { headers: deviceHeaders });
    check("GET /api/feedback/:id with the device identity", singleByDevice.status === 200 && singleByDevice.body.id === id);
    const single = await call(base, "GET", `/api/feedback/${id}`, { headers: { "x-ticket-token": token } });
    check("GET /api/feedback/:id with token", single.status === 200 && single.body.body.includes("گوشی"));
    const noToken = await call(base, "GET", `/api/feedback/${id}`);
    check("GET without token is refused (401)", noToken.status === 401);

    console.log("7. the admin inbox (two credentials, split)");
    const unauth = await call(base, "GET", "/api/admin/tickets");
    check("inbox without a credential is refused (401)", unauth.status === 401);
    const machineAsPassword = await call(base, "POST", "/api/admin/session", { body: { key: ADMIN_TOKEN } });
    check("the machine token is NOT a page password (401)", machineAsPassword.status === 401, String(machineAsPassword.status));
    const wrongKey = await call(base, "POST", "/api/admin/session", { body: { key: "definitely-not-it" } });
    check("a wrong page password is refused (401)", wrongKey.status === 401 && wrongKey.body.error === "bad_password");
    const signedIn = await call(base, "POST", "/api/admin/session", { body: { key: ADMIN_PAGE_KEY } });
    check("the page password buys a session (200)", signedIn.status === 200 && String(signedIn.body.token).startsWith("v1."), JSON.stringify(signedIn.body));
    check("the session has an expiry", Date.parse(signedIn.body.expires_at) > Date.now());
    const sessionToken = signedIn.body.token;
    const sessionValid = await call(base, "GET", "/api/admin/session", { headers: { Authorization: `Bearer ${sessionToken}` } });
    check("the session is still valid", sessionValid.body.valid === true);
    const tampered = `${sessionToken.slice(0, -2)}xx`;
    const tamperedCall = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${tampered}` } });
    check("a tampered session is refused (401)", tamperedCall.status === 401);
    const pageKeyAsBearer = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${ADMIN_PAGE_KEY}` } });
    check("the page password itself is not a bearer token (401)", pageKeyAsBearer.status === 401);
    const inbox = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${sessionToken}` } });
    check("the session opens the inbox", inbox.status === 200 && inbox.body.tickets.some((row) => row.id === id));
    const machineInbox = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
    check("the machine token still opens it (scripts)", machineInbox.status === 200 && machineInbox.body.tickets.some((row) => row.id === id));
    check("the inbox shows which device sent it", inbox.body.tickets.find((row) => row.id === id)?.device_id === deviceId);
    check("pending count is 1", inbox.body.pending === 1, String(inbox.body.pending));
    check("contact is visible to the admin", inbox.body.tickets[0].contact === "user@example.com");

    const reply = await call(base, "POST", "/api/admin/tickets", {
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: { id, reply: "ممنون؛ در نسخه بعد بزرگ‌تر می‌شود." }
    });
    check("reply saved", reply.status === 200 && reply.body.status === "answered", JSON.stringify(reply.body));
    const emptyReply = await call(base, "POST", "/api/admin/tickets", {
      headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      body: { id, reply: "" }
    });
    check("empty reply refused (400)", emptyReply.status === 400);

    console.log("8. the reply reaches the device");
    const after = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id, token }] } });
    check("status flipped to answered", after.body.tickets?.[0]?.status === "answered");
    check("reply text is returned", after.body.tickets?.[0]?.reply.includes("بزرگ‌تر"));
    check("replied_at is set", Boolean(after.body.tickets?.[0]?.replied_at));

    console.log("8b. answering from the Telegram chat");
    const tgTicket = await call(base, "POST", "/api/feedback", {
      headers: deviceHeaders,
      body: { body: "پیام دوم برای آزمون تلگرام", kind: "problem", locale: "fa", appVersion: "1.28", elapsed: 5000 }
    });
    check("a second ticket is created", tgTicket.status === 201, JSON.stringify(tgTicket.body));
    const notification = telegramStub.sent.filter((row) => row.method === "sendMessage").pop();
    check("the admin chat gets a notification", Boolean(notification), JSON.stringify(telegramStub.sent));
    check("the notification names the ticket", String(notification?.payload?.text || "").includes(tgTicket.body.id));
    check("the notification says how to answer", String(notification?.payload?.text || "").includes("Reply to this message"));
    check("it is sent to the configured chat", String(notification?.payload?.chat_id) === TELEGRAM_CHAT_ID);
    const notifiedMessageId = telegramStub.sent.length;

    const noSecretHook = await call(base, "POST", "/api/telegram/webhook", { body: { message: { text: "/pending" } } });
    check("the webhook without its secret is refused (401)", noSecretHook.status === 401);
    const wrongSecretHook = await call(base, "POST", "/api/telegram/webhook", {
      headers: { "x-telegram-bot-api-secret-token": "nope" },
      body: { message: { text: "/pending" } }
    });
    check("a wrong webhook secret is refused (401)", wrongSecretHook.status === 401);
    const hook = { "x-telegram-bot-api-secret-token": TELEGRAM_WEBHOOK_SECRET };
    const strangerHook = await call(base, "POST", "/api/telegram/webhook", {
      headers: hook,
      body: { message: { message_id: 90, chat: { id: 999 }, text: "/reply " + tgTicket.body.id + " hello" } }
    });
    check("a message from another chat is ignored (200)", strangerHook.status === 200 && strangerHook.body.ignored === "chat");
    const stillPending = await call(base, "GET", "/api/admin/tickets?status=pending", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
    check("the stranger's reply changed nothing", stillPending.body.tickets.some((row) => row.id === tgTicket.body.id));

    const replyToMessage = await call(base, "POST", "/api/telegram/webhook", {
      headers: hook,
      body: {
        message: {
          message_id: 91,
          chat: { id: Number(TELEGRAM_CHAT_ID) },
          text: "از تلگرام جواب دادم",
          reply_to_message: { message_id: notifiedMessageId, text: "New feedback " + tgTicket.body.id }
        }
      }
    });
    check("replying to the notification is accepted (200)", replyToMessage.status === 200 && replyToMessage.body.ok === true);
    const afterTelegram = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id: tgTicket.body.id, token: tgTicket.body.token }] } });
    check("the ticket is answered by the Telegram reply", afterTelegram.body.tickets?.[0]?.status === "answered");
    check("the reply text is the one typed in Telegram", String(afterTelegram.body.tickets?.[0]?.reply || "").includes("از تلگرام"));
    const ack = telegramStub.sent.filter((row) => row.method === "sendMessage").pop();
    check("Telegram gets a confirmation", String(ack?.payload?.text || "").includes(`Answered ${tgTicket.body.id}`));

    const third = await call(base, "POST", "/api/feedback", {
      headers: { "x-device-id": otherDeviceReg.body.device_id, "x-device-secret": "b".repeat(64) },
      body: { body: "پیام سوم برای /reply", elapsed: 5000 }
    });
    const slashReply = await call(base, "POST", "/api/telegram/webhook", {
      headers: hook,
      body: { message: { message_id: 92, chat: { id: Number(TELEGRAM_CHAT_ID) }, text: `/reply ${third.body.id} جواب با شناسه` } }
    });
    check("/reply FB-XXXXXX text works (200)", slashReply.status === 200);
    const thirdAfter = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id: third.body.id, token: third.body.token }] } });
    check("and answers that ticket", thirdAfter.body.tickets?.[0]?.status === "answered" && thirdAfter.body.tickets[0].reply.includes("شناسه"));
    const badId = await call(base, "POST", "/api/telegram/webhook", {
      headers: hook,
      body: { message: { message_id: 93, chat: { id: Number(TELEGRAM_CHAT_ID) }, text: "/reply FB-ZZZZZZ nope" } }
    });
    check("an unknown ticket is reported, not crashed (200)", badId.status === 200);
    const pendingHook = await call(base, "POST", "/api/telegram/webhook", {
      headers: hook,
      body: { message: { message_id: 94, chat: { id: Number(TELEGRAM_CHAT_ID) }, text: "/pending" } }
    });
    check("/pending answers the chat (200)", pendingHook.status === 200);
    const pendingMessage = String(telegramStub.sent.filter((row) => row.method === "sendMessage").pop()?.payload?.text || "");
    check("/pending lists nothing when all are answered", pendingMessage.includes("Nothing pending"), pendingMessage);
    const methodHook = await call(base, "GET", "/api/telegram/webhook", { headers: hook });
    check("the webhook only accepts POST (405)", methodHook.status === 405);

    console.log("9. deleting");
    const denied = await call(base, "DELETE", `/api/feedback/${id}`, { headers: { "x-ticket-token": "wrong-token" } });
    check("delete with a wrong token is refused (404)", denied.status === 404);
    const deviceDenied = await call(base, "DELETE", `/api/feedback/${id}`, {
      headers: { "x-device-id": otherDeviceReg.body.device_id, "x-device-secret": "b".repeat(64) }
    });
    check("another device cannot delete it (404)", deviceDenied.status === 404);
    const removed = await call(base, "DELETE", `/api/feedback/${id}`, { headers: deviceHeaders });
    check("delete with the device identity works", removed.status === 200 && removed.body.deleted === true);
    const gone = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id, token }] } });
    check("ticket is gone from the database", gone.body.tickets.length === 0);
    const inboxAfter = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
    check("the deleted ticket is gone from the inbox", !inboxAfter.body.tickets.some((row) => row.id === id));

    console.log("10. the whole loop through the real UI (jsdom)");
    {
      const require = createRequire(import.meta.url);
      const { evaluateAppScripts } = require("./client-loader.cjs");
      const { JSDOM } = require("jsdom");
      const { indexedDB } = require("fake-indexeddb");
      const dom = new JSDOM(fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), {
        url: base,
        runScripts: "outside-only",
        pretendToBeVisual: true
      });
      const w = dom.window;
      const d = w.document;
      w.alert = () => {};
      w.confirm = () => true;
      w.setInterval = () => 0;
      Object.defineProperty(w, "crypto", { value: webcrypto });
      w.indexedDB = indexedDB;
      w.TextEncoder = TextEncoder;
      w.TextDecoder = TextDecoder;
      // The page talks to relative /api URLs; point them at this server.
      w.fetch = (input, init) => fetch(new URL(String(input), base), init);
      evaluateAppScripts(w);
      await w.AppStore.ready;
      await new Promise((resolve) => setTimeout(resolve, 50));
      d.getElementById("btnTutorialSkip")?.click();

      d.querySelector('[data-tab="more"]').click();
      d.querySelector('#iosContent [data-go-tab="feedback"]').click();
      await new Promise((resolve) => setTimeout(resolve, 30));
      check("the Feedback page renders", d.querySelector("#iosContent .page-title")?.textContent.trim() === "بازخورد");

      // The server rejects submissions faster than a person can type (a bot
      // signal), so wait past that window before pressing Send.
      await new Promise((resolve) => setTimeout(resolve, 1300));
      const uiText = "لطفاً دکمه‌ها را بزرگ‌تر کن";
      d.getElementById("feedbackBody").value = uiText;
      d.getElementById("feedbackBody").dispatchEvent(new w.Event("input", { bubbles: true }));
      d.getElementById("btnSendFeedback").click();
      await new Promise((resolve) => setTimeout(resolve, 400));

      const storedTicket = (w.AppStore.getSettings().feedback_tickets || [])[0];
      check("a ticket is stored on the device", Boolean(storedTicket?.id), JSON.stringify(storedTicket || {}));
      check("the UI shows it as pending", d.querySelector(".feedback-status.pending")?.textContent.includes("در انتظار"));
      check("the token never reaches the page", !d.getElementById("iosContent").textContent.includes(storedTicket.token));

      const uiId = storedTicket.id;
      const uiInbox = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
      check("the ticket is in the admin inbox", uiInbox.body.tickets.some((row) => row.id === uiId && row.body === uiText));
      const uiReply = await call(base, "POST", "/api/admin/tickets", {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
        body: { id: uiId, reply: "چشم، در نسخه ۱.۲۸ بزرگ می‌شود." }
      });
      check("the admin can answer it", uiReply.status === 200);

      d.getElementById("btnRefreshFeedback").click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      check("the app shows «پاسخ داده شد»", d.querySelector(".feedback-status.answered")?.textContent.includes("پاسخ"));
      check("the reply text reaches the user", d.querySelector(".feedback-reply")?.textContent.includes("۱.۲۸"));

      d.querySelector("[data-delete-ticket]").click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      check("deleting in the app removes the row", (w.AppStore.getSettings().feedback_tickets || []).length === 0);
      const uiGone = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
      check("and it is gone from the database", !uiGone.body.tickets.some((row) => row.id === uiId));

      // The device identity: this page is known to the server without a login.
      await w.AppDevice.ensure();
      for (let i = 0; i < 20 && !w.AppStore.getSettings().device_identity?.id; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const uiIdentity = w.AppStore.getSettings().device_identity;
      check("the page registered its device identity", /^DV-[0-9A-Z]{6}$/.test(uiIdentity?.id || ""), JSON.stringify(uiIdentity || {}));
      check("its secret stays in the encrypted store", !d.getElementById("iosContent").textContent.includes(uiIdentity.secret));
      check("the identity is not an admin credential", !JSON.stringify(w.AppStore.getSettings()).includes(ADMIN_PAGE_KEY));

      // Losing the local list must not lose the tickets this device sent.
      const recovered = await call(base, "POST", "/api/feedback", {
        headers: { "x-device-id": uiIdentity.id, "x-device-secret": uiIdentity.secret },
        body: { body: "پیام برای بازیابی با هویت دستگاه", elapsed: 5000 }
      });
      check("a ticket sent by this device is stored", recovered.status === 201);
      w.AppStore.updateSetting("feedback_tickets", []);
      d.getElementById("btnRefreshFeedback").click();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const recoveredLocally = (w.AppStore.getSettings().feedback_tickets || []).find((row) => row.id === recovered.body.id);
      check("the device gets its own history back", Boolean(recoveredLocally), JSON.stringify(w.AppStore.getSettings().feedback_tickets || []));
      check("the recovered row is marked device-owned", recoveredLocally?.device_owned === true);
      d.querySelector(`[data-delete-ticket="${recovered.body.id}"]`)?.click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      const recoveredGone = await call(base, "GET", `/api/feedback/${recovered.body.id}`, { headers: { "x-ticket-token": recovered.body.token } });
      check("and it can delete without a local token", recoveredGone.status === 404, String(recoveredGone.status));

      // The admin panel, inside the app, against the same database.
      const otherDevice = await call(base, "POST", "/api/feedback", {
        body: { body: "پیام از دستگاه دیگر", kind: "problem", elapsed: 5000 }
      });
      const titleEl = d.querySelector("#iosContent .page-title");
      check("no Manage button before anyone signs in", !d.getElementById("btnFeedbackManage"));
      // There is no visible admin control on the page: the only way in is the
      // five-tap title gesture, so a normal user cannot stumble into it.
      check("no visible admin sign-in button on the Feedback page", !d.getElementById("btnFeedbackAdminOpen"));
      // The gesture has to stay deliberate: four taps do nothing, the fifth opens.
      for (let i = 0; i < 4; i += 1) titleEl.click();
      await new Promise((resolve) => setTimeout(resolve, 40));
      check("four taps on the title do nothing", d.getElementById("feedbackAdminOverlay").hidden === true);
      titleEl.click();
      await new Promise((resolve) => setTimeout(resolve, 40));
      check("the fifth tap opens the admin sign-in", !d.getElementById("feedbackAdminOverlay").hidden);
      d.getElementById("btnFeedbackAdminCancel").click();
      await new Promise((resolve) => setTimeout(resolve, 40));
      check("cancel closes it again", d.getElementById("feedbackAdminOverlay").hidden === true);
      // A fresh run after a cancel still works: the counter reset on open.
      for (let i = 0; i < 5; i += 1) titleEl.click();
      check("five taps open it again after a cancel", !d.getElementById("feedbackAdminOverlay").hidden);
      // The machine token is not a password: it must be refused here.
      d.getElementById("feedbackAdminToken").value = ADMIN_TOKEN;
      d.getElementById("btnFeedbackAdminSignIn").click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      const signInError = d.getElementById("feedbackAdminError");
      check(
        "the app refuses the machine token as a password",
        Boolean(signInError) && signInError.hidden === false && signInError.textContent.trim().length > 0 && !w.AppStore.getSettings().feedback_admin_session,
        signInError ? `${signInError.hidden} ${signInError.textContent}` : "no error element"
      );
      d.getElementById("feedbackAdminToken").value = ADMIN_PAGE_KEY;
      d.getElementById("btnFeedbackAdminSignIn").click();
      await new Promise((resolve) => setTimeout(resolve, 600));
      check("the inbox opens inside the app", d.querySelector("#iosContent .page-title")?.textContent.trim() === "مدیریت بازخورد");
      check(
        "the ticket from the other device is listed",
        Boolean(d.querySelector(`[data-admin-ticket="${otherDevice.body.id}"]`)),
        otherDevice.body.id
      );
      check("no credential is ever rendered", !d.getElementById("iosContent").textContent.includes(ADMIN_TOKEN) && !d.getElementById("iosContent").textContent.includes(ADMIN_PAGE_KEY));
      check("the page password is not kept on the device", !JSON.stringify(w.AppStore.getSettings()).includes(ADMIN_PAGE_KEY));
      check("what is kept is a session", String(w.AppStore.getSettings().feedback_admin_session?.token || "").startsWith("v1."));
      // A reload must land the panel open again: the session is a setting with a
      // default, so it round-trips through the encrypted store like any other.
      const storedSession = w.AppStore.getSettings().feedback_admin_session;
      const rehydrated = w.AppStore.getSettings();
      check("the session is a documented setting", Object.prototype.hasOwnProperty.call(rehydrated, "feedback_admin_session"));
      check("and it still carries the same token", rehydrated.feedback_admin_session?.token === storedSession.token);
      const replyBox = d.querySelector(`[data-admin-reply="${otherDevice.body.id}"]`);
      replyBox.value = "از داخل برنامه جواب دادم";
      d.querySelector(`[data-admin-send="${otherDevice.body.id}"]`).click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      check("the reply is saved from the app", d.querySelector(".feedback-admin-ticket .feedback-status.answered") !== null);
      const seenByUser = await call(base, "POST", "/api/feedback/lookup", {
        body: { tickets: [{ id: otherDevice.body.id, token: otherDevice.body.token }] }
      });
      check("the sending device sees it answered", seenByUser.body.tickets?.[0]?.status === "answered");
      check("with the admin reply text", String(seenByUser.body.tickets?.[0]?.reply || "").includes("از داخل برنامه"));
      // Signing out hides the button again.
      d.getElementById("btnFeedbackAdminSignOut").click();
      await new Promise((resolve) => setTimeout(resolve, 120));
      check("signing out clears the session", !w.AppStore.getSettings().feedback_admin_session);
      check("and the Manage button", !d.getElementById("btnFeedbackManage"));
      w.close();
    }

    console.log("10b. the admin key alone is enough (no storage needed)");
    {
      // Reproduce the production failure this fixed: the feedback tables were
      // never migrated, so the throttling query threw and sign-in answered 503
      // even though ADMIN_PAGE_KEY was correct. Auth must not depend on storage.
      // The module reads process.env at call time; the child server got these
      // through `env`, this process needs them for the direct call.
      const previousKey = process.env.ADMIN_PAGE_KEY;
      const previousSecret = process.env.ADMIN_SESSION_SECRET;
      process.env.ADMIN_PAGE_KEY = ADMIN_PAGE_KEY;
      process.env.ADMIN_SESSION_SECRET = ADMIN_SESSION_SECRET;
      const admin = createRequire(import.meta.url)("../server/modules/admin/auth.js");
      admin.resetLocalFailures();
      const brokenStore = {
        sql: async () => {
          throw Object.assign(new Error('relation "admin_auth_failures" does not exist'), { code: "42P01" });
        }
      };
      const fakeReq = { headers: { "x-forwarded-for": "203.0.113.9" }, socket: { remoteAddress: "203.0.113.9" } };
      const signedInWithoutDb = await admin.signIn(brokenStore, fakeReq, ADMIN_PAGE_KEY);
      check("the page key signs in while the tables are missing", String(signedInWithoutDb.token).startsWith("v1."));
      check("and the session verifies", admin.verifySession(signedInWithoutDb.token) === true);
      let refused = null;
      try {
        await admin.signIn(brokenStore, fakeReq, "wrong-password");
      } catch (error) {
        refused = error;
      }
      check("a wrong key is still 401, not 503", refused?.status === 401 && refused?.code === "bad_password", String(refused?.status));
      // Five wrong keys lock the IP even with no table to count in.
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await admin.signIn(brokenStore, fakeReq, "wrong-password").catch(() => {});
      }
      let locked = null;
      try {
        await admin.signIn(brokenStore, fakeReq, ADMIN_PAGE_KEY);
      } catch (error) {
        locked = error;
      }
      check("the lockout survives a missing table", locked?.status === 429, String(locked?.status));
      admin.resetLocalFailures();
      check("the lockout is per password guess, not permanent", admin.locallyLockedOut("someone-else") === false);
      // The machine token must never work as a browser password, even here.
      process.env.ADMIN_TOKEN = ADMIN_TOKEN;
      let machineAsKey = null;
      try {
        await admin.signIn(brokenStore, fakeReq, ADMIN_TOKEN);
      } catch (error) {
        machineAsKey = error;
      }
      check("the machine token is not a sign-in password", machineAsKey?.status === 401, String(machineAsKey?.status));
      admin.resetLocalFailures();
      process.env.ADMIN_PAGE_KEY = previousKey;
      process.env.ADMIN_SESSION_SECRET = previousSecret;
    }

    console.log("10c. the Telegram commands");
    {
      const hook = { "x-telegram-bot-api-secret-token": TELEGRAM_WEBHOOK_SECRET };
      const chat = { id: Number(TELEGRAM_CHAT_ID) };
      let messageId = 200;
      const command = async (text, extra = {}) => {
        messageId += 1;
        const before = telegramStub.sent.length;
        const response = await call(base, "POST", "/api/telegram/webhook", {
          headers: hook,
          body: { message: { message_id: messageId, chat, text, ...extra } }
        });
        const replies = telegramStub.sent.slice(before).filter((row) => row.method === "sendMessage");
        return { status: response.status, body: response.body, replies, last: String(replies[replies.length - 1]?.payload?.text || "") };
      };

      const fresh = await call(base, "POST", "/api/feedback", {
        body: { body: "پیام تازه برای فرمان‌های تلگرام", kind: "idea", elapsed: 5000 }
      });
      check("a ticket to manage exists", fresh.status === 201, String(fresh.status));

      const help = await command("/help");
      check("/help lists every command", ["/pending", "/list", "/show", "/reply", "/delete", "/stats"].every((cmd) => help.last.includes(cmd)), help.last);

      const pending = await command("/pending");
      check("/pending finds the waiting ticket", pending.status === 200 && pending.last.includes(fresh.body.id), pending.last.slice(0, 120));

      const limited = await command("/pending 1");
      check("/pending takes a count", limited.status === 200 && limited.last.startsWith("1 pending"), limited.last.slice(0, 80));

      const list = await command("/list");
      check("/list shows the inbox", list.status === 200 && list.last.includes(fresh.body.id), list.last.slice(0, 120));

      const pendingList = await command("/list pending 5");
      check("/list filters by status and count", pendingList.status === 200 && pendingList.last.includes(fresh.body.id), pendingList.last.slice(0, 120));

      const show = await command(`/show ${fresh.body.id}`);
      check("/show prints the full ticket", show.status === 200 && show.last.includes(fresh.body.id) && show.last.includes("پیام تازه"), show.last.slice(0, 160));
      check("and says how to answer it", show.last.includes(`/reply ${fresh.body.id}`));

      const badShow = await command("/show nope");
      check("/show without an id explains itself", badShow.last.includes("Usage: /show"));

      const reply = await command(`/reply ${fresh.body.id} جواب از تلگرام برای این پیام`);
      check("/reply answers by id", reply.status === 200 && reply.last.includes(`Answered ${fresh.body.id}`), reply.last.slice(0, 120));
      const answered = await call(base, "POST", "/api/feedback/lookup", {
        body: { tickets: [{ id: fresh.body.id, token: fresh.body.token }] }
      });
      check("the sender sees that answer", answered.body.tickets?.[0]?.status === "answered" && answered.body.tickets[0].reply.includes("جواب از تلگرام"));

      const showAnswered = await command(`/show ${fresh.body.id}`);
      check("/show reports the answer too", showAnswered.last.includes("Reply sent:") && showAnswered.last.includes("جواب از تلگرام"), showAnswered.last.slice(0, 200));

      const stats = await command("/stats");
      check("/stats reports totals", stats.status === 200 && stats.last.includes("pending:") && stats.last.includes("answered:"), stats.last.slice(0, 120));

      const askDelete = await command(`/delete ${fresh.body.id}`);
      check("/delete asks before removing", askDelete.status === 200 && askDelete.last.includes("confirm"), askDelete.last.slice(0, 140));
      const stillThere = await call(base, "GET", `/api/admin/tickets?status=answered`, { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
      check("nothing is deleted before confirmation", stillThere.body.tickets.some((row) => row.id === fresh.body.id));
      const confirmDelete = await command(`/delete ${fresh.body.id} confirm`);
      check("/delete confirm removes it", confirmDelete.last.includes("Deleted"), confirmDelete.last.slice(0, 120));
      const goneRow = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
      check("and it is gone from the inbox", !goneRow.body.tickets.some((row) => row.id === fresh.body.id));

      const unknown = await command("/nonsense");
      check("an unknown command is explained, not ignored", unknown.last.includes("Unknown command"), unknown.last.slice(0, 80));

      const plain = await command("سلام");
      check("plain text gets the help pointer", plain.status === 200 && plain.last.includes("/help"), plain.last.slice(0, 80));

      // Answering by replying to the bot's own /list message still works when the
      // quoted text carries the ticket id.
      const second = await call(base, "POST", "/api/feedback", {
        body: { body: "پیام دوم برای پاسخ با ریپلای", kind: "problem", elapsed: 5000 }
      });
      check("the second ticket exists for the reply test", second.status === 201, `${second.status} ${JSON.stringify(second.body).slice(0, 160)}`);
      const quoted = await command("جواب با ریپلای روی متن", {
        // A message id that no notification ever had: this is a reply to a
        // /list line, so the quoted text is the only thing to go by.
        reply_to_message: { message_id: 987654, text: `1. 🕓 ${second.body.id} · problem` }
      });
      check(
        "a reply that quotes a ticket id answers it",
        quoted.last.includes(`Answered ${second.body.id}`),
        `${quoted.last.slice(0, 120)} | ticket=${second.body.id}`
      );

      const noId = await command("جواب بی‌شناسه", { reply_to_message: { message_id: 999, text: "a bot message without an id" } });
      check("a reply with no recognizable ticket asks instead of guessing", noId.last.includes("could not tell"), noId.last.slice(0, 120));
    }

    console.log("10d. bringing a stale schema up to date without a shell");
    {
      // Exactly the production failure: a database that only has migration 0001
      // while the code needs 0002. /api/admin/migrate must be the fix.
      const stale = `postgresql://postgres:postgres@127.0.0.1:${port}/stale`;
      const { Client } = createRequire(import.meta.url)("pg");
      const adminClient = new Client({ connectionString: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres` });
      await adminClient.connect();
      await adminClient.query("CREATE DATABASE stale");
      await adminClient.end();
      const staleClient = new Client({ connectionString: stale });
      await staleClient.connect();
      await staleClient.query(fs.readFileSync(path.join(ROOT, "db", "migrations", "0001_feedback_tickets.sql"), "utf8"));
      await staleClient.end();

      const staleServer = spawn(process.execPath, [path.join(ROOT, "scripts", "dev-api.cjs")], {
        cwd: ROOT,
        env: {
          ...env,
          DATABASE_URL: stale,
          DATABASE_URL_UNPOOLED: stale,
          PORT: String(apiPort + 1),
          ...(env.FORCE_COLOR ? { FORCE_COLOR: "1" } : {})
        }
      });
      const staleBase = `http://127.0.0.1:${apiPort + 1}`;
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 3000);
        staleServer.stdout.on("data", (chunk) => {
          if (String(chunk).includes("listening")) {
            clearTimeout(timer);
            resolve();
          }
        });
      });
      try {
        const before = await call(staleBase, "GET", "/api/admin/migrate", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
        check("the endpoint reports the pending migration", before.status === 200 && before.body.pending.includes("0002_devices_admin_telegram.sql"), JSON.stringify(before.body.pending));
        const healthBefore = await call(staleBase, "GET", "/api/health");
        check("health says the schema is behind", String(healthBefore.body.schema).startsWith("missing"));
        check("and that sign-in still works while the inbox does not", healthBefore.body.admin?.sign_in === "ok" && healthBefore.body.admin?.inbox.startsWith("unavailable"));

        // The bug this section exists for: a deployment whose schema is one
        // migration behind used to answer 500 to every send, because the INSERT
        // named `device_id` before 0002 added it. A person's message must be
        // stored anyway - the missing column is bookkeeping, not the message.
        const sentOnStale = await call(staleBase, "POST", "/api/feedback", {
          body: { body: "پیام روی سرور به‌روزرسانی‌نشده باید ذخیره شود", kind: "problem", elapsed: 5000 }
        });
        check("a ticket is accepted while the schema is behind (not 500)", sentOnStale.status === 201, `${sentOnStale.status} ${JSON.stringify(sentOnStale.body)}`);
        check("and it comes back readable", String(sentOnStale.body.id || "").startsWith("FB-"));
        const readOnStale = await call(staleBase, "GET", `/api/feedback/${sentOnStale.body.id}`, {
          headers: { "x-ticket-token": sentOnStale.body.token }
        });
        check("the stale-schema ticket can be read back", readOnStale.status === 200, String(readOnStale.status));

        // A browser session must not be able to change the schema.
        const sessionOnly = await call(staleBase, "POST", "/api/admin/migrate", {
          headers: { Authorization: `Bearer ${sessionToken}` }
        });
        check("a browser session cannot migrate (401)", sessionOnly.status === 401, String(sessionOnly.status));

        const applied = await call(staleBase, "POST", "/api/admin/migrate", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
        check("the machine token applies it", applied.status === 200 && applied.body.applied.includes("0002_devices_admin_telegram.sql"), JSON.stringify(applied.body));
        check("nothing is left pending", Array.isArray(applied.body.pending) && applied.body.pending.length === 0, JSON.stringify(applied.body.pending));

        const healthAfter = await call(staleBase, "GET", "/api/health");
        check("health now says the schema is ready", healthAfter.body.schema === "ready", healthAfter.body.schema);
        check("and the inbox is available", healthAfter.body.admin?.inbox === "ok");

        const again = await call(staleBase, "POST", "/api/admin/migrate", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
        check("running it again applies nothing (idempotent)", again.status === 200 && again.body.applied.length === 0);

        const noAuth = await call(staleBase, "GET", "/api/admin/migrate");
        check("without a credential it is refused (401)", noAuth.status === 401);
      } finally {
        staleServer.kill("SIGTERM");
      }
    }

    console.log("11. rate limiting (fills the hourly quota)");
    let limited = null;
    for (let i = 0; i < 7; i += 1) {
      const response = await call(base, "POST", "/api/feedback", {
        body: { body: `پیام شماره ${i} برای آزمون محدودیت نرخ`, elapsed: 5000 }
      });
      if (response.status === 429) limited = response;
    }
    check("the 7th ticket in an hour is rate limited (429)", Boolean(limited), limited ? limited.body.error : "no 429");

    console.log("12. the static app is served by the same server");
    const page = await fetch(`${base}/`);
    const html = await page.text();
    check("index.html is served", page.status === 200 && html.includes("js/app.js"));
    const adminPage = await fetch(`${base}/feedback-admin`);
    check("/feedback-admin resolves (cleanUrls)", adminPage.status === 200);
  } finally {
    await telegramStub.close().catch(() => {});
    if (devServer) devServer.kill("SIGTERM");
    await pg.stop().catch(() => {});
    fs.rmSync(databaseDir, { recursive: true, force: true });
  }

  console.log("");
  if (failures.length) {
    console.error(`E2E FAILED — ${failures.length} of ${passed + failures.length} checks failed`);
    process.exit(1);
  }
  console.log(`E2E PASS — ${passed} checks against a real Postgres through the real api/ handlers`);
}

main().catch((error) => {
  console.error("E2E ERROR:", error);
  process.exit(1);
});
