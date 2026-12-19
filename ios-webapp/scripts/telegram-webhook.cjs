#!/usr/bin/env node
"use strict";

// Registers (or removes) the Telegram webhook that lets you answer tickets by
// replying to their notification.
//
//   npm run telegram:webhook -- https://your-app.vercel.app
//   npm run telegram:webhook -- --check          # what Telegram actually has
//   npm run telegram:webhook -- --info            # raw getWebhookInfo
//   npm run telegram:webhook -- --commands        # re-register the menu only
//   npm run telegram:webhook -- https://your-app.vercel.app --delete
//
// Needs TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in the environment or in
// .env.local (see .env.example). The secret is registered as Telegram's
// `secret_token`, so every call the platform makes carries it in the
// x-telegram-bot-api-secret-token header and nobody else can post updates.
//
// `--check` is read-only and needs only the token, so it is the safe way to
// confirm what is live on a deployment you cannot edit.

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    const [, key, raw] = match;
    if (process.env[key]) continue;
    process.env[key] = raw.replace(/^["']|["']$/g, "");
  }
}

loadEnvFile(path.join(ROOT, ".env.local"));
loadEnvFile(path.join(ROOT, ".env"));

async function registerMenu(api) {
  // The command menu Telegram shows when you type "/" in the chat. Without this
  // the commands work but nobody can discover them. Persian is registered for
  // the private chat because that is where the owner reads them; English stays
  // as the default for every other scope.
  const commandsEn = [
    { command: "pending", description: "Tickets still waiting (optionally /pending 5)" },
    { command: "list", description: "The inbox — /list, /list pending, /list answered" },
    { command: "show", description: "One ticket in full: /show FB-XXXXXX" },
    { command: "reply", description: "Answer a ticket: /reply FB-XXXXXX your answer" },
    { command: "delete", description: "Delete a ticket: /delete FB-XXXXXX" },
    { command: "stats", description: "How many are pending, answered and of each kind" },
    { command: "help", description: "What every command does" }
  ];
  const commandsFa = [
    { command: "pending", description: "پیام‌های در انتظار (مثلاً /pending 5)" },
    { command: "list", description: "صندوق پیام‌ها: /list ، /list pending ، /list answered" },
    { command: "show", description: "یک پیام کامل: /show FB-XXXXXX" },
    { command: "reply", description: "پاسخ به پیام: /reply FB-XXXXXX متن پاسخ" },
    { command: "delete", description: "حذف یک پیام: /delete FB-XXXXXX" },
    { command: "stats", description: "تعداد در انتظار، پاسخ‌داده‌شده و هر دسته" },
    { command: "help", description: "راهنمای همه فرمان‌ها" }
  ];
  // Text descriptions are capped by Telegram at 256 bytes; a Persian string is
  // two bytes per character, so trim rather than let the call fail.
  const fit = (list) =>
    list.map((item) => ({
      command: item.command,
      description: Buffer.byteLength(item.description, "utf8") > 256
        ? item.description.slice(0, 120)
        : item.description
    }));
  // Both the default scope and the private-chat scope: a client that asks for
  // its own scope gets that, and one that does not falls back to the default.
  const scopes = [
    { kind: "default" },
    { kind: "all_private_chats" }
  ];
  let menuOk = 0;
  for (const scope of scopes) {
    const fa = scope.kind === "all_private_chats";
    const result = await api("setMyCommands", { commands: fit(fa ? commandsFa : commandsEn), scope });
    if (result.ok) {
      menuOk += 1;
    } else {
      console.log(`· command menu for ${scope.kind} not set: ${JSON.stringify(result)}`);
    }
  }
  console.log(menuOk ? `✓ ${commandsEn.length} commands registered in ${menuOk} scope(s)` : "· command menu not set");
}

