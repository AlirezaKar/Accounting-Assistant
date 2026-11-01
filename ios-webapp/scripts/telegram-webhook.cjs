#!/usr/bin/env node
"use strict";

// Registers (or removes) the Telegram webhook that lets you answer tickets by
// replying to their notification.
//
//   npm run telegram:webhook -- https://your-app.vercel.app
//   npm run telegram:webhook -- https://your-app.vercel.app --delete
//   npm run telegram:webhook -- --info
//
// Needs TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in the environment or in
// .env.local (see .env.example). The secret is registered as Telegram's
// `secret_token`, so every call the platform makes carries it in the
// x-telegram-bot-api-secret-token header and nobody else can post updates.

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

async function main() {
  const args = process.argv.slice(2);
  const token = String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const secret = String(process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
  if (!token) {
    console.error("✗ TELEGRAM_BOT_TOKEN is missing (set it in the shell or .env.local).");
    process.exitCode = 1;
    return;
  }
  const api = (method, payload) =>
    fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    }).then((response) => response.json());

  if (args.includes("--info") || (!args.length && !args[0])) {
    const info = await api("getWebhookInfo");
    console.log(JSON.stringify(info, null, 2));
    return;
  }

  if (args.includes("--delete")) {
    const result = await api("deleteWebhook", { drop_pending_updates: false });
    console.log(result.ok ? "✓ webhook removed" : `✗ ${JSON.stringify(result)}`);
    process.exitCode = result.ok ? 0 : 1;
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

  // The command menu Telegram shows when you type "/" in the chat. Without this
  // the commands work but nobody can discover them.
  const commands = [
    { command: "pending", description: "Tickets still waiting (optionally /pending 5)" },
    { command: "list", description: "The inbox — /list, /list pending, /list answered" },
    { command: "show", description: "One ticket in full: /show FB-XXXXXX" },
    { command: "reply", description: "Answer a ticket: /reply FB-XXXXXX your answer" },
    { command: "delete", description: "Delete a ticket: /delete FB-XXXXXX" },
    { command: "stats", description: "How many are pending, answered and of each kind" },
    { command: "help", description: "What every command does" }
  ];
  const menu = await api("setMyCommands", { commands });
  console.log(menu.ok ? `✓ ${commands.length} commands registered with the bot menu` : `· command menu not set: ${JSON.stringify(menu)}`);
  console.log("  Send /help to your bot in the admin chat to check it.");
}

main().catch((error) => {
  console.error("✗", error.message);
  process.exitCode = 1;
});
