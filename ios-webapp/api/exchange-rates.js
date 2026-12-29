"use strict";

const { sendJson } = require("../server/shared/http");
const { fetchRates } = require("../server/modules/exchange/rates");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { ok: false, error: "method_not_allowed" });
  }
  const { usdToman, ratios } = await fetchRates();
  if (!usdToman || !ratios) {
    return sendJson(res, 502, {
      ok: false,
      fetchedIranMarket: Boolean(usdToman),
      fetchedGlobalFx: Boolean(ratios)
    });
  }
  return sendJson(res, 200, { ok: true, usdToman, ratios });
};
