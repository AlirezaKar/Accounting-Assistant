"use strict";

// GET /api/health — one glance at whether the feedback backend is wired up.
// It never returns a secret, only booleans and the last storage error text, so
// "why is my ticket not saving?" is one URL away.

const { sendJson, sendError, ApiError } = require("./_lib/http");
const tickets = require("./_lib/tickets");
const { telegramConfigured } = require("./_lib/notify");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    sendError(res, new ApiError(405, "method_not_allowed", "Use GET."));
    return;
  }
  const report = {
    storage: tickets.isConfigured() ? "configured" : "missing DATABASE_URL",
    database: "unknown",
    admin: process.env.ADMIN_TOKEN ? "configured" : "missing ADMIN_TOKEN",
    telegram: telegramConfigured() ? "configured" : "off"
  };
  if (tickets.isConfigured()) {
    try {
      await tickets.ensureSchema();
      await tickets.sql("SELECT 1 AS ok");
      report.database = "ok";
    } catch (error) {
      report.database = String(error.message || error).slice(0, 200);
    }
  }
  sendJson(res, 200, report);
};
