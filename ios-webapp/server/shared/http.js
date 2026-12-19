"use strict";

// Small HTTP helpers shared by the feedback functions. Everything here is
// dependency-free so the functions stay one file each in the bundle.

const crypto = require("node:crypto");

class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

function sendError(res, error) {
  const status = error instanceof ApiError ? error.status : 500;
  sendJson(res, status, {
    error: error instanceof ApiError ? error.code : "server_error",
    message: status === 500 ? "Unexpected server error." : error.message
  });
}

// Vercel parses JSON bodies for us, but the raw stream path keeps the limit
// explicit so a giant payload cannot be buffered in memory.
async function readJsonBody(req, limit = 16 * 1024) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    if (req.body.length > limit) throw new ApiError(413, "too_large", "Payload too large.");
    return req.body ? JSON.parse(req.body) : {};
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new ApiError(413, "too_large", "Payload too large.");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (_) {
    throw new ApiError(400, "bad_json", "Body is not valid JSON.");
  }
}

function sha256(value, salt = "") {
  return crypto.createHash("sha256").update(`${salt}\u0000${value}`).digest("hex");
}

// Constant-time compare for two hex/base64 secrets of equal length.
function secretsMatch(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch (_) {
    return false;
  }
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

// Human-quotable ticket number, e.g. FB-7K3QX9 (no 0/O/1/I to avoid typos).
const TICKET_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function ticketNumber(prefix = "FB") {
  const bytes = crypto.randomBytes(8);
  let out = "";
  for (let i = 0; i < 6; i += 1) out += TICKET_ALPHABET[bytes[i] % TICKET_ALPHABET.length];
  return `${prefix}-${out}`;
}

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const first = String(raw || "").split(",")[0].trim();
  return first || String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown");
}

function bearerToken(req) {
  const header = req.headers.authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(String(header).trim());
  return match ? match[1].trim() : "";
}

function nowIso() {
  return new Date().toISOString();
}

module.exports = {
  ApiError,
  sendJson,
  sendError,
  readJsonBody,
  sha256,
  secretsMatch,
  randomToken,
  ticketNumber,
  clientIp,
  bearerToken,
  nowIso
};
