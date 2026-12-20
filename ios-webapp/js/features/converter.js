"use strict";

(window.AccountingFeatures ??= {}).converter = function ({
  bindGoTabs, escapeHtml, formatAmountTyping, getLang, getMasked, isCurrentTab, pageHeadHtml,
  setButtonLoading, showToast,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, tomanToWords, tr,
  } = window.AppI18n;

  // The converter's pair, kept across visits: an amount and the two units it is
  // read in. Toman ("IRT") is a unit like any other here, so the target can be
  // Toman or another currency without a second code path.
  let converterState = {
    amount: 1,
    from: "USD",
    to: "IRT"
  };
  // The pure exchange maths (units, rate between two codes, swap) lives in
  // js/currency-converter.js so it can be unit-tested without a DOM.
  const AppCurrency = window.AppCurrency;
// --- 3. Currency ↔ Currency & Gold Converter (with Free Live API) ---
  // Every amount goes through one unit graph (see js/currency-converter.js):
  // the currency you have, the currency you want and Toman are all just units
  // with a Toman rate, so "100 JPY → EUR" and "100 JPY → Toman" can never
  // disagree. Toman is offered as a regular unit in both pickers and is the
  // default target, which keeps the familiar "foreign → Toman" flow one tap away.
  function renderConverter(container) {
    const lang = getLang();
    const currencies = Store.getCurrencies();
    const settings = Store.getSettings();
    const units = AppCurrency.buildUnits(currencies);
    const masked = getMasked();
    const firstPriced = units.find(u => u.hasRate) || units[0];

    // A selection can vanish when a backup/import replaces the rate table, so
    // both codes are checked against the units that exist right now.
    if (!AppCurrency.findUnit(units, converterState.from)) converterState.from = firstPriced.code;
    if (!AppCurrency.findUnit(units, converterState.to) || converterState.to === converterState.from) {
      converterState.to = converterState.from === "IRT" ? firstPriced.code : "IRT";
    }
    const amountValue = Number(converterState.amount);
    converterState.amount = Number.isFinite(amountValue) && amountValue > 0 ? amountValue : 0;

    const unitName = (unit) => (lang === "fa" ? unit.name_fa : unit.name_en);
    // The closed picker shows the selected option's own text, so its label stays
    // short (flag + code) and the full localised name is printed under the
    // number. Long names like "ین ژاپن (هر ۱ ین)" would otherwise be clipped.
    const optionHtml = (selected) => units.map(u => {
      const label = u.flag ? `${u.flag} ${u.code}` : u.code;
      // A unit with no saved rate is still listed, but marked.
      const note = u.hasRate ? "" : ` — ${tr("conv_no_rate", lang).replace("{code}", u.code)}`;
      return `<option value="${u.code}" ${u.code === selected ? "selected" : ""}>${escapeHtml(label + note)}</option>`;
    }).join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("tab_converter", lang), sub: tr("more_converter_sub", lang), backTo: "more", lang, titleId: "convPageTitle" })}
      <section class="ios-card conv-card">
        <div class="card-header conv-card-head">
          <h3 class="card-title">${tr("conv_pair_title", lang)}</h3>
          <button class="btn-secondary btn-compact conv-refresh" id="btnFetchLiveRates">${tr("conv_live_btn", lang)}</button>
        </div>
        <p class="conv-updated" id="liveRateStatus">${tr("conv_last_update", lang)} ${escapeHtml(settings.last_rate_update || "—")}</p>

        <div class="conv-pair">
          <div class="conv-leg conv-leg-from">
            <div class="conv-leg-head">
              <label class="form-label" for="convFromAmount">${tr("conv_you_have", lang)}</label>
              <select class="ios-select conv-currency" id="convFromCurrency" aria-label="${tr("conv_from_lbl", lang)}">${optionHtml(converterState.from)}</select>
            </div>
            <input type="text" inputmode="decimal" class="ios-input conv-amount nazanin-num" id="convFromAmount"
                   value="${converterState.amount ? formatNumber(converterState.amount, "en", 8) : ""}"
                   placeholder="0" autocomplete="off" enterkeyhint="done" aria-label="${tr("conv_you_have", lang)}" />
            <p class="conv-leg-name" id="convFromName"></p>
          </div>

          <div class="conv-swap-row">
            <button type="button" class="conv-swap-btn" id="btnSwapCurrencies" aria-label="${tr("conv_swap", lang)}" title="${tr("conv_swap", lang)}">
              ${window.uiIcon("swap")}
              <span>${tr("conv_swap", lang)}</span>
            </button>
          </div>

          <div class="conv-leg conv-leg-to">
            <div class="conv-leg-head">
              <label class="form-label" for="convToResult">${tr("conv_you_get", lang)}</label>
              <select class="ios-select conv-currency" id="convToCurrency" aria-label="${tr("conv_to_lbl", lang)}">${optionHtml(converterState.to)}</select>
            </div>
            <output class="conv-amount conv-result nazanin-num is-empty" id="convToResult" aria-live="polite" for="convFromAmount">—</output>
            <p class="conv-leg-name" id="convToName"></p>
          </div>
        </div>

        <p class="conv-rate-line" id="convRateLine" hidden></p>
        <p class="conv-words" id="convResultWords" hidden></p>
        <p class="conv-no-rate notice-inline" id="convNoRate" data-notice role="status" hidden></p>
      </section>

      <section class="ios-card conv-others-card">
        <div class="card-header">
          <h3 class="card-title">${tr("conv_other_title", lang)}</h3>
        </div>
        <div class="conv-others" id="convOthers"></div>
        <p class="conv-hint">${tr("conv_rate_hint", lang)}</p>
      </section>`;

    const input = document.getElementById("convFromAmount");
    const fromSelect = document.getElementById("convFromCurrency");
    const toSelect = document.getElementById("convToCurrency");
    const resultEl = document.getElementById("convToResult");
    const rateLine = document.getElementById("convRateLine");
    const wordsEl = document.getElementById("convResultWords");
    const noRate = document.getElementById("convNoRate");
    const othersEl = document.getElementById("convOthers");

    const unitLabel = (code) => {
      const unit = AppCurrency.findUnit(units, code);
      if (!unit) return code;
      return `${unit.flag ? `${unit.flag} ` : ""}${unitName(unit)}`;
    };

    // Amounts read at the precision people quote them in: whole Toman, two
    // decimals for normal money, more only when the number is tiny.
    const showAmount = (value, code) => {
      if (masked) return "••••••";
      const num = Number(value);
      if (!(num > 0)) return formatNumber(0, lang);
      const decimals = code === "IRT" ? 0 : AppCurrency.decimalsFor(num);
      return formatNumber(num, lang, decimals);
    };

    // A twelve-digit Toman total does not fit at 30px; step the type down rather
    // than letting the number run under the clear (×) button or overflow.
    const fitAmount = (el) => {
      if (!el) return;
      const length = String(el.textContent || el.value || "").replace(/[^0-9]/g, "").length;
      el.classList.toggle("is-long", length > 12 && length <= 15);
      el.classList.toggle("is-longer", length > 15);
    };

    function recalculate() {
      const amount = AppCurrency.parseAmount(input.value);
      converterState.amount = amount;
      const converted = AppCurrency.convertAmount(units, {
        from: converterState.from,
        to: converterState.to,
        amount
      });
      const fromUnit = AppCurrency.findUnit(units, converterState.from);
      const toUnit = AppCurrency.findUnit(units, converterState.to);
      const fromName = document.getElementById("convFromName");
      const toName = document.getElementById("convToName");
      if (fromName) fromName.textContent = fromUnit ? unitName(fromUnit) : "";
      if (toName) toName.textContent = toUnit ? unitName(toUnit) : "";
      // The page heading names the pair on show — "Convert Japanese Yen to
      // Toman" — so the page says what it is about without reading the card,
      // and a swapped pair or a new target renames the page as it happens.
      const titleEl = document.getElementById("convPageTitle");
      if (titleEl) {
        const shortName = (unit) => (unit ? unitName(unit).replace(/\s*\([^)]*\)\s*$/, "") : "");
        const pairTitle = tr("conv_page_title", lang)
          .replace("{from}", escapeHtml(shortName(fromUnit)))
          .replace("{to}", escapeHtml(shortName(toUnit)));
        titleEl.innerHTML = pairTitle;
        document.title = `${titleEl.textContent} · ${tr("app_title", lang)}`;
      }
      const missing = [fromUnit, toUnit].filter(unit => !unit || !unit.hasRate).map(unit => unit ? unit.code : "");
      const ready = missing.length === 0;
      const hasAmount = amount > 0;

      // The picker on the same line already names the currency, so the answer
      // is just the number — no "100 JPY JPY" when the unit is obvious.
      resultEl.textContent = ready && hasAmount ? showAmount(converted.total, converterState.to) : "—";
      resultEl.classList.toggle("is-empty", !(ready && hasAmount));
      resultEl.dataset.value = ready && hasAmount ? String(converted.total) : "";

      if (ready) {
        // "1 JPY = 0.005805 EUR" — the live title, in whichever direction the
        // pair points, so it always says what one unit of the left side buys.
        const rate = formatNumber(converted.rate, lang, AppCurrency.decimalsFor(converted.rate));
        rateLine.innerHTML = escapeHtml(tr("conv_rate_line", lang))
          .replace("{from}", escapeHtml(converterState.from))
          .replace("{rate}", escapeHtml(rate))
          .replace("{to}", escapeHtml(converterState.to));
        rateLine.title = `${unitLabel(converterState.from)} → ${unitLabel(converterState.to)}`;
        rateLine.hidden = false;
      } else {
        rateLine.hidden = true;
      }

      // The words preview only makes sense for a Toman amount; reading a foreign
      // currency out in Toman words would be a confident wrong number.
      const toToman = converterState.to === "IRT";
      wordsEl.textContent = toToman && ready && hasAmount && !masked ? tomanToWords(Math.round(converted.total), lang) : "";
      wordsEl.hidden = !wordsEl.textContent;

      noRate.hidden = ready;
      if (!ready) noRate.textContent = tr("conv_no_rate", lang).replace("{code}", missing[0]);
      fitAmount(input);
      fitAmount(resultEl);

      // "And the same amount in…": one tappable row per unit, so the answer for
      // the Toman and USD equivalents is visible without touching a picker.
      // Toman and the dollar come first: "what is this in Toman, and in
      // dollars?" is the question the pair leaves open most of the time.
      const head = ["IRT", "USD"];
      const rows = converted.all
        .filter(row => row.code !== converterState.to)
        .sort((a, b) => {
          const ai = head.indexOf(a.code);
          const bi = head.indexOf(b.code);
          return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
        });
      othersEl.innerHTML = rows
        .map(row => {
          const unit = AppCurrency.findUnit(units, row.code);
          const name = unit ? unitName(unit) : row.code;
          const valueHtml = row.rate > 0 && hasAmount
            ? `${showAmount(row.value, row.code)} <small>${row.code}</small>`
            : "—";
          const readable = `${name}: ${row.rate > 0 && hasAmount ? `${showAmount(row.value, row.code)} ${row.code}` : "—"}`;
          return `<div class="conv-other-row" data-conv-set="${row.code}" role="button" tabindex="0" aria-label="${escapeHtml(readable)}">
            <span class="conv-other-name"><span class="conv-other-flag" aria-hidden="true">${unit && unit.flag ? unit.flag : ""}</span>${escapeHtml(name)}</span>
            <span class="conv-other-value nazanin-num">${valueHtml}</span>
          </div>`;
        })
        .join("") + (AppCurrency.findUnit(units, "GOLD18") ? `<p class="conv-hint">${tr("conv_gold_warn", lang)}</p>` : "");
    }

    let typing = null;
    input.addEventListener("input", () => {
      formatAmountTyping(input);
      // Reformatting on every keystroke is already cheap; the tiny delay just
      // keeps a long paste or an autocorrect burst from re-rendering per letter.
      clearTimeout(typing);
      typing = setTimeout(recalculate, 60);
    });
    input.addEventListener("change", recalculate);
    input.addEventListener("blur", recalculate);

    // Choosing the currency that is already on the other side swaps the pair
    // instead of leaving the same unit on both lines.
    fromSelect.addEventListener("change", () => {
      if (fromSelect.value === converterState.to) return swap();
      converterState.from = fromSelect.value;
      recalculate();
    });
    toSelect.addEventListener("change", () => {
      if (toSelect.value === converterState.from) return swap();
      converterState.to = toSelect.value;
      recalculate();
    });

    function swap() {
      const swapped = AppCurrency.swapPair(
        { from: converterState.from, to: converterState.to, amount: AppCurrency.parseAmount(input.value) },
        units
      );
      converterState.from = swapped.from;
      converterState.to = swapped.to;
      converterState.amount = swapped.amount;
      fromSelect.value = swapped.from;
      toSelect.value = swapped.to;
      input.value = swapped.amount ? formatNumber(swapped.amount, "en", 8) : "";
      recalculate();
      try { input.focus({ preventScroll: true }); } catch (_) {}
    }
    document.getElementById("btnSwapCurrencies").addEventListener("click", swap);

    // Tapping a row in "the same amount elsewhere" makes that currency the
    // target on top, so the pair follows what the user is curious about.
    const pickRow = (event) => {
      const row = event.target && event.target.closest ? event.target.closest("[data-conv-set]") : null;
      if (!row) return;
      const code = row.getAttribute("data-conv-set");
      if (!code || code === converterState.from) return;
      converterState.to = code;
      toSelect.value = code;
      recalculate();
      const card = container.querySelector(".conv-card");
      if (card && typeof card.scrollIntoView === "function") card.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    othersEl.addEventListener("click", pickRow);
    othersEl.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        pickRow(event);
      }
    });

    document.getElementById("btnFetchLiveRates").addEventListener("click", async () => {
      setButtonLoading(document.getElementById("btnFetchLiveRates"), true);
      document.getElementById("liveRateStatus").textContent = tr("conv_live_fetching", lang);
      try {
        const result = await Store.fetchLiveExchangeRates();
        showToast(tr(result.ok ? "conv_live_success" : "conv_live_err", lang));
      } finally { if (isCurrentTab("converter")) renderConverter(container); }
    });

    bindGoTabs(container);
    recalculate();
  }

  return {
    renderConverter,
  };
};
