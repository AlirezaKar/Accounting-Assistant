"use strict";

// Telegram ping for new tickets - and the channel for answering them.
//
// Every notification ends with "Reply to this message to answer", and the
// message id is stored next to the ticket id (telegram_messages), so the webhook
// can map a reply back even if Telegram rewrites the text. A failed ping never
// fails the ticket: the admin panel always shows it.

// The Bot API base is overridable so the end-to-end test can point it at a local
// stand-in; production never sets it.
function telegramApiBase() {
  return String(process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, "");
}

function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

function excerpt(text, max = 380) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

async function telegramApi(method, payload) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  try {
    const response = await fetch(`${telegramApiBase()}/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000)
    });
    const data = await response.json().catch(() => null);
    return response.ok ? data : { ok: false, status: response.status, data };
  } catch (_) {
    return null;
  }
}

function notificationText(ticket) {
  const lines = [
    `New feedback ${ticket.id}`,
    `${ticket.kind || "idea"} · ${ticket.locale || "?"}${ticket.appVersion ? ` · v${ticket.appVersion}` : ""}`,
    "",
    excerpt(ticket.body)
  ];
  if (ticket.contact) lines.push("", `contact: ${excerpt(ticket.contact, 120)}`);
  lines.push("", `↩︎ Reply to this message to answer ${ticket.id}`);
  return lines.join("\n");
}

async function notifyNewTicket(ticket) {
  if (!telegramConfigured()) return false;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const result = await telegramApi("sendMessage", {
    chat_id: chatId,
    text: notificationText(ticket),
    disable_web_page_preview: true
  });
  const messageId = result?.ok ? result.result?.message_id : null;
  if (messageId) {
    try {
      const tickets = require("../support/tickets");
      await tickets.rememberTelegramMessage(chatId, messageId, ticket.id);
    } catch (_) {
      // The panel still works; only "reply to the message" would need the map.
    }
  }
  return Boolean(result?.ok);
}

async function sendTelegramText(chatId, text) {
  return telegramApi("sendMessage", { chat_id: chatId, text, disable_web_page_preview: true });
}

module.exports = { telegramConfigured, telegramApi, notifyNewTicket, notificationText, sendTelegramText, excerpt };
