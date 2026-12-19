import type { IncomingMessage, ServerResponse } from "node:http";

// Vercel's request/response objects extend Node's HTTP primitives. Keeping the
// endpoint typed gives future route migrations a small, compilable starting
// point without changing the current serverless contract.
type HealthRequest = IncomingMessage & { method?: string };
type HealthResponse = ServerResponse & {
  status?: (code: number) => HealthResponse;
  json?: (payload: unknown) => unknown;
  send?: (payload: unknown) => unknown;
};
type ApiHandler = (req: HealthRequest, res: HealthResponse) => Promise<void>;

const { sendJson, sendError, ApiError } = require("../server/shared/http");
const tickets = require("../server/modules/support/tickets");
const { telegramConfigured } = require("../server/modules/notifications/telegram");
const admin = require("../server/modules/admin/auth");

// GET /api/health — one glance at whether the feedback backend is wired up.
// Only service states are returned; credentials and secret values stay private.
const handler: ApiHandler = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    sendError(res, new ApiError(405, "method_not_allowed", "Use GET."));
    return;
  }

  const storage = await tickets.doctor();
  const schemaBehind = String(storage.schema || "").startsWith("missing");
  sendJson(res, 200, {
    ...storage,
    admin: {
      page_key: admin.pageKeyConfigured() ? "configured" : "missing ADMIN_PAGE_KEY",
      sign_in: admin.pageKeyConfigured() ? "ok" : "unavailable",
      inbox: schemaBehind ? "unavailable until `npm run db:migrate`" : "ok",
      service_token: admin.serviceToken() ? "configured" : "missing ADMIN_TOKEN"
    },
    telegram: telegramConfigured() ? "configured" : "off",
    telegram_replies: process.env.TELEGRAM_WEBHOOK_SECRET ? "configured" : "missing TELEGRAM_WEBHOOK_SECRET"
  });
};

export default handler;
