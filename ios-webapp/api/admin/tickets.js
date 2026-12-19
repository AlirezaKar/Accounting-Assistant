"use strict";

// GET  /api/admin/tickets?status=pending|answered — list tickets
// POST /api/admin/tickets { id, reply }            — answer one ticket
//
// Both need `Authorization: Bearer <ADMIN_TOKEN>`. The token lives only in the
// deployment environment; the admin page asks for it once per browser session.

const { ApiError, sendJson, sendError, readJsonBody } = require("../../server/shared/http");
const tickets = require("../../server/modules/support/tickets");
const admin = require("../../server/modules/admin/auth");

// Accepts a short-lived session from the app / admin page, or the machine
// credential ADMIN_TOKEN for scripts. ADMIN_PAGE_KEY is only ever exchanged for
// a session at /api/admin/session - it is never a request credential itself.
function requireAdmin(req) {
  if (!admin.configured()) {
    throw new ApiError(503, "admin_not_configured", "No admin credential is configured on this deployment.");
  }
  return admin.requireAdmin(req);
}

module.exports = async function handler(req, res) {
  try {
    requireAdmin(req);

    if (req.method === "GET") {
      const status = String(req.query?.status || "").trim();
      const [rows, pending] = await Promise.all([
        tickets.listTickets({ status, limit: req.query?.limit }),
        tickets.pendingCount()
      ]);
      sendJson(res, 200, { tickets: rows, pending });
      return;
    }

    if (req.method === "POST") {
      const input = await readJsonBody(req);
      const id = String(input.id || "").trim().toUpperCase();
      const reply = String(input.reply == null ? "" : input.reply).replace(/\r\n/g, "\n").trim().slice(0, 2000);
      if (!/^FB-[0-9A-Z]{6}$/.test(id)) throw new ApiError(400, "bad_id", "Unknown ticket id.");
      if (reply.length < 2) throw new ApiError(400, "reply_too_short", "Write a reply first.");
      const row = await tickets.answerTicket(id, reply);
      if (!row) throw new ApiError(404, "not_found", "Ticket not found.");
      sendJson(res, 200, { id: row.id, status: row.status, replied_at: row.replied_at });
      return;
    }

    res.setHeader("Allow", "GET, POST");
    throw new ApiError(405, "method_not_allowed", "Use GET or POST.");
  } catch (error) {
    sendError(res, error);
  }
};
