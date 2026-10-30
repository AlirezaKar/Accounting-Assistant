"use strict";

// Optional Telegram ping so a new ticket reaches a phone without a mail
// provider, a domain or a cron job. Missing configuration is not an error:
// the ticket is stored either way and the admin page always shows it.

function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

function excerpt(text, max = 380) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

async function notifyNewTicket(ticket) {
  if (!telegramConfigured()) return false;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const lines = [
    `New feedback ${ticket.id}`,
    `${ticket.kind || "idea"} · ${ticket.locale || "?"}${ticket.appVersion ? ` · v${ticket.appVersion}` : ""}`,
    "",
    excerpt(ticket.body)
  ];
  if (ticket.contact) lines.push("", `contact: ${excerpt(ticket.contact, 120)}`);
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join("\n"),
        disable_web_page_preview: true
      }),
      signal: AbortSignal.timeout(4000)
    });
    return response.ok;
  } catch (_) {
    // A failed ping must never fail the ticket.
    return false;
  }
}

module.exports = { telegramConfigured, notifyNewTicket };
