"use strict";

// POST /api/telegram/webhook — manage the feedback inbox from the Telegram chat.
//
// Telegram is told a `secret_token` when the webhook is registered and echoes it
// in the `x-telegram-bot-api-secret-token` header; anything else is rejected, so
// the endpoint cannot be used to inject replies. Only the configured admin chat
// is served (TELEGRAM_CHAT_ID); every other chat is ignored silently.
//
// Commands (also listed by /help):
//   • reply to a ticket notification     → that ticket is answered with the text
//   • /reply FB-XXXXXX your answer       → answer by id
//   • /pending [n]                       → the oldest n tickets still waiting
//   • /list [pending|answered|n]         → the inbox, newest first
//   • /show FB-XXXXXX                    → one ticket in full, with its reply
//   • /delete FB-XXXXXX                  → remove a ticket (asks to confirm)
//   • /stats                             → totals per kind and status
//   • /help                              → this list
//
// Answering from the panel and from Telegram always go through the same
// answerTicket(), so a ticket cannot end up half-answered. Every command is
// defensive: a missing table (a deployment that was never migrated) answers
// with what to run instead of throwing at Telegram, which would retry forever.

const { sendJson, sendError, ApiError, readJsonBody, secretsMatch } = require("../../server/shared/http");
const tickets = require("../../server/modules/support/tickets");
const { sendTelegramText, excerpt, telegramConfigured } = require("../../server/modules/notifications/telegram");

const TICKET_RE = /\bFB-[0-9A-Z]{6}\b/;
const TICKET_G = /\bFB-[0-9A-Z]{6}\b/g;

// /delete deletes only after the same id is confirmed within this window, so a
// mistyped id cannot destroy a ticket.
const CONFIRM_TTL_MS = 10 * 60_000;
const pendingDeletes = new Map(); // id → expiry timestamp

const HELP_TEXT = [
  "Feedback inbox is wired to this chat.",
  "",
  "• Reply to a ticket notification → that answer is saved to the ticket.",
  "• /reply FB-XXXXXX your answer → answer by id.",
  "• /pending [n] → what is still waiting (default 10).",
  "• /list [pending|answered|n] → the inbox, newest first.",
  "• /show FB-XXXXXX → one ticket in full.",
  "• /delete FB-XXXXXX → remove a ticket (asks to confirm).",
  "• /stats → totals per kind and status."
].join("\n");

