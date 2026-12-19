"use strict";

// POST /api/devices/register
//   headers: x-device-secret: <32+ random chars, generated on the device>
//   body:    { appVersion, locale, label? }
//   → { device_id }
//
// A device identity is not a login: it is a random secret kept in the app's
// ENCRYPTED local state (so it never touches plain localStorage), used only to
// recognise the same install and let it read back the tickets it sent. Calling
// this twice with the same secret returns the same device id, so an app update
// or a reinstall of the page keeps its identity.

const crypto = require("node:crypto");
const { ApiError, sendJson, sendError, readJsonBody, sha256 } = require("../../server/shared/http");
const tickets = require("../../server/modules/support/tickets");

const MIN_SECRET = 24;
const MAX_SECRET = 200;
const DEVICE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function deviceId() {
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i += 1) out += DEVICE_ALPHABET[bytes[i] % DEVICE_ALPHABET.length];
  return `DV-${out}`;
}

function readSecret(req) {
  const header = req.headers["x-device-secret"];
  return String(Array.isArray(header) ? header[0] : header || "").trim();
}

function clean(value, max) {
  return String(value == null ? "" : value).replace(/[^\w.\- ]/g, "").slice(0, max);
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendError(res, new ApiError(405, "method_not_allowed", "Use POST."));
    return;
  }
  try {
    const secret = readSecret(req);
    if (secret.length < MIN_SECRET || secret.length > MAX_SECRET) {
      throw new ApiError(400, "bad_secret", "Device secret is missing or too short.");
    }
    const body = await readJsonBody(req, 4 * 1024);
    const salt = process.env.IP_HASH_SALT || process.env.ADMIN_TOKEN || "accounting-assistant";
    const secretHash = sha256(secret, salt);

    const existing = await tickets.sql(`SELECT id FROM devices WHERE secret_hash = $1 LIMIT 1`, [secretHash]);
    if (existing.rows?.length) {
      const id = existing.rows[0].id;
      await tickets.sql(
        `UPDATE devices SET last_seen_at = now(), app_version = COALESCE($2, app_version), locale = COALESCE($3, locale) WHERE id = $1`,
        [id, clean(body.appVersion, 24) || null, body.locale === "en" ? "en" : body.locale === "fa" ? "fa" : null]
      );
      sendJson(res, 200, { device_id: id, created: false });
      return;
    }

    const id = deviceId();
    await tickets.sql(
      `INSERT INTO devices (id, secret_hash, label, app_version, locale, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, now())`,
      [id, secretHash, clean(body.label, 40) || null, clean(body.appVersion, 24) || null, body.locale === "en" ? "en" : body.locale === "fa" ? "fa" : null]
    );
    sendJson(res, 201, { device_id: id, created: true });
  } catch (error) {
    sendError(res, error);
  }
};
