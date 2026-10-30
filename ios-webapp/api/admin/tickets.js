"use strict";

// GET  /api/admin/tickets?status=pending|answered — list tickets
// POST /api/admin/tickets { id, reply }            — answer one ticket
//
// Both need `Authorization: Bearer <ADMIN_TOKEN>`. The token lives only in the
// deployment environment; the admin page asks for it once per browser session.

const { ApiError, sendJson, sendError, readJsonBody, bearerToken, secretsMatch } = require("../_lib/http");
const tickets = require("../_lib/tickets");

function requireAdmin(req) {
  const expected = String(process.env.ADMIN_TOKEN || "").trim();
  if (!expected) throw new ApiError(503, "admin_not_configured", "ADMIN_TOKEN is not set on this deployment.");
  const given = bearerToken(req);
  if (!secretsMatch(given, expected)) throw new ApiError(401, "unauthorized", "Admin token is wrong.");
}

module.exports = async function handler(req, res) {
  try {
    requireAdmin(req);
    await tickets.ensureSchema();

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
