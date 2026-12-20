"use strict";

(window.AccountingFeatures ??= {}).bankCards = function ({
  bindGoTabs, cloneUndoSnapshot, closeSheet, escapeHtml, formatAmountTyping, getLang, getMasked,
  markFieldError, openSheet, pageHeadHtml, renderCurrentTab, setButtonLoading, showToast,
  showUndoDelete,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, toEnglishDigits, tr,
  } = window.AppI18n;

  // --- Bank cards: the card face ------------------------------------------
  // The BankCards module holds the bank catalogue and the pure formatting; this
  // half paints it. A saved card is an "account" CMS item, so everything here
  // reads from Store.listCmsItems("account").
  const BankCards = window.AppBankCards;

  function favoriteCardId() {
    return Store.getSettings().favorite_card_id || "";
  }

  function cardFaceHtml(card, lang) {
    const face = BankCards.resolveFace(card);
    const masked = getMasked();
    const isFav = favoriteCardId() === card.id;
    // A number is printed in groups of four; blanks keep the shape when the
    // user only saved a Sheba or an account number.
    const numberText = face.numberGroups === 4 ? BankCards.padGroups(face.number) : face.number;
    const bankLabel = lang === "fa" ? face.bankName : face.bankNameEn || face.bankName;
    const balance = masked ? "••••••" : formatNumber(face.balanceRial, lang);
    const logo = face.logo
      ? `<img class="bank-card-logo" src="${face.logo}" alt="" style="aspect-ratio:${face.logoRatios}">`
      : `<span class="bank-card-initial" aria-hidden="true">${escapeHtml(face.initial)}</span>`;
    return `
      <div class="bank-card bank-card--${face.style}${isFav ? " is-favorite" : ""}" data-bank-card="${escapeHtml(card.id)}">
        <div class="bank-card-top">
          <div class="bank-card-brand">
            ${logo}
            <span class="bank-card-bank">${escapeHtml(bankLabel || tr("bank_cards", lang))}</span>
          </div>
          <span class="bank-card-fav" aria-hidden="true">★</span>
        </div>
        <div class="bank-card-chip" aria-hidden="true"></div>
        <div class="bank-card-number${face.numberGroups === 1 ? " is-iban" : ""}" dir="ltr">${escapeHtml(numberText)}</div>
        <div class="bank-card-balance" dir="ltr">${balance}<small>${lang === "fa" ? "ریال" : "Rial"}</small></div>
        <div class="bank-card-middle" dir="ltr">
          <span class="bank-card-label">${escapeHtml(face.dateLabel)}</span>
          <span class="bank-card-holder">${escapeHtml(face.holder || face.label || "")}</span>
        </div>
      </div>`;
  }

  function bankCardsHtml(lang) {
    const cards = Store.listCmsItems("account").filter((item) => item.code.startsWith("card") || item.card_number || item.iban || item.account_number);
    // The favourite card leads the list, the rest keep their saved order.
    const fav = favoriteCardId();
    const ordered = cards.slice().sort((a, b) => (a.id === fav ? -1 : 0) - (b.id === fav ? -1 : 0));
    return `<section class="ios-card">
      <div class="card-header"><h3 class="card-title">${tr("bank_cards", lang)}</h3>
        <button class="btn-secondary" style="width:auto" id="btnAddBankCard">${tr("card_add", lang)}</button></div>
      <p class="words-preview">${tr("cards_privacy", lang)}</p>
      ${
        ordered.length
          ? ordered
              .map(
                (card) => `
        <div class="bank-card-block" data-card-block="${escapeHtml(card.id)}">
          ${cardFaceHtml(card, lang)}
          <div class="bank-card-tools">
            <button type="button" class="btn-secondary btn-compact" data-copy-bank-card="${escapeHtml(card.id)}">${window.uiIcon("copy")} ${tr("card_share", lang)}</button>
            <button type="button" class="btn-ghost btn-compact bank-card-fav-btn" data-fav-bank-card="${escapeHtml(card.id)}" aria-pressed="${favoriteCardId() === card.id}">${tr(favoriteCardId() === card.id ? "card_fav_on" : "card_fav_set", lang)}</button>
            <button type="button" class="btn-ghost btn-compact" data-edit-bank-card="${escapeHtml(card.id)}">${tr("btn_edit", lang)}</button>
            <button type="button" class="btn-ghost btn-compact text-danger" data-delete-bank-card="${escapeHtml(card.id)}">${tr("btn_delete", lang)}</button>
          </div>
        </div>`
              )
              .join("")
          : `<p>${tr("cards_empty", lang)}</p>`
      }
    </section>`;
  }

  function bindBankCards(container, lang) {
    document.getElementById("btnAddBankCard").addEventListener("click", () => openBankCardModal());

    container.querySelectorAll("[data-copy-bank-card]").forEach((button) =>
      button.addEventListener("click", () => openCopyCardWindow(button.dataset.copyBankCard, lang))
    );

    container.querySelectorAll("[data-fav-bank-card]").forEach((button) =>
      button.addEventListener("click", async () => {
        const id = button.dataset.favBankCard;
        // Tapping the star of the card that already holds it clears it.
        const next = favoriteCardId() === id ? "" : id;
        Store.updateSetting("favorite_card_id", next);
        try { await Store.flush(); } catch (_) {}
        renderCards(container);
        showToast(tr(next ? "card_fav_toast_on" : "card_fav_toast_off", lang));
      })
    );

    container.querySelectorAll("[data-edit-bank-card]").forEach((button) => button.addEventListener("click", () => openBankCardModal(button.dataset.editBankCard)));

    container.querySelectorAll("[data-delete-bank-card]").forEach((button) => button.addEventListener("click", () => {
      if (!confirm(tr("confirm_delete", lang))) return;
      const id = button.dataset.deleteBankCard;
      const items = Store.listCmsItems("all");
      const index = items.findIndex((item) => item.id === id);
      const item = index >= 0 ? items[index] : null;
      const snapshot = cloneUndoSnapshot(item);
      const affectedAccounts = item
        ? Store.listTransactions().filter((tx) => tx.account === item.code).map((tx) => ({ id: tx.id, account: tx.account }))
        : [];
      try { Store.deleteCmsItem(id); }
      catch (error) { alert(tr(error.message, lang)); return; }
      // A deleted favourite must not leave the star pointing at nothing.
      if (favoriteCardId() === id) Store.updateSetting("favorite_card_id", "");
      renderCards(container);
      showUndoDelete(() => { if (snapshot) Store.restoreCmsItem(snapshot, index, affectedAccounts); }, lang);
    }));
  }

  // The share button: pick which fields to copy, then copy them as one block.
  // Copying is done from an explicit list instead of guessing, so a number
  // always lands on the clipboard as digits and a Sheba in upper case.
  function openCopyCardWindow(id, lang) {
    const card = Store.listCmsItems("account").find((item) => item.id === id);
    if (!card) return;
    const fields = BankCards.copyableFields(card, lang);
    const sheet = document.getElementById("txModalSheet");
    openSheet();
    // Everything except the balance starts selected: those are the fields
    // people paste into a form. The balance is money, so it is opt-in.
    const selected = new Set(fields.filter((field) => field.key !== "balance_rial").map((field) => field.key));
    const display = (field) => {
      if (field.key === "card_number") return BankCards.groupDigits(field.value);
      if (field.key === "balance_rial") return `${formatNumber(Number(field.value), lang)} ${lang === "fa" ? "ریال" : "Rial"}`;
      return field.value;
    };

    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="card-header">
        <h3 class="card-title">${escapeHtml(tr("card_share", lang))}</h3>
        <button type="button" class="icon-pill-btn" id="btnCloseCopyCard" aria-label="${escapeHtml(tr("btn_cancel", lang))}">✕</button>
      </div>
      <p class="words-preview">${escapeHtml(tr("card_copy_hint", lang))}</p>
      <div class="copy-field-list" role="group" aria-label="${escapeHtml(tr("card_share", lang))}">
        ${fields
          .map(
            (field) => `<button type="button" class="copy-field" data-copy-field="${escapeHtml(field.key)}" aria-pressed="${selected.has(field.key)}">
          <span class="copy-field-tick" aria-hidden="true">${window.uiIcon("check")}</span>
          <span class="copy-field-body"><strong>${escapeHtml(tr(field.labelKey, lang))}</strong><span>${escapeHtml(display(field))}</span></span>
        </button>`
          )
          .join("")}
      </div>
      <div class="quick-actions-row">
        <button type="button" class="btn-primary" id="btnDoCopyCard">${window.uiIcon("copy")} ${escapeHtml(tr("card_copy_action", lang))}</button>
        <button type="button" class="btn-secondary" id="btnCancelCopyCard">${escapeHtml(tr("btn_cancel", lang))}</button>
      </div>
      <div class="words-preview" style="margin-top:10px;">${escapeHtml(tr("card_copy_single_hint", lang))}</div>`;

    const close = () => closeSheet();
    document.getElementById("btnCloseCopyCard").addEventListener("click", close);
    document.getElementById("btnCancelCopyCard").addEventListener("click", close);
    sheet.querySelectorAll("[data-copy-field]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.copyField;
        if (selected.has(key)) selected.delete(key);
        else selected.add(key);
        button.setAttribute("aria-pressed", String(selected.has(key)));
      });
    });

    // A long press (or a plain tap on the value line) copies that one field:
    // the whole point of this window is that picking one thing is one tap.
    sheet.querySelectorAll(".copy-field-body span").forEach((valueEl) => {
      valueEl.addEventListener("click", async (event) => {
        event.stopPropagation();
        const key = valueEl.closest("[data-copy-field]").dataset.copyField;
        const field = fields.find((entry) => entry.key === key);
        if (!field) return;
        await copyText(field.value, lang);
      });
    });

    document.getElementById("btnDoCopyCard").addEventListener("click", async () => {
      const picked = fields.filter((field) => selected.has(field.key));
      if (!picked.length) {
        showToast(tr("card_copy_none", lang));
        return;
      }
      // One picked field is copied as the bare value, so it pastes straight
      // into a form. Several are copied with their labels, one per line, so the
      // message still says which number is which.
      const text = picked.length === 1
        ? picked[0].value
        : picked.map((field) => `${tr(field.labelKey, lang)}: ${display(field)}`).join("\n");
      const ok = await copyText(text, lang);
      if (ok) {
        close();
        showToast(tr("card_copied", lang));
      }
    });
  }

  async function copyText(text, lang) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        return true;
      }
      throw new Error("no clipboard");
    } catch (_) {
      // Older browsers and non-secure origins: a hidden field still works.
      try {
        const holder = document.createElement("textarea");
        holder.value = text;
        holder.setAttribute("readonly", "");
        holder.style.position = "fixed";
        holder.style.opacity = "0";
        document.body.appendChild(holder);
        holder.select();
        document.execCommand("copy");
        holder.remove();
        return true;
      } catch (_) {
        showToast(tr("card_copy_failed", lang));
        return false;
      }
    }
  }

  function openBankCardModal(id = null) {
    const lang = getLang();
    const card = Store.listCmsItems("account").find((item) => item.id === id) || {};
    const fields = [["name_fa", "card_name"], ["bank_name", "bank_name"], ["card_holder", "card_holder"], ["card_number", "card_number"], ["iban", "iban"], ["account_number", "account_number"]];
    const sheet = document.getElementById("txModalSheet");
    openSheet();
    // The bank decides the card's artwork, so it is picked from a list rather
    // than typed. "Other" keeps a free text box for any other bank.
    const knownBank = BankCards.findBank(card.bank_name);
    const bankChoices = BankCards.BANKS
      .map((bank) => `<button type="button" class="chip-btn${knownBank && knownBank.id === bank.id ? " active" : ""}" data-bank-choice="${bank.id}">${escapeHtml(lang === "fa" ? bank.name_fa : bank.name_en)}</button>`)
      .join("");
    const otherActive = card.bank_name && !knownBank;
    sheet.innerHTML = `<div class="sheet-handle"></div><h3>${tr("bank_cards", lang)}</h3>
      <p class="words-preview">${tr("cards_privacy", lang)}</p>
      <div class="form-group">
        <label class="form-label" for="bank_name">${tr("card_bank_pick", lang)}</label>
        <div class="filter-pills" role="group" aria-label="${escapeHtml(tr("card_bank_pick", lang))}">
          ${bankChoices}
          <button type="button" class="chip-btn${otherActive ? " active" : ""}" data-bank-choice="other">${tr("card_bank_other", lang)}</button>
        </div>
        <input class="ios-input" id="bank_bank_name" value="${escapeHtml(card.bank_name || "")}" placeholder="${tr("bank_name", lang)}" autocomplete="off" ${knownBank || !otherActive ? "hidden" : ""} />
      </div>
      ${fields.filter(([key]) => key !== "bank_name").map(([key, label]) => `<div class="form-group"><label class="form-label" for="bank_${key}">${tr(label, lang)}</label>
        <input class="ios-input" id="bank_${key}" value="${escapeHtml(card[key] || "")}" placeholder="${tr(label, lang)}" autocomplete="off" ${["card_number", "account_number"].includes(key) ? 'inputmode="numeric" dir="ltr"' : key === "iban" ? 'dir="ltr"' : ""} /></div>`).join("")}
      <div class="form-group"><label class="form-label" for="bank_balance_rial">${tr("card_balance", lang)}${card.id ? "" : " *"}</label>
        <input class="ios-input nazanin-num" id="bank_balance_rial" inputmode="numeric" dir="ltr" autocomplete="off" value="${card.id ? Number(card.balance_rial || 0).toLocaleString("en-US") : ""}" placeholder="${tr("card_balance", lang)}" ${card.id ? "" : 'required aria-required="true"'} />
        <div class="words-preview">${tr("card_balance_hint", lang)}</div></div>
      <div class="quick-actions-row"><button class="btn-primary" id="btnSaveBankCard">${tr("btn_save", lang)}</button><button class="btn-secondary" id="btnCancelBankCard">${tr("btn_cancel", lang)}</button></div>`;
    document.getElementById("btnCancelBankCard").addEventListener("click", closeSheet);

    // A picked bank writes its own name into the field the store reads, and the
    // free text box only appears for "Other".
    const bankNameInput = document.getElementById("bank_bank_name");
    let pickedBank = knownBank ? knownBank.id : otherActive ? "other" : "";
    if (knownBank) bankNameInput.value = knownBank.name_fa;
    sheet.querySelectorAll("[data-bank-choice]").forEach((chip) => {
      chip.addEventListener("click", () => {
        pickedBank = chip.dataset.bankChoice;
        sheet.querySelectorAll("[data-bank-choice]").forEach((other) => other.classList.toggle("active", other === chip));
        const bank = BankCards.BANKS.find((entry) => entry.id === pickedBank);
        if (bank) {
          bankNameInput.value = bank.name_fa;
          bankNameInput.hidden = true;
        } else {
          bankNameInput.hidden = false;
          bankNameInput.focus();
        }
      });
    });

    const balanceInput = document.getElementById("bank_balance_rial");
    balanceInput.addEventListener("input", () => formatAmountTyping(balanceInput));
    document.getElementById("btnSaveBankCard").addEventListener("click", async () => {
      const data = Object.fromEntries(fields.map(([key]) => [key, document.getElementById(`bank_${key}`).value.trim()]));
      data.bank_name = bankNameInput.value.trim();
      const rawBalance = toEnglishDigits(balanceInput.value).replace(/,/g, "").trim();
      if (!card.id && rawBalance === "") { markFieldError(balanceInput); alert(tr("card_balance_required", lang)); balanceInput.focus(); return; }
      let balance_rial;
      if (rawBalance !== "") {
        const parsedBalance = Number(rawBalance);
        if (!Number.isFinite(parsedBalance) || parsedBalance < 0) { markFieldError(balanceInput); alert(tr("card_balance_invalid", lang)); balanceInput.focus(); return; }
        balance_rial = Math.round(parsedBalance);
      }
      try { Store.saveBankCard({ ...data, ...(balance_rial !== undefined ? { balance_rial } : {}), id: card.id, code: card.code, name_en: data.name_fa }); }
      catch (error) { alert(tr(error.message, lang)); return; }
      const saveButton = document.getElementById("btnSaveBankCard");
      setButtonLoading(saveButton, true);
      try { await Store.flush(); } catch (_) { setButtonLoading(saveButton, false); return; }
      closeSheet();
      renderCurrentTab();
      showToast(tr("toast_saved", lang));
    });
  }

  function renderCards(container) {
    const lang = getLang();
    container.innerHTML = `
      ${pageHeadHtml({ title: tr("bank_cards", lang), sub: tr("cards_page_sub", lang), backTo: "more", lang })}
      ${bankCardsHtml(lang)}
    `;
    bindGoTabs(container);
    bindBankCards(container, lang);
  }

  return {
    renderCards,
  };
};
