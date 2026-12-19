"use strict";

// POST /api/feedback/lookup — one call that returns the state of the tickets a
// device owns. The body carries { tickets: [{ id, token }] }; ids that do not
// match their token are silently left out, so this cannot be used to probe.

const { ApiError, sendJson, sendError, readJsonBody, sha256 } = require("../../server/shared/http");
const tickets = require("../../server/modules/support/tickets");

const MAX_LOOKUPS = 50;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendError(res, new ApiError(405, "method_not_allowed", "Use POST."));
    return;
  }
  try {
    // A recognised device asks for everything it ever sent; otherwise the caller
    // falls back to the per-ticket tokens it kept at creation time.
    const deviceHeader = req.headers["x-device-id"];
    const deviceId = await tickets.resolveDevice(
      Array.isArray(deviceHeader) ? deviceHeader[0] : deviceHeader,
      req.headers["x-device-secret"]
    );
    if (deviceId) {
      const rows = await tickets.listByDevice(deviceId);
      sendJson(res, 200, {
        device_id: deviceId,
        tickets: rows.map((row) => ({
          id: row.id,
          status: row.status,
          reply: row.reply || "",
          replied_at: row.replied_at || null,
          body: row.body,
          kind: row.kind,
          created_at: row.created_at
        }))
      });
      return;
    }

    const input = await readJsonBody(req, 24 * 1024);
    const asked = Array.isArray(input.tickets) ? input.tickets.slice(0, MAX_LOOKUPS) : [];
    if (!asked.length) {
      sendJson(res, 200, { tickets: [] });
      return;
    }
    const salt = process.env.IP_HASH_SALT || process.env.ADMIN_TOKEN || "accounting-assistant";
    const rows = await Promise.all(
      asked
        .map((entry) => ({
          id: String(entry?.id || "").trim().toUpperCase(),
          token: String(entry?.token || "").trim()
        }))
        .filter((entry) => /^FB-[0-9A-Z]{6}$/.test(entry.id) && entry.token)
        .map(async (entry) => {
          const row = await tickets.findByToken(entry.id, sha256(entry.token, salt));
          if (!row) return null;
          return {
            id: row.id,
            status: row.status,
            reply: row.reply || "",
            replied_at: row.replied_at || null
          };
        })
    );
    sendJson(res, 200, { tickets: rows.filter(Boolean) });
  } catch (error) {
    sendError(res, error);
  }
};
