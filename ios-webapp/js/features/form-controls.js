"use strict";

(window.AccountingFeatures ??= {}).formControls = function ({
  bindNoticeCloses, clearGlyph, getLang,
}) {

  const {
    toEnglishDigits, tomanToWords, tr,
  } = window.AppI18n;

  function setButtonLoading(button, loading) {
    if (!button) return;
    button.disabled = Boolean(loading);
    button.classList.toggle("is-loading", Boolean(loading));
    if (loading) button.setAttribute("aria-busy", "true");
    else button.removeAttribute("aria-busy");
  }

  function markFieldError(element) {
    if (!element) return;
    element.setAttribute("aria-invalid", "true");
    const clear = () => element.removeAttribute("aria-invalid");
    element.addEventListener("input", clear, { once: true });
    element.addEventListener("change", clear, { once: true });
  }

  // Live thousand separators (1,234,567) while typing an amount.
  // Reformats the field in place — normalizing Persian/Arabic digits —
  // while keeping the caret after the same digit it was after.
  function formatAmountTyping(input) {
    if (!input) return;
    const raw = toEnglishDigits(input.value);
    const caret = input.selectionStart;
    const keptBefore = caret === null || caret === undefined
      ? null
      : (raw.slice(0, caret).match(/[\d.]/g) || []).length;
    const cleaned = raw.replace(/[^\d.]/g, "");
    const dot = cleaned.indexOf(".");
    let intPart = dot === -1 ? cleaned : cleaned.slice(0, dot);
    const fracPart = dot === -1 ? null : cleaned.slice(dot + 1).replace(/\./g, "");
    intPart = intPart.replace(/^0+(?=\d)/, "");
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const formatted = fracPart === null ? grouped : `${grouped}.${fracPart}`;
    if (input.value === formatted) return;
    input.value = formatted;
    if (keptBefore !== null && document.activeElement === input) {
      let pos = formatted.length;
      if (keptBefore === 0) {
        pos = 0;
      } else {
        let seen = 0;
        for (let i = 0; i < formatted.length; i++) {
          if (/[\d.]/.test(formatted[i])) {
            seen++;
            if (seen >= keptBefore) { pos = i + 1; break; }
          }
        }
      }
      try { input.setSelectionRange(pos, pos); } catch (_) {}
    }
  }

  // --- One-tap clear (×) for every text field -------------------------------
  // Each text field is wrapped in a `.clearable-field` span that hosts a small
  // round × button. The button is positioned with logical (inline-start/end)
  // properties, and the wrapper copies the field's own `dir`, so the × always
  // sits at the end of the text: on the left in a Persian (RTL) field, on the
  // right in an English (LTR) field, and on the right for values that are
  // explicitly LTR (card number, IBAN, colour code) even inside the RTL layout.
  const CLEARABLE_FIELDS = "input.ios-input, textarea.ios-textarea";
  const CLEAR_SKIP_TYPES = ["password", "hidden", "checkbox", "radio", "file", "range", "color", "submit", "reset", "button", "image"];

  function installFieldClearButtons(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const fields = Array.from(scope.querySelectorAll(CLEARABLE_FIELDS)).filter(
      (field) => field && !field.closest(".clearable-field")
    );
    fields.forEach((field) => {
      if (field.dataset.clearReady === "1") return;
      if (field.hasAttribute("data-no-clear")) return;
      if (field.disabled || field.readOnly) return;
      const type = String(field.getAttribute("type") || "text").toLowerCase();
      if (CLEAR_SKIP_TYPES.includes(type)) return;
      const parent = field.parentNode;
      if (!parent) return;

      const isMultiline = field.tagName === "TEXTAREA";
      const wrap = document.createElement("span");
      wrap.className = `clearable-field${isMultiline ? " is-multiline" : ""}`;
      // The × sits at the end of the text, so the wrapper follows the field's own
      // writing direction: dir="ltr" (card numbers, IBAN, hex colours) puts it on
      // the right even in the Persian RTL layout, everything else inherits.
      let fieldDir = String(field.getAttribute("dir") || "").toLowerCase();
      if (fieldDir !== "ltr" && fieldDir !== "rtl") {
        try {
          const computedDir = window.getComputedStyle(field).direction;
          if (computedDir === "ltr" || computedDir === "rtl") fieldDir = computedDir;
        } catch (_) {}
      }
      if (fieldDir === "ltr" || fieldDir === "rtl") wrap.setAttribute("dir", fieldDir);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "field-clear-btn";
      btn.tabIndex = -1;
      btn.setAttribute("aria-label", tr("field_clear", getLang()));
      btn.title = tr("field_clear", getLang());
      btn.innerHTML = clearGlyph();

      // Moving a field in the DOM blurs it, so remember the caret and put it
      // back: a sheet that focuses a field on open must keep that focus.
      const focused = document.activeElement === field;
      const caretStart = focused ? field.selectionStart : null;
      const caretEnd = focused ? field.selectionEnd : null;
      parent.insertBefore(wrap, field);
      wrap.appendChild(field);
      wrap.appendChild(btn);
      field.dataset.clearReady = "1";
      if (focused) {
        try { field.focus({ preventScroll: true }); } catch (_) { try { field.focus(); } catch (_) {} }
        if (caretStart !== null && caretEnd !== null) {
          try { field.setSelectionRange(caretStart, caretEnd); } catch (_) {}
        }
      }

      const sync = () => {
        const filled = String(field.value || "").length > 0;
        wrap.classList.toggle("is-filled", filled);
        btn.tabIndex = filled ? 0 : -1;
      };
      field.addEventListener("input", sync);
      field.addEventListener("change", sync);

      // Pressing the × must not take the caret (or the iOS keyboard) away from
      // the field. The press itself is swallowed and clears the box, so it works
      // even where a click would be suppressed; the click handler covers
      // keyboard activation and browsers without pointer events. Whichever runs
      // second finds an empty box and does nothing.
      const clearField = () => {
        if (field.value === "") return;
        field.value = "";
        // The same events a real edit fires, so the words preview, the draft and
        // any validation clear along with the text.
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
        sync();
        try { field.focus({ preventScroll: true }); } catch (_) { try { field.focus(); } catch (_) {} }
      };
      btn.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        clearField();
      });
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        clearField();
      });

      sync();
    });
  }

  // Panels and sheets are re-rendered as HTML strings, so new fields are picked
  // up as they appear instead of every renderer having to remember to call this.
  function watchFieldClearButtons() {
    installFieldClearButtons(document);
    bindNoticeCloses(document);
    if (typeof MutationObserver !== "function") return;
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      const run = () => {
        queued = false;
        installFieldClearButtons(document);
        bindNoticeCloses(document);
      };
      // A zero-delay timer coalesces every mutation of one render into a single
      // scan, and is cancelled cleanly when the page is torn down.
      setTimeout(run, 0);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // --- Shared amount entry --------------------------------------------------
  // Every form that asks for a Toman amount (transaction, goal, goal entry) is
  // built from these pieces, so the additive shortcuts, the zero multipliers
  // and the words preview stay exactly the same everywhere.
  const AMOUNT_ADDERS = {
    standard: [
      { value: 1000, labelKey: "add_k" },
      { value: 1000000, labelKey: "add_m" },
      { value: 100000, text: "+100k" },
      { value: 500000, text: "+500k" },
      { value: 1000000, text: "+1M" }
    ],
    micro: [
      { value: 5000, labelKey: "micro_add_5k" },
      { value: 10000, labelKey: "micro_add_10k" },
      { value: 20000, labelKey: "micro_add_20k" },
      { value: 50000, labelKey: "micro_add_50k" }
    ]
  };

  const AMOUNT_MULTIPLIERS = [
    { factor: 1000, labelKey: "amount_x1000", hintKey: "amount_x1000_hint" },
    { factor: 1000000, labelKey: "amount_x1000000", hintKey: "amount_x1000000_hint" }
  ];

  function amountEntryHtml(opts) {
    const lang = opts.lang || getLang();
    const adders = AMOUNT_ADDERS[opts.adders === "micro" ? "micro" : "standard"];
    const numeric = Number(opts.value);
    const hasValue = opts.value !== "" && opts.value !== null && opts.value !== undefined && !isNaN(numeric) && numeric > 0;
    return `
      <div class="form-group amount-field">
        <div class="amount-entry">
          <label class="form-label" for="${opts.id}">${tr(opts.labelKey || "lbl_amount", lang)}</label>
          <input
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            enterkeyhint="done"
            aria-describedby="${opts.wordsId}"
            class="ios-input nazanin-num"
            id="${opts.id}"
            placeholder="${tr("ph_amount", lang)}"
            value="${hasValue ? numeric.toLocaleString("en-US") : ""}"
          />
          <div class="words-preview" id="${opts.wordsId}">${hasValue ? tomanToWords(numeric, lang) : ""}</div>
        </div>
        <div class="chip-row">
          ${adders
            .map(
              (adder) =>
                `<button type="button" class="chip-btn" data-amount-add="${opts.id}" data-amount-value="${adder.value}">${
                  adder.labelKey ? tr(adder.labelKey, lang) : adder.text
                }</button>`
            )
            .join("\n          ")}
        </div>
        <div class="chip-row chip-row-zeros" aria-label="${tr("amount_zeros_aria", lang)}">
          ${AMOUNT_MULTIPLIERS.map(
            (mul) =>
              `<button type="button" class="chip-btn" data-amount-multiply="${opts.id}" data-amount-factor="${mul.factor}" title="${tr(mul.hintKey, lang)}">${tr(mul.labelKey, lang)}</button>`
          ).join("\n          ")}
        </div>
      </div>`;
  }

  // Wires one amount box: typing reformats with thousand separators and updates
  // the words, the additive chips add to whatever is already there, and the
  // multiplier chips append three or six zeros.
  function bindAmountEntry(sheet, opts) {
    const lang = opts.lang || getLang();
    const input = document.getElementById(opts.id);
    if (!input) return null;
    const wordsEl = opts.wordsId ? document.getElementById(opts.wordsId) : null;
    const readAmount = () => {
      const value = parseFloat(toEnglishDigits(input.value).replace(/,/g, "").trim());
      return !isNaN(value) && value > 0 ? value : 0;
    };
    const paintWords = () => {
      const value = readAmount();
      if (wordsEl) wordsEl.textContent = value > 0 ? tomanToWords(value, lang) : "";
    };
    const applyAmount = (next, refocus) => {
      const rounded = Math.max(0, Math.round(next));
      input.value = rounded > 0 ? rounded.toLocaleString("en-US") : "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      paintWords();
      if (refocus) {
        try { input.focus(); } catch (_) {}
      }
    };

    input.addEventListener("input", () => {
      formatAmountTyping(input);
      paintWords();
    });

    const scope = sheet && sheet.querySelectorAll ? sheet : document;
    scope.querySelectorAll(`[data-amount-add="${opts.id}"]`).forEach((btn) => {
      btn.addEventListener("click", () => {
        applyAmount(readAmount() + Number(btn.getAttribute("data-amount-value")), false);
      });
    });
    scope.querySelectorAll(`[data-amount-multiply="${opts.id}"]`).forEach((btn) => {
      btn.addEventListener("click", () => {
        applyAmount(readAmount() * Number(btn.getAttribute("data-amount-factor")), true);
      });
    });

    paintWords();
    return { input, wordsEl, readAmount, applyAmount, paintWords };
  }

  return {
    amountEntryHtml, bindAmountEntry, formatAmountTyping, markFieldError,
    setButtonLoading, watchFieldClearButtons,
  };
};
