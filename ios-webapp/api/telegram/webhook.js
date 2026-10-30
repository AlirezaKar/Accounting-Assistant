"use strict";

// POST /api/telegram/webhook — answer tickets from the Telegram chat itself.
//
// Telegram is told a `secret_token` when the webhook is registered and echoes it
// in the `x-telegram-bot-api-secret-token` header; anything else is rejected, so
// the endpoint cannot be used to inject replies.
//
// Supported messages (in the admin chat only):
//   • reply to a ticket notification  → saved as that ticket's reply
//   • /reply FB-XXXXXX text           → saved as that ticket's reply
//   • /pending                        → the oldest tickets still waiting
//   • /help                           → the short list above
//
// Answering from the panel and from Telegram always go through the same
// answerTicket(), so a ticket cannot end up half-answered.

const { sendJson, sendError, ApiError, readJsonBody, secretsMatch } = require("../_lib/http");
const tickets = require("../_lib/tickets");
const { sendTelegramText, excerpt, telegramConfigured } = require("../_lib/notify");

const TICKET_RE = /\bFB-[0-9A-Z]{6}\b/;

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

async function handleReply({ chatId, text, repliedMessage }) {
  const mapped = repliedMessage ? await tickets.ticketForTelegramMessage(chatId, repliedMessage.message_id) : null;
  const fromText = TICKET_RE.test(String(repliedMessage?.text || "")) ? String(repliedMessage.text).match(TICKET_RE)[0] : null;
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
  const row = await tickets.answerTicket(id, clean);
  if (!row) {
    await sendTelegramText(chatId, `${id} does not exist (any more).`);
    return;
  }
  await sendTelegramText(chatId, `✅ Answered ${id}. The sender sees it the next time they open Feedback.`);
}

async function handlePending(chatId) {
  const rows = await tickets.listPending(10);
  if (!rows.length) {
    await sendTelegramText(chatId, "Nothing pending. 🎉");
    return;
  }
  const lines = rows.map((row) => `${row.id} · ${row.kind} · ${excerpt(row.body, 90)}`);
  await sendTelegramText(chatId, `${rows.length} pending:\n\n${lines.join("\n")}\n\nReply to a notification, or use /reply FB-XXXXXX your answer.`);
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

    const text = String(message.text || "").trim();
    if (message.reply_to_message) {
      await handleReply({ chatId, text, repliedMessage: message.reply_to_message });
    } else if (/^\/pending\b/.test(text)) {
      await handlePending(chatId);
    } else if (/^\/reply\b/i.test(text)) {
      const match = text.slice("/reply".length).trim().match(/^(FB-[0-9A-Z]{6})\s+([\s\S]+)$/);
      if (!match) {
        await sendTelegramText(chatId, "Usage: /reply FB-XXXXXX your answer");
      } else {
        await handleReply({ chatId, text: match[2], repliedMessage: { message_id: "", text: match[1] } });
      }
    } else if (/^\/(start|help)\b/.test(text)) {
      await sendTelegramText(
        chatId,
        [
          "Feedback inbox is wired to this chat.",
          "",
          "• Reply to a ticket notification → that answer is saved to the ticket.",
          "• /reply FB-XXXXXX your answer → answer by id.",
          "• /pending → what is still waiting."
        ].join("\n")
      );
    }
    sendJson(res, 200, { ok: true });
  } catch (error) {
    sendError(res, error);
  }
};