function secretMatchesHeader(req) {
  const expected = String(process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
  if (!expected) return false;
  const given = String(req.headers["x-telegram-bot-api-secret-token"] || "").trim();
  return secretsMatch(given, expected);
}

function isAdminChat(chatId) {
  const expected = String(process.env.TELEGRAM_CHAT_ID || "").trim();
  return Boolean(expected) && String(chatId) === expected;
}

// A command is "/name@thebot args"; the bot suffix is only there for groups.
function parseCommand(text) {
  const match = /^\/([a-z]+)(?:@[\w_]+)?(?:\s+([\s\S]*))?$/i.exec(String(text || "").trim());
  if (!match) return null;
  return { name: match[1].toLowerCase(), args: String(match[2] || "").trim() };
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "?";
  return date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

// Storage failures must never reach Telegram as a 500: it retries those forever
// and the chat sees nothing.
async function guard(chatId, run) {
  try {
    await run();
  } catch (error) {
    const message = String(error?.message || error);
    const hint = /schema_missing|does not exist|run `npm run db:migrate`/i.test(message)
      ? "\n\nThe feedback tables are missing on the deployment: run `npm run db:migrate`."
      : "";
    await sendTelegramText(chatId, `⚠️ ${excerpt(message, 300)}${hint}`);
  }
}

async function answerById(chatId, id, text) {
  const row = await tickets.answerTicket(id, text);
  if (!row) {
    await sendTelegramText(chatId, `${id} does not exist (any more).`);
    return;
  }
  await sendTelegramText(chatId, `✅ Answered ${id}. The sender sees it the next time they open Feedback.`);
}

async function handleReply({ chatId, text, repliedMessage }) {
  const quoted = String(repliedMessage?.text || "");
  const mapped = repliedMessage?.message_id
    ? await tickets.ticketForTelegramMessage(chatId, repliedMessage.message_id)
    : null;
  // The quoted text is a whole message; take the first id in it (the test, and
  // a real /list line, can carry more than one elsewhere).
  const fromText = quoted.match(TICKET_G)?.[0] || null;
  const id = mapped || fromText;
  if (!id) {
    await sendTelegramText(chatId, "I could not tell which ticket that reply belongs to. Use /reply FB-XXXXXX your answer.");
    return;
  }
  const clean = String(text || "").trim().slice(0, 2000);
  if (clean.length < 2) {
    await sendTelegramText(chatId, `Reply text was empty; ${id} was not answered.`);
    return;
  }
  await answerById(chatId, id, clean);
}

function pendingText(rows, limit) {
  if (!rows.length) return "Nothing pending. 🎉";
  const lines = rows.map(
    (row, index) => `${index + 1}. ${row.id} · ${row.kind} · ${excerpt(row.body, 90)}\n   ${formatDate(row.created_at)}`
  );
  const head = rows.length >= limit ? `${rows.length} pending (the ${limit} oldest):` : `${rows.length} pending:`;
  return [
    head,
    "",
    lines.join("\n"),
    "",
    "Reply to a notification, or use /reply FB-XXXXXX your answer."
  ].join("\n");
}

async function handlePending(chatId, args) {
  const asked = Number(args);
  const limit = Number.isFinite(asked) && asked > 0 ? Math.min(asked, 20) : 10;
  const rows = await tickets.listPending(limit);
  await sendTelegramText(chatId, pendingText(rows, limit));
}

async function handleList(chatId, args) {
  const words = args.toLowerCase().split(/\s+/).filter(Boolean);
  const status = ["pending", "answered"].find((value) => words.includes(value)) || "";
  const asked = Number(words.find((word) => /^\d+$/.test(word)));
  const limit = Number.isFinite(asked) && asked > 0 ? Math.min(asked, 20) : 10;
  const rows = await tickets.listTickets({ status, limit });

  if (!rows.length) {
    await sendTelegramText(chatId, status ? `No ${status} tickets.` : "The inbox is empty.");
    return;
  }
  const lines = rows.map((row, index) => {
    const mark = row.status === "pending" ? "🕓" : "✅";
    return `${index + 1}. ${mark} ${row.id} · ${row.kind} · ${formatDate(row.created_at)}\n   ${excerpt(row.body, 80)}`;
  });
  const total = await tickets.pendingCount().catch(() => null);
  const header = status ? `${status} — ${rows.length} shown` : `Inbox — ${rows.length} shown`;
  const footer = total === null ? "" : `\n\n${total} pending in total. /show FB-XXXXXX for one, /delete FB-XXXXXX to remove.`;
  await sendTelegramText(chatId, `${header}:\n\n${lines.join("\n")}${footer}`);
}

async function handleShow(chatId, args) {
  const match = String(args || "").toUpperCase().match(TICKET_RE);
  if (!match) {
    await sendTelegramText(chatId, "Usage: /show FB-XXXXXX");
    return;
  }
  const row = await tickets.findTicket(match[0]);
  if (!row) {
    await sendTelegramText(chatId, `${match[0]} does not exist (any more).`);
    return;
  }
  const lines = [
    `${row.id} · ${row.kind} · ${row.status}`,
    formatDate(row.created_at),
    "",
    excerpt(row.body, 1500)
  ];
  if (row.reply) {
    lines.push("", "Reply sent:", excerpt(row.reply, 600));
    if (row.replied_at) lines.push(`Answered ${formatDate(row.replied_at)}`);
  }
  lines.push("", row.status === "pending" ? `Answer with: /reply ${row.id} your answer` : `Send another answer: /reply ${row.id} your answer`);
  await sendTelegramText(chatId, lines.join("\n"));
}

async function handleDelete(chatId, args) {
  const upper = String(args || "").toUpperCase();
  const match = upper.match(TICKET_RE);
  if (!match) {
    await sendTelegramText(chatId, "Usage: /delete FB-XXXXXX  (then /delete FB-XXXXXX again to confirm)");
    return;
  }
  const id = match[0];
  if (!/\bCONFIRM\b/.test(upper) && !pendingDeletes.has(id)) {
    pendingDeletes.set(id, Date.now() + CONFIRM_TTL_MS);
    await sendTelegramText(
      chatId,
      `Delete ${id}? This removes it from the inbox for good.\nSend /delete ${id} confirm within 10 minutes to do it.`
    );
    return;
  }
  pendingDeletes.delete(id);
  const removed = await tickets.deleteTicket(id);
  await sendTelegramText(chatId, removed ? `🗑 Deleted ${id}.` : `${id} does not exist (any more).`);
}

async function handleStats(chatId) {
  const rows = await tickets.listTickets({ limit: 100 });
  const byKind = {};
  const byStatus = { pending: 0, answered: 0 };
  for (const row of rows) {
    byKind[row.kind || "?"] = (byKind[row.kind || "?"] || 0) + 1;
    if (byStatus[row.status] !== undefined) byStatus[row.status] += 1;
  }
  const pending = await tickets.pendingCount();
  const kindLine = Object.entries(byKind)
    .map(([kind, count]) => `· ${kind}: ${count}`)
    .join("\n") || "· nothing yet";
  await sendTelegramText(
    chatId,
    [
      "Feedback stats",
      "",
      `pending: ${pending}`,
      `answered: ${byStatus.answered}`,
      `last ${rows.length} tickets:`,
      kindLine
    ].join("\n")
  );
}

async function route(chatId, text, repliedMessage) {
  const command = parseCommand(text);

  // A reply to a notification — or to any bot message that quotes a ticket id
  // (a /list line, a /pending line) — is an answer, even if the text looks like
  // a command: `/pending` typed as the answer is still the answer.
  if (repliedMessage) {
    const mapped = await tickets.ticketForTelegramMessage(chatId, repliedMessage.message_id).catch(() => null);
    const quotedHasId = TICKET_RE.test(String(repliedMessage.text || ""));
    if (mapped || quotedHasId) {
      await handleReply({ chatId, text, repliedMessage });
      return;
    }
    if (!parseCommand(text)) {
      await sendTelegramText(
        chatId,
        `I could not tell which ticket that reply belongs to — quote a list line that carries its id, or use /reply FB-XXXXXX your answer.`
      );
      return;
    }
  }

  if (!command) {
    await sendTelegramText(chatId, "I did not understand that. Send /help for the list of commands.");
    return;
  }

  switch (command.name) {
    case "start":
    case "help":
      await sendTelegramText(chatId, HELP_TEXT);
      return;
    case "reply": {
      const match = command.args.match(/^(FB-[0-9A-Z]{6})\s+([\s\S]+)$/i);
      if (!match) {
        await sendTelegramText(chatId, "Usage: /reply FB-XXXXXX your answer");
        return;
      }
      await answerById(chatId, match[1].toUpperCase(), match[2].trim().slice(0, 2000));
      return;
    }
    case "pending":
      await handlePending(chatId, command.args);
      return;
    case "list":
    case "inbox":
    case "feedback":
      await handleList(chatId, command.args);
      return;
    case "show":
    case "view":
      await handleShow(chatId, command.args);
      return;
    case "delete":
    case "remove":
      await handleDelete(chatId, command.args);
      return;
    case "stats":
      await handleStats(chatId);
      return;
    default:
      await sendTelegramText(chatId, `Unknown command /${command.name}. Send /help for the list.`);
  }
}

async function handleUpdate(chatId, message) {
  const text = String(message.text || "").trim();
  const command = parseCommand(text);
  if (command?.name === "help" || command?.name === "start") {
    await sendTelegramText(chatId, HELP_TEXT);
    return;
  }
  await guard(chatId, () => route(chatId, text, message.reply_to_message || null));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendError(res, new ApiError(405, "method_not_allowed", "Use POST."));
    return;
  }
  try {
    if (!secretMatchesHeader(req)) throw new ApiError(401, "unauthorized", "Webhook secret is wrong.");
    if (!telegramConfigured()) throw new ApiError(503, "telegram_not_configured", "Telegram is not configured.");

    const update = await readJsonBody(req, 32 * 1024);
    const message = update.message || update.channel_post || null;
    // Always answer 200 after auth: Telegram retries anything else forever.
    if (!message) {
      sendJson(res, 200, { ok: true, ignored: true });
      return;
    }
    const chatId = message.chat?.id;
    if (!isAdminChat(chatId)) {
      sendJson(res, 200, { ok: true, ignored: "chat" });
      return;
    }

    await handleUpdate(chatId, message);
    sendJson(res, 200, { ok: true });
  } catch (error) {
    sendError(res, error);
  }
};

// The command surface is exported for the end-to-end test and for the docs.
module.exports.HELP_TEXT = HELP_TEXT;
module.exports.parseCommand = parseCommand;
module.exports.pendingText = pendingText;
