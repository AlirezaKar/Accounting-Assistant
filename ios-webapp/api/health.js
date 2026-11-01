"use strict";

// GET /api/health — one glance at whether the feedback backend is wired up.
// It never returns a secret, only states and the last storage error text, so
// "why is my ticket not saving?" is one URL away.

const { sendJson, sendError, ApiError } = require("./_lib/http");
const tickets = require("./_lib/tickets");
const { telegramConfigured } = require("./_lib/notify");
const admin = require("./_lib/adminAuth");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    sendError(res, new ApiError(405, "method_not_allowed", "Use GET."));
    return;
  }
  const storage = await tickets.doctor();
  // A schema that is behind is the difference between "the admin panel works"
  // and 503 on every sign-in, so it is spelled out next to the two credentials.
  const schemaBehind = String(storage.schema || "").startsWith("missing");
  sendJson(res, 200, {
    ...storage,
    admin: {
      page_key: admin.pageKeyConfigured() ? "configured" : "missing ADMIN_PAGE_KEY",
      // Sign-in needs nothing but the page key, so it is usable even when the
      // tables are missing; reading and answering tickets is what needs them.
      sign_in: admin.pageKeyConfigured() ? "ok" : "unavailable",
      inbox: schemaBehind ? "unavailable until `npm run db:migrate`" : "ok",
      service_token: admin.serviceToken() ? "configured" : "missing ADMIN_TOKEN"
    },
    telegram: telegramConfigured() ? "configured" : "off",
    telegram_replies: process.env.TELEGRAM_WEBHOOK_SECRET ? "configured" : "missing TELEGRAM_WEBHOOK_SECRET"
  });
};
