"use strict";

// Admin authorisation, split in two so one leak cannot open everything:
//
//   ADMIN_PAGE_KEY   the password typed into the app / feedback-admin page.
//                    It is only ever exchanged for a short-lived session.
//   ADMIN_TOKEN      a machine credential (scripts, webhook setup, curl).
//                    It is never typed into a browser and never stored on a device.
//
// A session is stateless: `v1.<base64url payload>.<hmac>` signed with
// ADMIN_SESSION_SECRET (falls back to a value derived from the page key), so no
// session table is needed and a leaked session dies on its own after 12 hours.
// Wrong page keys are counted per hashed IP and locked for 15 minutes.

const crypto = require("node:crypto");
const { ApiError, bearerToken, secretsMatch, sha256, clientIp } = require("./http");

const SESSION_TTL_MINUTES = 12 * 60;
const LOCK_WINDOW_MINUTES = 15;
const LOCK_MAX_FAILURES = 5;

function pageKey() {
  return String(process.env.ADMIN_PAGE_KEY || "").trim();
}

function serviceToken() {
  return String(process.env.ADMIN_TOKEN || "").trim();
}

function sessionSecret() {
  const explicit = String(process.env.ADMIN_SESSION_SECRET || "").trim();
  if (explicit) return explicit;
  const base = pageKey() || serviceToken();
  return base ? sha256(`aa-admin-session:${base}`) : "";
}

function configured() {
  return Boolean(pageKey() || serviceToken());
}

function pageKeyConfigured() {
  return Boolean(pageKey());
}

function b64url(value) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function sign(payload) {
  return crypto.createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

function createSession(minutes = SESSION_TTL_MINUTES) {
  if (!sessionSecret()) throw new ApiError(503, "admin_not_configured", "ADMIN_PAGE_KEY is not set on this deployment.");
  const expiresAt = Date.now() + minutes * 60_000;
  const payload = b64url(JSON.stringify({ exp: expiresAt, n: crypto.randomBytes(9).toString("base64url") }));
  return { token: `v1.${payload}.${sign(payload)}`, expires_at: new Date(expiresAt).toISOString(), expires_ms: expiresAt };
}

function verifySession(token) {
  if (typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1" || !sessionSecret()) return false;
  const [, payload, signature] = parts;
  if (!secretsMatch(signature, sign(payload))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number(data.exp) > Date.now();
  } catch (_) {
    return false;
  }
}

// Returns "session" for the browser panel, "service" for scripts; throws 401.
function requireAdmin(req) {
  const given = bearerToken(req);
  if (!given) throw new ApiError(401, "unauthorized", "Admin credential is required.");
  if (serviceToken() && secretsMatch(given, serviceToken())) return "service";
  if (verifySession(given)) return "session";
  throw new ApiError(401, "unauthorized", "Admin credential is wrong.");
}

function adminIpHash(req) {
  const salt = process.env.IP_HASH_SALT || serviceToken() || "accounting-assistant";
  return sha256(clientIp(req), salt);
}

async function lockedOut(tickets, req) {
  const { rows } = await tickets.sql(
    `SELECT count(*)::int AS total
       FROM admin_auth_failures
      WHERE ip_hash = $1 AND created_at > now() - ($2 || ' minutes')::interval`,
    [adminIpHash(req), String(LOCK_WINDOW_MINUTES)]
  );
  return Number(rows?.[0]?.total || 0) >= LOCK_MAX_FAILURES;
}

async function recordFailure(tickets, req) {
  await tickets.sql(`INSERT INTO admin_auth_failures (ip_hash) VALUES ($1)`, [adminIpHash(req)]);
  // Keep the table small; old rows can never matter again.
  await tickets.sql(`DELETE FROM admin_auth_failures WHERE created_at < now() - interval '1 day'`);
}

async function clearFailures(tickets, req) {
  await tickets.sql(`DELETE FROM admin_auth_failures WHERE ip_hash = $1`, [adminIpHash(req)]);
}

// POST /api/admin/session { key } → { token, expires_at }
async function signIn(tickets, req, key) {
  if (!pageKeyConfigured()) {
    throw new ApiError(503, "admin_not_configured", "ADMIN_PAGE_KEY is not set on this deployment.");
  }
  if (await lockedOut(tickets, req)) {
    throw new ApiError(429, "too_many_attempts", "Too many wrong passwords. Try again later.");
  }
  if (!secretsMatch(String(key || "").trim(), pageKey())) {
    await recordFailure(tickets, req);
    throw new ApiError(401, "bad_password", "That password is wrong.");
  }
  await clearFailures(tickets, req);
  return createSession();
}

module.exports = {
  SESSION_TTL_MINUTES,
  LOCK_MAX_FAILURES,
  configured,
  pageKeyConfigured,
  serviceToken,
  createSession,
  verifySession,
  requireAdmin,
  adminIpHash,
  signIn,
  lockedOut
};