async function main() {
  const args = process.argv.slice(2);
  const token = String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const secret = String(process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
  if (!token) {
    console.error("✗ TELEGRAM_BOT_TOKEN is missing (set it in the shell or .env.local).");
    process.exitCode = 1;
    return;
  }
  // Same override the runtime uses (server/modules/notifications/telegram.js), so a mock or a local
  // Bot API server can be pointed at in tests.
  const apiBase = String(process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, "");
  const api = (method, payload) =>
    fetch(`${apiBase}/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    }).then((response) => response.json());

  if (args.includes("--info") || (!args.length && !args[0])) {
    const info = await api("getWebhookInfo");
    console.log(JSON.stringify(info, null, 2));
    return;
  }

  // Read-only diagnosis: says whether Telegram is actually pointing at the
  // deployment and whether anything is failing delivery. Only the bot token is
  // needed, so this works from a machine that has no ADMIN_* secrets.
  if (args.includes("--check")) {
    const info = await api("getWebhookInfo");
    if (!info.ok) {
      console.error(`✗ getWebhookInfo failed: ${JSON.stringify(info)}`);
      process.exitCode = 1;
      return;
    }
    const hook = info.result || {};
    const url = String(hook.url || "");
    const problems = [];
    if (!url) problems.push("no webhook is set — the bot receives nothing");
    if (url && !hook.has_custom_certificate && !url.startsWith("https://")) problems.push("the webhook URL is not https");
    if (hook.last_error_message) {
      const ago = hook.last_error_date ? Math.round((Date.now() / 1000) - hook.last_error_date) : null;
      problems.push(`last delivery failed${ago === null ? "" : ` ${ago}s ago`}: ${hook.last_error_message}`);
    }
    if ((hook.pending_update_count || 0) > 0) problems.push(`${hook.pending_update_count} update(s) queued — the endpoint may be failing`);
    console.log("webhook url      :", url || "(none)");
    console.log("pending updates  :", hook.pending_update_count ?? 0);
    console.log("last error       :", hook.last_error_message || "none");
    console.log("max connections  :", hook.max_connections ?? "default");
    for (const kind of ["default", "all_private_chats"]) {
      const res = await api("getMyCommands", { scope: { kind } });
      const list = res.ok ? (res.result || []) : [];
      console.log(`menu [${kind}]`.padEnd(17) + ":", list.length ? list.map((c) => "/" + c.command).join(" ") : "(not set)");
    }
    if (problems.length) {
      console.log("\n✗ problems:");
      for (const line of problems) console.log("  • " + line);
      process.exitCode = 1;
    } else {
      console.log("\n✓ the webhook is live and the last delivery succeeded.");
    }
    return;
  }

  if (args.includes("--delete")) {
    const result = await api("deleteWebhook", { drop_pending_updates: false });
    console.log(result.ok ? "✓ webhook removed" : `✗ ${JSON.stringify(result)}`);
    process.exitCode = result.ok ? 0 : 1;
    return;
  }

  // Re-register just the "/" menu: no URL and no webhook secret needed, which
  // makes it safe to run after editing the command list.
  if (args.includes("--commands")) {
    await registerMenu(api);
    return;
  }

  const base = (args.find((arg) => /^https?:\/\//.test(arg)) || "").replace(/\/+$/, "");
  if (!base) {
    console.error("✗ Give the deployment URL, e.g. npm run telegram:webhook -- https://app.example.com");
    process.exitCode = 1;
    return;
  }
  if (secret.length < 16) {
    console.error("✗ TELEGRAM_WEBHOOK_SECRET must be at least 16 characters (openssl rand -hex 24).");
    process.exitCode = 1;
    return;
  }
  const url = `${base}/api/telegram/webhook`;
  const result = await api("setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message", "channel_post"]
  });
  if (!result.ok) {
    console.error(`✗ ${JSON.stringify(result)}`);
    process.exitCode = 1;
    return;
  }
  console.log(`✓ webhook set to ${url}`);
  await registerMenu(api);
  console.log("  Send /help to your bot in the admin chat to check it.");
}

main().catch((error) => {
  console.error("✗", error.message);
  process.exitCode = 1;
});
