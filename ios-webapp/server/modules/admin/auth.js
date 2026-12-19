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
const { ApiError, bearerToken, secretsMatch, sha256, clientIp } = require("../../shared/http");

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

// --- failed sign-ins -------------------------------------------------------
// The lockout is kept twice on purpose. The table survives a redeploy and is
// shared by every function instance; the in-memory map is what still protects
// the deployment when the database is missing or unreachable, which used to
// make sign-in impossible ("run npm run db:migrate" instead of "wrong or right
// password"). Neither is authoritative alone: a request counts as locked when
// either says so.
const localFailures = new Map(); // ip_hash → [timestamps]
const LOCAL_MAX_TRACKED = 5000;

function pruneLocalFailures(now) {
  const cutoff = now - LOCK_WINDOW_MINUTES * 60_000;
  for (const [key, list] of localFailures) {
    const fresh = list.filter((at) => at > cutoff);
    if (fresh.length) localFailures.set(key, fresh);
    else localFailures.delete(key);
  }
}

function locallyLockedOut(ipHash) {
  const now = Date.now();
  const cutoff = now - LOCK_WINDOW_MINUTES * 60_000;
  const list = (localFailures.get(ipHash) || []).filter((at) => at > cutoff);
  if (list.length) localFailures.set(ipHash, list);
  else localFailures.delete(ipHash);
  return list.length >= LOCK_MAX_FAILURES;
}

function recordLocalFailure(ipHash) {
  const now = Date.now();
  if (localFailures.size > LOCAL_MAX_TRACKED) pruneLocalFailures(now);
  const list = (localFailures.get(ipHash) || []).filter((at) => at > now - LOCK_WINDOW_MINUTES * 60_000);
  list.push(now);
  localFailures.set(ipHash, list);
}

async function lockedOut(tickets, req) {
  const ipHash = adminIpHash(req);
  if (locallyLockedOut(ipHash)) return true;
  // The table is the shared memory; a missing table is not a reason to let the
  // password be guessed without limit, so the local map already answered.
  try {
    const { rows } = await tickets.sql(
      `SELECT count(*)::int AS total
         FROM admin_auth_failures
        WHERE ip_hash = $1 AND created_at > now() - ($2 || ' minutes')::interval`,
      [ipHash, String(LOCK_WINDOW_MINUTES)]
    );
    return Number(rows?.[0]?.total || 0) >= LOCK_MAX_FAILURES;
  } catch (_) {
    return false;
  }
}

async function recordFailure(tickets, req) {
  const ipHash = adminIpHash(req);
  recordLocalFailure(ipHash);
  try {
    await tickets.sql(`INSERT INTO admin_auth_failures (ip_hash) VALUES ($1)`, [ipHash]);
    // Keep the table small; old rows can never matter again.
    await tickets.sql(`DELETE FROM admin_auth_failures WHERE created_at < now() - interval '1 day'`);
  } catch (_) {
    // Recorded in memory; the password is still throttled on this instance.
  }
}

async function clearFailures(tickets, req) {
  const ipHash = adminIpHash(req);
  localFailures.delete(ipHash);
  try {
    await tickets.sql(`DELETE FROM admin_auth_failures WHERE ip_hash = $1`, [ipHash]);
  } catch (_) {
    // Nothing to clear when the table is absent.
  }
}

// POST /api/admin/session { key } → { token, expires_at }
//
// This endpoint deliberately talks to storage only for the throttling counter,
// and treats any storage error as "no counter": signing in with the right
// password must work on a deployment whose feedback tables were never
// migrated, because the password is the credential and the database is only
// where the tickets live.
async function signIn(tickets, req, key) {
  if (!pageKeyConfigured()) {
    throw new ApiError(503, "admin_not_configured", "ADMIN_PAGE_KEY is not set on this deployment.");
  }
  if (await lockedOut(tickets, req)) {
    throw new ApiError(429, "too_many_attempts", "Too many wrong passwords. Try again later.");
  }
  const given = String(key || "").trim();
  // ADMIN_TOKEN is a machine credential and is deliberately NOT a password:
  // it must never be enough to sign a browser in.
  if (!secretsMatch(given, pageKey())) {
    await recordFailure(tickets, req);
    throw new ApiError(401, "bad_password", "That password is wrong.");
  }
  await clearFailures(tickets, req);
  return createSession();
}

function resetLocalFailures() {
  localFailures.clear();
}

module.exports = {
  SESSION_TTL_MINUTES,
  LOCK_WINDOW_MINUTES,
  LOCK_MAX_FAILURES,
  resetLocalFailures,
  locallyLockedOut,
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
