"use strict";

// GET    /api/feedback/:id — read the ticket and its reply (owner only)
// DELETE /api/feedback/:id — delete the ticket for good (owner only)
//
// "Owner" means either "the device that still has the token returned at
// creation" (the server only stores its SHA-256, so a database dump cannot read
// anyone's reply) or "the device identity that sent it", which is how a device
// that lost its local list still reads and deletes its own tickets.

const { ApiError, sendJson, sendError, sha256 } = require("../../server/shared/http");
const tickets = require("../../server/modules/support/tickets");

function tokenFrom(req) {
  const header = req.headers["x-ticket-token"];
  const raw = Array.isArray(header) ? header[0] : header;
  return String(raw || "").trim();
}

function deviceFrom(req) {
  const id = req.headers["x-device-id"];
  const secret = req.headers["x-device-secret"];
  return {
    id: Array.isArray(id) ? id[0] : id,
    secret: Array.isArray(secret) ? secret[0] : secret
  };
}

module.exports = async function handler(req, res) {
  const id = String(req.query?.id || "").trim().toUpperCase();
  try {
    if (!/^FB-[0-9A-Z]{6}$/.test(id)) throw new ApiError(404, "not_found", "Ticket not found.");
    const token = tokenFrom(req);
    let deviceId = null;
    if (!token) {
      const device = deviceFrom(req);
      deviceId = await tickets.resolveDevice(device.id, device.secret);
      if (!deviceId) throw new ApiError(401, "token_required", "Ticket token is required.");
    }

    const salt = process.env.IP_HASH_SALT || process.env.ADMIN_TOKEN || "accounting-assistant";
    const tokenHash = token ? sha256(token, salt) : "";

    if (req.method === "DELETE") {
      const removed = deviceId
        ? await tickets.deleteByDevice(id, deviceId)
        : await tickets.deleteByToken(id, tokenHash);
      if (!removed) throw new ApiError(404, "not_found", "Ticket not found.");
      sendJson(res, 200, { deleted: true, id });
      return;
    }
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET, DELETE");
      throw new ApiError(405, "method_not_allowed", "Use GET or DELETE.");
    }

    const row = deviceId ? await tickets.findByDevice(id, deviceId) : await tickets.findByToken(id, tokenHash);
    if (!row) throw new ApiError(404, "not_found", "Ticket not found.");
    sendJson(res, 200, {
      id: row.id,
      kind: row.kind,
      body: row.body,
      status: row.status,
      reply: row.reply || "",
      replied_at: row.replied_at || null,
      created_at: row.created_at
    });
  } catch (error) {
    sendError(res, error);
  }
};
