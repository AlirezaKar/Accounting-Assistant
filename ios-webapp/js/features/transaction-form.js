"use strict";

(window.AccountingFeatures ??= {}).transactionForm = function ({ amountEntryHtml, escapeHtml, getMicroPresets }) {
  const Store = window.AppStore;
  const {
    ACCOUNTS, CATEGORIES, CUSTOM_MERCHANTS, CUSTOM_TAGS, CUSTOM_TITLES, NECESSITY_LEVELS,
    formatNumber, getCategoryMeta, tr,
  } = window.AppI18n;

  function transactionFormHtml({
    existing, prefillAmount, prefillNotes, lang, formData, txType, initDate, showDraftBanner, draftMinutesLeft,
  }) {
    const relevantCats = CATEGORIES.filter((category) => category.type === txType);
    const fallbackCatId =
      txType === "micro" ? "other_micro" : txType === "income" ? "other_income" : "other_expense";
    const preferredCat = formData?.category || (existing ? existing.category : "");
    const selectedCat = relevantCats.some((c) => c.id === preferredCat)
      ? preferredCat
      : existing && !formData
      ? preferredCat
      : relevantCats.length > 0
      ? relevantCats[0].id
      : fallbackCatId;
    // A record saved without a category (an SMS import that only knew the
    // amount) starts on an explicit blank choice instead of silently adopting
    // the first category, so the user decides.
    const catIsBlank = Boolean(existing && !formData && !preferredCat);
    const catOptionsHtml = (() => {
      const options = relevantCats.map(
        (c) => `<option value="${c.id}" ${c.id === selectedCat ? "selected" : ""}>${escapeHtml(c.icon)} ${escapeHtml(c[lang])}</option>`
      );
      if (catIsBlank) {
        options.unshift(`<option value="" selected>${tr("sel_no_category", lang)}</option>`);
      }
      if (!relevantCats.some((c) => c.id === selectedCat) && selectedCat) {
        const meta = getCategoryMeta(selectedCat);
        options.unshift(`<option value="${escapeHtml(selectedCat)}" selected>${escapeHtml(meta.icon)} ${escapeHtml(meta[lang])}</option>`);
      }
      if (!options.length) {
        options.push(`<option value="" disabled selected>${tr("sel_empty_category", lang)}</option>`);
      }
      // Always last: a way to add a category without leaving the form.
      options.push(`<option value="__create__">${tr("sel_add_category", lang)}</option>`);
      return options.join("");
    })();
    const savedCard = Store.listCmsItems("account").find((item) => item.code.startsWith("card") || item.card_number || item.iban || item.account_number);
    const selectedAcc = formData?.account || (existing ? existing.account : savedCard ? savedCard.code : "main_card");
    const selectedNec = formData?.necessity || (existing ? existing.necessity : "essential");
    const initAmount = formData
      ? formData.amount_toman || ""
      : existing
      ? existing.amount_toman
      : prefillAmount !== null
      ? prefillAmount
      : "";
    const initNotes = formData ? formData.notes || "" : existing ? existing.notes : prefillNotes || "";
    const microPresets = txType === "micro" ? getMicroPresets() : [];

    return `
      <div class="sheet-handle"></div>
      <div class="card-header" style="margin-bottom:12px;">
        <h3 class="card-title" id="activeSheetTitle" style="font-size:16px;">
          ${existing ? tr("modal_edit_title", lang) : tr("modal_add_title", lang)}
        </h3>
        <button class="icon-pill-btn" id="btnCloseModal">✕</button>
      </div>

      ${showDraftBanner ? `<div class="draft-banner" id="txDraftBanner" role="status"><span>${tr("draft_restored", lang)} · ${tr("draft_expires_in", lang)} ${formatNumber(draftMinutesLeft, lang)} ${tr("draft_minute_unit", lang)}</span><button type="button" class="draft-discard-btn" id="btnDiscardDraft">${tr("draft_discard", lang)}</button></div>` : ""}

      <!-- Segmented Type Switcher -->
      <div class="segmented-control">
        <button type="button" class="seg-btn expense ${txType === "expense" ? "active" : ""}" id="segExpense">
          − ${tr("type_expense", lang)}
        </button>
        <button type="button" class="seg-btn income ${txType === "income" ? "active" : ""}" id="segIncome">
          + ${tr("type_income", lang)}
        </button>
        <button type="button" class="seg-btn micro ${txType === "micro" ? "active" : ""}" id="segMicro">
          ${window.AppIcons.svg("bolt")} ${tr("type_micro", lang)}
        </button>
      </div>
      ${txType === "micro" ? `<div class="micro-hint">${tr("micro_hint", lang)}</div>` : ""}
      <!-- Amount first, then the title: the two things every transaction
           needs are the first two fields, above presets and labels. -->
      ${amountEntryHtml({
        id: "fAmount",
        wordsId: "fAmountWords",
        labelKey: "lbl_amount",
        value: initAmount,
        adders: txType === "micro" ? "micro" : "standard",
        lang
      })}

      <div class="form-group">
        <label class="form-label">${tr("lbl_title", lang)}</label>
        <input
          type="text"
          class="ios-input"
          id="fTitle"
          list="cmsQuickTitlesList"
          placeholder="${tr("ph_title", lang)}"
          value="${escapeHtml(formData ? formData.title || "" : existing ? existing.title : "")}"
        />
        <datalist id="cmsQuickTitlesList">
          ${CUSTOM_TITLES.map((qt) => `<option value="${escapeHtml(qt[lang] || qt.fa)}"></option>`).join("")}
        </datalist>
      </div>

      ${
        txType === "micro"
          ? `<div class="form-group micro-presets" id="microPresets">
        <div class="micro-presets-head">
          <span class="form-label">${tr("micro_presets_title", lang)}</span>
          <div class="micro-presets-tools">
            <button type="button" class="mini-link-btn" id="btnManageMicroPresets">${tr("micro_preset_manage", lang)}</button>
          </div>
        </div>
        <div class="chip-row micro-preset-chips" id="microPresetChips">
          ${microPresets
            .map(
              (preset) =>
                `<button type="button" class="chip-btn preset-chip" data-micro-preset="${escapeHtml(preset.id)}" title="${escapeHtml(preset.label)}">${escapeHtml(preset.label)}<span class="preset-amount">${formatNumber(preset.amount_toman, lang)}</span></button>`
            )
            .join("")}
          <button type="button" class="chip-btn preset-chip preset-chip-add" data-micro-preset-add="1">+ ${tr("micro_preset_add", lang)}</button>
        </div>
        <p class="micro-presets-empty" id="microPresetsEmpty" ${microPresets.length ? "hidden" : ""}>${tr("micro_presets_empty", lang)}</p>
        <div class="micro-preset-editor" id="microPresetEditor" hidden>
          <div class="micro-preset-row">
            <input type="text" class="ios-input" id="microPresetLabel" placeholder="${tr("micro_preset_label_ph", lang)}" autocomplete="off" />
            <input type="text" class="ios-input nazanin-num" id="microPresetAmount" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="${tr("micro_preset_amount_ph", lang)}" />
          </div>
          <details class="micro-preset-more" id="microPresetMore">
            <summary>${tr("micro_preset_more_fields", lang)}</summary>
            <div class="micro-preset-grid">
              <label class="micro-preset-field"><span>${tr("lbl_category", lang)}</span>
                <select class="ios-select" id="microPresetCategory">
                  <option value="">${tr("micro_preset_field_any", lang)}</option>
                  ${CATEGORIES.filter((c) => c.type === "micro")
                    .map((c) => `<option value="${escapeHtml(c.id)}">${c[lang]}</option>`)
                    .join("")}
                </select>
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_account", lang)}</span>
                <select class="ios-select" id="microPresetAccount">
                  <option value="">${tr("micro_preset_field_any", lang)}</option>
                  ${ACCOUNTS.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a[lang])}</option>`).join("")}
                </select>
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_necessity", lang)}</span>
                <select class="ios-select" id="microPresetNecessity">
                  <option value="">${tr("micro_preset_field_any", lang)}</option>
                  ${NECESSITY_LEVELS.map((n) => `<option value="${escapeHtml(n.id)}">${n[lang]}</option>`).join("")}
                </select>
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_merchant", lang)}</span>
                <input type="text" class="ios-input" id="microPresetMerchant" placeholder="${tr("ph_merchant", lang)}" autocomplete="off" />
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_tags", lang)}</span>
                <input type="text" class="ios-input" id="microPresetTags" placeholder="${tr("ph_tags", lang)}" autocomplete="off" />
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_notes", lang)}</span>
                <input type="text" class="ios-input" id="microPresetNotes" placeholder="${tr("ph_notes", lang)}" autocomplete="off" />
              </label>
            </div>
          </details>
          <p class="micro-preset-error notice-inline" id="microPresetError" data-notice role="status" aria-live="polite" hidden></p>
          <p class="micro-preset-editing" id="microPresetEditingNote" hidden></p>
          <div class="micro-preset-editor-actions">
            <button type="button" class="btn-primary btn-compact" id="btnSaveMicroPreset">${tr("micro_preset_save", lang)}</button>
            <button type="button" class="btn-secondary btn-compact" id="btnCancelMicroPresetEdit" hidden>${tr("micro_preset_cancel_edit", lang)}</button>
            <button type="button" class="btn-secondary btn-compact" id="btnUseCurrentMicroPreset">${tr("micro_preset_use_current", lang)}</button>
          </div>
          <ul class="micro-preset-manage-list" id="microPresetManageList" ${microPresets.length ? "" : "hidden"}>
            ${microPresets
              .map(
                (preset) =>
                  `<li><span>${escapeHtml(preset.label)} · ${formatNumber(preset.amount_toman, lang)}</span>
                    <button type="button" class="micro-preset-edit" data-micro-preset-edit="${escapeHtml(preset.id)}">${tr("btn_edit", lang)}</button>
                    <button type="button" class="micro-preset-delete" data-micro-preset-delete="${escapeHtml(preset.id)}">${tr("micro_preset_delete", lang)}</button></li>`
              )
              .join("")}
          </ul>
        </div>
      </div>`
          : ""
      }

      <div class="filter-selects-row form-group">
        <div>
          <label class="form-label">${tr("lbl_category", lang)}</label>
          <select class="ios-select" id="fCategory">
            ${catOptionsHtml}
          </select>
        </div>
        <div>
          <label class="form-label">${tr("lbl_account", lang)}</label>
          <select class="ios-select" id="fAccount">
            ${ACCOUNTS.length
              ? ACCOUNTS.map(
                  (a) =>
                    `<option value="${escapeHtml(a.id)}" ${a.id === selectedAcc ? "selected" : ""}>${escapeHtml(a.icon)} ${escapeHtml(a[lang])}</option>`
                ).join("")
              : `<option value="" disabled selected>${tr("sel_empty_account", lang)}</option>`}
            <option value="__create__">${tr("sel_add_account", lang)}</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("lbl_merchant", lang)}</label>
        <input
          type="text"
          class="ios-input"
          id="fMerchant"
          list="cmsMerchantsList"
          placeholder="${tr("ph_merchant", lang)}"
          value="${escapeHtml(formData ? formData.merchant || "" : existing ? existing.merchant : "")}"
        />
        <datalist id="cmsMerchantsList">
          ${CUSTOM_MERCHANTS.map((m) => `<option value="${escapeHtml(m[lang] || m.fa)}"></option>`).join("")}
        </datalist>
      </div>

      <div class="filter-selects-row form-group">
        <div>
          <label class="form-label">${tr("lbl_date", lang)}</label>
          <div style="display:flex;gap:6px;">
            <input type="text" class="ios-input nazanin-num" id="fDate" value="${escapeHtml(initDate)}" />
            <button type="button" class="icon-pill-btn" id="btnSetToday">${tr("btn_today", lang)}</button>
          </div>
        </div>
        <div>
          <label class="form-label">${tr("lbl_necessity", lang)}</label>
          <select class="ios-select" id="fNecessity">
            ${existing && !formData && !existing.necessity ? `<option value="" selected>${tr("sel_no_necessity", lang)}</option>` : ""}
            ${NECESSITY_LEVELS.map(
              (n) =>
                `<option value="${n.id}" ${n.id === selectedNec ? "selected" : ""}>${n[lang]}</option>`
            ).join("")}
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("lbl_tags", lang)}</label>
        <input
          type="text"
          class="ios-input"
          id="fTags"
          placeholder="${tr("ph_tags", lang)}"
          value="${escapeHtml(formData ? formData.tags || "" : existing ? existing.tags : "")}"
        />
        <p class="field-hint">${tr("tags_hint", lang)}</p>
        <div class="chip-row" id="fTagChips">
          ${CUSTOM_TAGS.map(
            (tg) =>
              `<button type="button" class="chip-btn tag-chip" aria-pressed="false" data-add-tag="${escapeHtml(tg[lang] || tg.fa)}">${tg.icon ? escapeHtml(tg.icon) + " " : ""}${escapeHtml(tg[lang] || tg.fa)}</button>`
          ).join("")}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("lbl_notes", lang)}</label>
        <textarea class="ios-textarea" id="fNotes" rows="2" placeholder="${tr("ph_notes", lang)}">${escapeHtml(initNotes)}</textarea>
      </div>

      <div class="sheet-warning notice-inline" id="txDuplicateWarning" data-notice role="alert" hidden>
        <strong class="sheet-warning-title">${tr("dup_warning_title", lang)}</strong>
        <p class="sheet-warning-text" id="txDuplicateWarningText"></p>
        <div class="sheet-warning-actions">
          <button type="button" class="btn-primary" id="btnSaveDuplicate">${tr("dup_save_anyway", lang)}</button>
          <button type="button" class="btn-secondary" id="btnDismissDuplicate">${tr("dup_dismiss", lang)}</button>
        </div>
      </div>

      <div class="sheet-footer">
        <div class="quick-actions-row sheet-actions">
          <button type="button" class="btn-primary" id="btnSubmitTx">${tr("btn_save", lang)}</button>
          <button type="button" class="btn-secondary" id="btnCancelTx">${tr("btn_cancel", lang)}</button>
        </div>
      </div>
    `;
  }

  return { transactionFormHtml };
};
