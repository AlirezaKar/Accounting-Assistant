"use strict";

const { sendJson } = require("../server/shared/http");
const { getQuotes } = require("../server/modules/rates/quotes");

module.exports = async function exchangeRates(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "method_not_allowed" });
  }
  const quote = await getQuotes();
  return sendJson(res, quote.usdToman && quote.ratios ? 200 : 503, quote);
};
