"use strict";

// POST   /api/admin/session { key } → { token, expires_at }   (12h, stateless)
// GET    /api/admin/session          → whether the caller's session is still valid
// DELETE /api/admin/session          → nothing to revoke server-side, but the app
//                                      drops the token; kept for a clean protocol.
//
// The password (ADMIN_PAGE_KEY) never travels again after sign-in: the browser
// keeps only the signed session, so a leaked device cannot be turned into the
// long-lived service credential.

const { ApiError, sendJson, sendError, readJsonBody, bearerToken } = require("../../server/shared/http");
const tickets = require("../../server/modules/support/tickets");
const admin = require("../../server/modules/admin/auth");

module.exports = async function handler(req, res) {
  try {
    if (req.method === "POST") {
      const body = await readJsonBody(req, 4 * 1024);
      if (typeof body.key !== "string") throw new ApiError(400, "key_required", "Password is required.");
      const session = await admin.signIn(tickets, req, body.key);
      sendJson(res, 200, { token: session.token, expires_at: session.expires_at, ttl_minutes: 12 * 60 });
      return;
    }

    if (req.method === "GET") {
      sendJson(res, 200, { valid: admin.verifySession(bearerToken(req)), page_key_configured: admin.pageKeyConfigured() });
      return;
    }

    if (req.method === "DELETE") {
      sendJson(res, 200, { signed_out: true });
      return;
    }

    res.setHeader("Allow", "GET, POST, DELETE");
    throw new ApiError(405, "method_not_allowed", "Use GET, POST or DELETE.");
  } catch (error) {
    sendError(res, error);
  }
};
