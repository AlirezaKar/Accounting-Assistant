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
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { webcrypto } from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ADMIN_TOKEN = "e2e-admin-token-0123456789abcdef";
const SALT = "e2e-salt-0123456789";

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

  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    DATABASE_URL_UNPOOLED: databaseUrl,
    ADMIN_TOKEN,
    IP_HASH_SALT: SALT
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
    check("admin token configured", health.body.admin === "configured");
    check("telegram off without vars", health.body.telegram === "off");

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

    const { id, token } = created.body;

    console.log("6. reading it back with the device token");
    const lookup = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id, token }] } });
    check("lookup 200", lookup.status === 200);
    check("lookup returns the ticket", lookup.body.tickets?.[0]?.id === id);
    check("no reply yet", lookup.body.tickets?.[0]?.reply === "");
    const wrongToken = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id, token: "wrong-token" }] } });
    check("a wrong token returns nothing", wrongToken.body.tickets.length === 0);
    const single = await call(base, "GET", `/api/feedback/${id}`, { headers: { "x-ticket-token": token } });
    check("GET /api/feedback/:id with token", single.status === 200 && single.body.body.includes("گوشی"));
    const noToken = await call(base, "GET", `/api/feedback/${id}`);
    check("GET without token is refused (401)", noToken.status === 401);

    console.log("7. the admin inbox");
    const unauth = await call(base, "GET", "/api/admin/tickets");
    check("inbox without token is refused (401)", unauth.status === 401);
    const inbox = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
    check("inbox lists the ticket", inbox.status === 200 && inbox.body.tickets.some((row) => row.id === id));
    check("pending count is 1", inbox.body.pending === 1, String(inbox.body.pending));
    check("contact is visible to the admin", inbox.body.tickets[0].contact === "user@example.com");

    const reply = await call(base, "POST", "/api/admin/tickets", {
      method: "POST",
      headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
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

    console.log("9. deleting");
    const denied = await call(base, "DELETE", `/api/feedback/${id}`, { headers: { "x-ticket-token": "wrong-token" } });
    check("delete with a wrong token is refused (404)", denied.status === 404);
    const removed = await call(base, "DELETE", `/api/feedback/${id}`, { headers: { "x-ticket-token": token } });
    check("delete with the token works", removed.status === 200 && removed.body.deleted === true);
    const gone = await call(base, "POST", "/api/feedback/lookup", { body: { tickets: [{ id, token }] } });
    check("ticket is gone from the database", gone.body.tickets.length === 0);
    const inboxAfter = await call(base, "GET", "/api/admin/tickets", { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
    check("inbox is empty again", inboxAfter.body.tickets.length === 0);

    console.log("10. the whole loop through the real UI (jsdom)");
    {
      const require = createRequire(import.meta.url);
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
      for (const file of ["i18n", "secure-storage", "store", "jalali-picker", "biometric", "app"]) {
        w.eval(fs.readFileSync(path.join(ROOT, "js", `${file}.js`), "utf8"));
      }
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

      // The admin panel, inside the app, against the same database.
      const otherDevice = await call(base, "POST", "/api/feedback", {
        body: { body: "پیام از دستگاه دیگر", kind: "problem", elapsed: 5000 }
      });
      const titleEl = d.querySelector("#iosContent .page-title");
      check("no Manage button before the token is entered", !d.getElementById("btnFeedbackManage"));
      for (let i = 0; i < 5; i += 1) titleEl.click();
      check("five taps open the admin sign-in", !d.getElementById("feedbackAdminOverlay").hidden);
      d.getElementById("feedbackAdminToken").value = ADMIN_TOKEN;
      d.getElementById("btnFeedbackAdminSignIn").click();
      await new Promise((resolve) => setTimeout(resolve, 500));
      check("the inbox opens inside the app", d.querySelector("#iosContent .page-title")?.textContent.trim() === "مدیریت بازخورد");
      check(
        "the ticket from the other device is listed",
        Boolean(d.querySelector(`[data-admin-ticket="${otherDevice.body.id}"]`)),
        otherDevice.body.id
      );
      check("the token is never rendered", !d.getElementById("iosContent").textContent.includes(ADMIN_TOKEN));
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
      check("signing out removes the token", w.AppStore.getSettings().feedback_admin_token === "");
      check("and the Manage button", !d.getElementById("btnFeedbackManage"));
      w.close();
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
