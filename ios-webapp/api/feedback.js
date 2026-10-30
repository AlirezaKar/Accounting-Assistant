"use strict";

// POST /api/feedback — create one ticket.
//
// The app is local-first, so this endpoint receives only what the person typed
// (plus the optional version/language chips) and answers with a one-time bearer
// token that only that device keeps. Nothing from the ledger is ever sent here.

const { ApiError, sendJson, sendError, readJsonBody, sha256, randomToken, ticketNumber, clientIp } = require("./_lib/http");
const tickets = require("./_lib/tickets");
const { notifyNewTicket } = require("./_lib/notify");

const MAX_BODY = 2000;
const MIN_BODY = 5;
const MAX_CONTACT = 200;
const RATE_WINDOW_MINUTES = 60;
const RATE_MAX = 6;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanText(value, max) {
  return String(value == null ? "" : value).replace(/\r\n/g, "\n").trim().slice(0, max);
}

function validate(body) {
  const text = cleanText(body.body, MAX_BODY);
  if (text.length < MIN_BODY) throw new ApiError(400, "body_too_short", `Write at least ${MIN_BODY} characters.`);
  const kind = tickets.KINDS.includes(body.kind) ? body.kind : "idea";
  const contact = cleanText(body.contact, MAX_CONTACT);
  if (contact && !EMAIL_RE.test(contact)) throw new ApiError(400, "bad_contact", "That does not look like an email address.");
  const locale = body.locale === "en" ? "en" : body.locale === "fa" ? "fa" : "";
  const appVersion = cleanText(body.appVersion, 24).replace(/[^0-9a-zA-Z._-]/g, "");
  return {
    text,
    kind,
    contact,
    locale,
    appVersion,
    attachInfo: body.attachInfo !== false,
    honeypot: cleanText(body.website, 200),
    elapsed: Number(body.elapsed)
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendError(res, new ApiError(405, "method_not_allowed", "Use POST."));
    return;
  }
  try {
    const input = validate(await readJsonBody(req));

    // Bots fill hidden fields and submit instantly; people do not.
    if (input.honeypot) throw new ApiError(400, "rejected", "Request rejected.");
    if (Number.isFinite(input.elapsed) && input.elapsed >= 0 && input.elapsed < 1200) {
      throw new ApiError(400, "too_fast", "Request rejected.");
    }

    await tickets.ensureSchema();

    const salt = process.env.IP_HASH_SALT || process.env.ADMIN_TOKEN || "accounting-assistant";
    const ipHash = sha256(clientIp(req), salt);
    const recent = await tickets.countRecentFrom(ipHash, RATE_WINDOW_MINUTES);
    if (recent >= RATE_MAX) {
      throw new ApiError(429, "rate_limited", "Too many messages from this device. Try again later.");
    }

    const id = ticketNumber();
    const token = randomToken(32);
    const tokenHash = sha256(token, salt);

    const row = await tickets.insertTicket({
      id,
      tokenHash,
      kind: input.kind,
      body: input.text,
      contact: input.contact,
      contactAllowed: Boolean(input.contact),
      locale: input.attachInfo ? input.locale : "",
      appVersion: input.attachInfo ? input.appVersion : "",
      ipHash
    });

    await notifyNewTicket({ id, kind: input.kind, body: input.text, contact: input.contact, locale: input.locale, appVersion: input.appVersion });

    sendJson(res, 201, {
      id,
      token,
      status: row?.status || "pending",
      created_at: row?.created_at || new Date().toISOString()
    });
  } catch (error) {
    sendError(res, error);
  }
};
