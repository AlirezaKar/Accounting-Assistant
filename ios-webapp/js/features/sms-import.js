"use strict";

(window.AccountingFeatures ??= {}).smsImport = function ({
  closeSheet, getLang, openSheet, openTransactionModal, parseBankSms, renderCurrentTab,
  showSmsSuccess, showToast, switchTab,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, formatToman, parseDateInput, tr,
  } = window.AppI18n;

  function openSmsImportModal() {
    const lang = getLang();
    const sheet = document.getElementById("txModalSheet");
    openSheet({ className: "sms-dialog-open" });
    sheet.classList.remove("has-sticky-actions");
    sheet.innerHTML = `<div class="sheet-handle"></div>
      <div class="card-header"><h3 class="card-title">${lang === "fa" ? "ثبت سریع تراکنش از پیامک" : "Import transaction from SMS"}</h3><button type="button" class="icon-pill-btn" id="btnCloseSmsImport" aria-label="${lang === "fa" ? "بستن" : "Close"}">✕</button></div>
      <p class="words-preview">${lang === "fa" ? "متن کامل پیامک را جای‌گذاری کنید تا تراکنش و مانده کارت استخراج شود." : "Paste the complete bank SMS to extract the transaction and card balance."}</p>
      <textarea class="ios-input sms-input" id="bankSmsInput" rows="6" placeholder="${lang === "fa" ? "پیامک کامل را اینجا جای‌گذاری کنید…" : "Paste the complete SMS here…"}"></textarea>
      <details class="sms-templates">
        <summary>${tr("sms_templates_title", lang)}</summary>
        <ul>
          <li><strong>${tr("sms_template_bloom_name", lang)}</strong> ${tr("sms_template_bloom", lang)}</li>
          <li><strong>${tr("sms_template_melli_name", lang)}</strong> ${tr("sms_template_melli", lang)}</li>
          <li><strong>${tr("sms_template_numbered_name", lang)}</strong> ${tr("sms_template_numbered", lang)}</li>
          <li><strong>${tr("sms_template_generic_name", lang)}</strong> ${tr("sms_template_generic", lang)}</li>
        </ul>
      </details>
      <div class="sms-modal-actions"><button type="button" class="btn-secondary sms-paste-button" id="btnPasteBankSms">${window.uiIcon("clipboard")} ${lang === "fa" ? "جای‌گذاری از کلیپ‌بورد" : "Paste from clipboard"}</button><button type="button" class="btn-primary" id="btnImportBankSms">${lang === "fa" ? "تحلیل و ثبت تراکنش" : "Parse and save transaction"}</button>
        <button type="button" class="btn-secondary" id="btnImportBankSmsEdit">${tr("sms_save_and_edit", lang)}</button></div>
      <p class="words-preview">${tr("sms_save_and_edit_hint", lang)}</p>
      <div id="smsImportPreview" class="words-preview" aria-live="polite"></div>`;
    document.getElementById("btnCloseSmsImport").addEventListener("click", closeSheet);
    const smsInput = document.getElementById("bankSmsInput");
    const smsPreview = document.getElementById("smsImportPreview");
    // The preview mirrors what the matched template understood, so it is
    // obvious when the right bank pattern was picked.
    const updateSmsPreview = () => {
      if (!smsInput.value.trim()) {
        smsPreview.textContent = "";
        return;
      }
      let parsed;
      try { parsed = parseBankSms(smsInput.value); }
      catch (_) {
        smsPreview.textContent = tr("sms_not_recognized", lang);
        return;
      }
      const jalali = parseDateInput(parsed.iso_date).jalali_date;
      const parts = [
        `${parsed.kind === "income" ? tr("type_income", lang) : tr("type_expense", lang)} • ${formatToman(parsed.amount_toman, lang)}`,
        parsed.bank_name ? `${tr("bank_name", lang)}: ${parsed.bank_name}` : "",
        parsed.account_name ? `${tr("sms_account_name", lang)}: ${parsed.account_name}` : "",
        parsed.account_number ? `${tr("account_number", lang)}: ${parsed.account_number}` : "",
        `${tr("card_balance", lang)}: ${formatNumber(parsed.balance_rial, lang)} ${tr("sms_rial_unit", lang)}`,
        [parsed.time, jalali].filter(Boolean).join(" · ")
      ].filter(Boolean);
      smsPreview.textContent = parts.join(" · ");
    };
    smsInput.addEventListener("input", updateSmsPreview);
    smsInput.addEventListener("paste", () => setTimeout(updateSmsPreview, 0));
    document.getElementById("btnPasteBankSms").addEventListener("click", async () => {
      try { smsInput.value = await navigator.clipboard.readText(); updateSmsPreview(); }
      catch (_) { smsInput.focus(); showToast(lang === "fa" ? "دسترسی کلیپ‌بورد ممکن نیست؛ متن را جای‌گذاری کنید." : "Clipboard access unavailable; paste the SMS into the field."); }
    });
    // The account the message belongs to: matched by account number, then the
    // holder name, then the bank, and only created when nothing matches.
    // Anything the card already knows is kept.
    const resolveSmsAccount = (parsed) => {
      const cards = Store.listCmsItems("account");
      let card = null;
      if (parsed.account_number) {
        card = cards.find((item) => String(item.account_number || "") === parsed.account_number) || null;
      }
      if (!card && parsed.account_name) {
        card = cards.find((item) => item.card_holder === parsed.account_name || item.name_fa === parsed.account_name) || null;
      }
      if (!card && parsed.bank_name) {
        card = cards.find((item) => item.bank_name === parsed.bank_name) || null;
      }
      if (card) {
        return Store.saveBankCard({
          ...card,
          bank_name: card.bank_name || parsed.bank_name,
          card_holder: card.card_holder || parsed.account_name,
          account_number: card.account_number || parsed.account_number,
          balance_rial: parsed.balance_rial
        });
      }
      // Templates without a bank name (account-number-only messages) leave the
      // bank blank instead of guessing one.
      const label = parsed.account_name || parsed.bank_name ||
        `${tr("card_generic_name", lang)} ${parsed.account_number.slice(-4)}`.trim();
      return Store.saveBankCard({
        name_fa: label,
        name_en: label,
        bank_name: parsed.bank_name,
        card_holder: parsed.account_name,
        account_number: parsed.account_number,
        card_number: "",
        balance_rial: parsed.balance_rial
      });
    };

    const readSms = () => {
      try { return parseBankSms(smsInput.value); }
      catch (_) { alert(tr("sms_invalid_alert", lang)); return null; }
    };

    // Quick path: store the transaction with sensible defaults and close.
    document.getElementById("btnImportBankSms").addEventListener("click", async () => {
      const parsed = readSms();
      if (!parsed) return;
      const card = resolveSmsAccount(parsed);
      Store.saveTransaction({
        tx_type: parsed.kind === "expense" && parsed.amount_toman < 100 ? "micro" : parsed.kind,
        amount_toman: parsed.amount_toman,
        account: card.code,
        date: parsed.iso_date,
        title: "",
        merchant: "",
        tags: "",
        notes: `SMS ${parsed.time}`,
        necessity: "essential"
      });
      await Store.flush();
      closeSheet();
      showSmsSuccess();
      renderCurrentTab();
    });

    // Full path: only the facts the message actually carries are stored (amount,
    // account, date, type). Title, category, priority, merchant, tags and notes
    // stay blank, and the edit sheet opens straight away so they can be filled
    // in by hand instead of being guessed.
    document.getElementById("btnImportBankSmsEdit").addEventListener("click", async () => {
      const parsed = readSms();
      if (!parsed) return;
      const card = resolveSmsAccount(parsed);
      const saved = Store.saveTransaction({
        tx_type: parsed.kind === "expense" && parsed.amount_toman < 100 ? "micro" : parsed.kind,
        amount_toman: parsed.amount_toman,
        account: card.code,
        date: parsed.iso_date,
        title: "",
        category: "",
        necessity: "",
        merchant: "",
        tags: "",
        notes: ""
      });
      await Store.flush();
      closeSheet();
      switchTab("transactions");
      openTransactionModal(saved.tx_type, saved.id);
      // The whole point of this button is typing the parts the message did not
      // carry, so the cursor starts in the title instead of the amount.
      const titleField = document.getElementById("fTitle");
      if (titleField) {
        try { titleField.focus(); } catch (_) {}
      }
      showToast(tr("sms_created_now_edit", lang));
    });
  }

  return {
    openSmsImportModal,
  };
};
