"use strict";

(window.AccountingFeatures ??= {}).catalog = function ({
  bindGoTabs, cloneUndoSnapshot, deleteIconSvg, editIconSvg, escapeHtml, formatAmountTyping,
  getLang, getMasked, getMicroPresets, markFieldError, normalizeHexColor, pageHeadHtml,
  saveMicroPresets, setButtonLoading, showToast, showUndoDelete,
}) {

  const Store = window.AppStore;
  const {
    ACCOUNTS, CATEGORIES, NECESSITY_LEVELS, formatNumber, toEnglishDigits, tr,
  } = window.AppI18n;

  // --- CMS (Categories & Custom Data Manager) View ---
  // Each tab is one model. Instead of a form permanently parked on the page,
  // the tab shows a single "new item" button (plus the list of saved items);
  // the button opens the same field-aware window the transaction form uses.
  let cmsGroupFilter = "expense_category";

  const CMS_GROUP_TYPES = [
    "expense_category",
    "income_category",
    "micro_category",
    "micro_preset",
    "account",
    "necessity",
    "merchant",
    "tag",
    "quick_title"
  ];

  // Micro presets are saved in settings rather than as CMS rows, so the CMS tab
  // adapts their records to (and from) a row-shaped item.
  function presetToCmsItem(preset) {
    return {
      id: preset.id,
      group_type: "micro_preset",
      code: preset.id,
      name_fa: preset.label,
      name_en: preset.label,
      icon: "☕",
      color: "#10B981",
      amount_toman: preset.amount_toman,
      category: preset.category || "",
      account: preset.account || "",
      necessity: preset.necessity || "",
      merchant: preset.merchant || "",
      tags: preset.tags || "",
      notes: preset.notes || ""
    };
  }

  function cmsGroupItems(groupType) {
    if (groupType === "micro_preset") return getMicroPresets().map(presetToCmsItem);
    return Store.listCmsItems(groupType);
  }

  function getCmsGroupLabel(gtype, lang) {
    const map = {
      expense_category: "cms_group_expense_cat",
      income_category: "cms_group_income_cat",
      micro_category: "cms_group_micro_cat",
      account: "cms_group_account",
      necessity: "cms_group_necessity",
      merchant: "cms_group_merchant",
      tag: "cms_group_tag",
      quick_title: "cms_group_quick_title",
      micro_preset: "cms_group_micro_preset"
    };
    return tr(map[gtype] || gtype, lang);
  }

  // Short model summary shown under each saved row (accounts carry the most).
  function cmsItemDetail(item, lang) {
    if (item.group_type === "micro_preset") {
      const parts = [`${formatNumber(Number(item.amount_toman) || 0, lang)} ${lang === "fa" ? "تومان" : "Toman"}`];
      const category = CATEGORIES.find((c) => c.id === item.category);
      const account = ACCOUNTS.find((a) => a.id === item.account);
      if (category) parts.push(category[lang] || category.fa);
      if (account) parts.push(account[lang] || account.fa);
      if (item.merchant) parts.push(item.merchant);
      return parts.join(" · ");
    }
    if (item.group_type !== "account") return "";
    const parts = [];
    if (item.bank_name) parts.push(item.bank_name);
    const digits = item.card_number || item.account_number || "";
    if (digits) parts.push(`•••• ${String(digits).slice(-4)}`);
    if (item.iban) parts.push(`IR•••• ${String(item.iban).slice(-4)}`);
    if (item.balance_rial !== undefined && item.balance_rial !== "") {
      parts.push(`${getMasked() ? "••••••" : formatNumber(Number(item.balance_rial) || 0, lang)} ${lang === "fa" ? "ریال" : "Rial"}`);
    }
    return parts.join(" · ");
  }

  function renderCms(container) {
    const lang = getLang();
    const curGroup = cmsGroupFilter;
    const isPresetGroup = curGroup === "micro_preset";
    const filtered = cmsGroupItems(curGroup);

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("cms_title", lang), sub: tr("more_cms_sub", lang), backTo: "more", lang })}
      <div class="cms-subnav" role="tablist" aria-label="${tr("cms_title", lang)}">
        ${CMS_GROUP_TYPES.map((g) => `<button type="button" role="tab" aria-selected="${g === curGroup}" class="chip-btn ${g === curGroup ? "active" : ""}" data-cms-page="${g}">${getCmsGroupLabel(g, lang)}</button>`).join("")}
      </div>
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${getCmsGroupLabel(curGroup, lang)}</h3>
          ${isPresetGroup ? "" : `<button class="icon-pill-btn" id="btnResetCmsDefaults">${tr("cms_btn_reset_defaults", lang)}</button>`}
        </div>
        <p class="card-desc">${tr(isPresetGroup ? "cms_presets_sub" : "cms_subtitle", lang)}</p>
        <button type="button" class="btn-primary" id="btnAddCmsItem">＋ ${tr("cms_btn_new_item", lang)}</button>
      </div>

      <div class="ios-card">
        <div class="section-label">${getCmsGroupLabel(curGroup, lang)}</div>
        ${
          filtered.length
            ? `<div class="fx-grid">${filtered
                .map((item) => {
                  const detail = cmsItemDetail(item, lang);
                  const subline = detail
                    ? `<div class="fx-rate-sub" style="color:${item.color || "var(--text-secondary)"}">${escapeHtml(detail)}</div>`
                    : "";
                  return `
              <div class="fx-row-card">
                <div class="fx-left">
                  <span class="fx-flag" style="font-size:20px;">${escapeHtml(item.icon || "—")}</span>
                  <div>
                    <div class="fx-name">${escapeHtml(item.name_fa)} ${
                      item.name_en && item.name_en !== item.name_fa
                        ? `<small style="color:var(--text-secondary)">(${escapeHtml(item.name_en)})</small>`
                        : ""
                    }</div>
                    ${subline}
                  </div>
                </div>
                <div class="tx-icon-actions">
                  <button type="button" class="icon-action-btn" data-edit-cms="${item.id}" title="${tr("btn_edit", lang)}" aria-label="${tr("btn_edit", lang)}">${editIconSvg()}</button>
                  <button type="button" class="icon-action-btn danger" data-del-cms="${item.id}" title="${tr("btn_delete", lang)}" aria-label="${tr("btn_delete", lang)}">${deleteIconSvg()}</button>
                </div>
              </div>`;
                })
                .join("")}</div>`
            : `<p class="card-desc" id="cmsEmptyGroup">${tr("cms_empty_group", lang)}</p>`
        }
      </div>
    `;

    bindGoTabs(container);

    const btnResetCms = document.getElementById("btnResetCmsDefaults");
    if (btnResetCms) {
      btnResetCms.addEventListener("click", () => {
        Store.resetDefaultCmsItems();
        showToast(tr("toast_saved", lang));
        renderCms(container);
      });
    }

    document.getElementById("btnAddCmsItem").addEventListener("click", () => {
      openCmsItemForm({ groupType: curGroup, onSaved: () => renderCms(container) });
    });

    container.querySelectorAll("[data-cms-page]").forEach((button) => {
      button.addEventListener("click", () => {
        cmsGroupFilter = button.dataset.cmsPage;
        renderCms(container);
      });
    });

    container.querySelectorAll("[data-edit-cms]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-edit-cms");
        const item = isPresetGroup
          ? cmsGroupItems("micro_preset").find((x) => x.id === id)
          : Store.listCmsItems("all").find((x) => x.id === id);
        if (!item) return;
        openCmsItemForm({ groupType: isPresetGroup ? "micro_preset" : item.group_type, item, onSaved: () => renderCms(container) });
      });
    });

    container.querySelectorAll("[data-del-cms]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-cms");
        if (isPresetGroup) {
          if (!window.confirm(tr("confirm_delete", lang))) return;
          saveMicroPresets(getMicroPresets().filter((preset) => preset.id !== id));
          showToast(tr("micro_preset_removed_toast", lang));
          renderCms(container);
          return;
        }
        if (window.confirm(tr("confirm_delete", lang))) {
          const items = Store.listCmsItems("all");
          const index = items.findIndex((item) => item.id === id);
          const item = index >= 0 ? items[index] : null;
          const snapshot = cloneUndoSnapshot(item);
          const affectedAccounts = item && item.group_type === "account"
            ? Store.listTransactions().filter((tx) => tx.account === item.code).map((tx) => ({ id: tx.id, account: tx.account }))
            : [];
          try { Store.deleteCmsItem(id); } catch (error) { alert(tr(error.message, lang)); return; }
          renderCms(container);
          showUndoDelete(() => { if (snapshot) Store.restoreCmsItem(snapshot, index, affectedAccounts); }, lang);
        }
      });
    });
  }

  // --- Shared item window (category / account / tag / any CMS list) ---------
  // Each list owns its own model: a category is just a name, icon and colour,
  // while an account also carries bank, holder, card, IBAN, account number and
  // balance. The window renders the fields for the type it is handed, so the
  // transaction form and the CMS manager both create full records.
  const QUICK_CREATE_GLYPHS = ["🛒", "🍔", "🏠", "🚗", "💊", "🎬", "📚", "💼", "💳", "🎁", "📈", "✨"];
  const QUICK_CREATE_COLORS = ["#10B981", "#F59E0B", "#3B82F6", "#8B5CF6", "#EC4899", "#14B8A6", "#EF4444", "#64748B"];

  // Extra model fields, per list type. Kept declarative so adding a field to a
  // model is one entry here (rendered, filled, validated and saved generically).
  const CMS_MODEL_FIELDS = {
    account: [
      { key: "bank_name", labelKey: "bank_name", type: "text" },
      { key: "card_holder", labelKey: "card_holder", type: "text" },
      { key: "card_number", labelKey: "card_number", type: "text", ltr: true, numeric: true, maxlength: 16 },
      { key: "iban", labelKey: "iban", type: "text", ltr: true, maxlength: 26 },
      { key: "account_number", labelKey: "account_number", type: "text", ltr: true, numeric: true, maxlength: 34 },
      { key: "balance_rial", labelKey: "card_balance", type: "amount", hintKey: "card_balance_hint" }
    ],
    // Micro presets carry a label + amount (both required) and the optional
    // transaction fields a one-tap preset may fill in.
    micro_preset: [
      { key: "amount_toman", labelKey: "lbl_amount", type: "amount" },
      { key: "category", labelKey: "lbl_category", type: "select", source: "micro_category" },
      { key: "account", labelKey: "lbl_account", type: "select", source: "account" },
      { key: "necessity", labelKey: "lbl_necessity", type: "select", source: "necessity" },
      { key: "merchant", labelKey: "lbl_merchant", type: "text" },
      { key: "tags", labelKey: "lbl_tags", type: "text" },
      { key: "notes", labelKey: "lbl_notes", type: "text" }
    ]
  };

  // Per-type shape: tags and presets have no English title or glyph/colour.
  const CMS_MODEL_SHAPE = {
    tag: { englishTitle: false, visuals: false },
    micro_preset: { englishTitle: false, visuals: false }
  };

  function cmsModelShape(groupType) {
    return CMS_MODEL_SHAPE[groupType] || { englishTitle: true, visuals: true };
  }

  function cmsModelFields(groupType) {
    return CMS_MODEL_FIELDS[groupType] || [];
  }

  function cmsModelHasVisuals(groupType) {
    return cmsModelShape(groupType).visuals;
  }

  // Options for a select-type field inside the window.
  function cmsFieldOptions(source, lang) {
    if (source === "account") return ACCOUNTS.map((a) => ({ value: a.id, label: a[lang] || a.fa }));
    if (source === "necessity") return NECESSITY_LEVELS.map((n) => ({ value: n.id, label: n[lang] || n.fa }));
    return CATEGORIES.filter((c) => c.type === "micro").map((c) => ({ value: c.id, label: c[lang] || c.fa }));
  }

  let quickCreateState = {
    groupType: "expense_category",
    editing: null,
    icon: QUICK_CREATE_GLYPHS[0],
    color: QUICK_CREATE_COLORS[0],
    titleKey: "",
    onSaved: null
  };

  function quickCreateGroupType(kind, txType) {
    return {
      category: txType === "micro" ? "micro_category" : txType === "income" ? "income_category" : "expense_category",
      account: "account",
      tag: "tag"
    }[kind] || "expense_category";
  }

  function quickCreateTitleKey(kind) {
    return kind === "account" ? "quick_create_account" : kind === "tag" ? "quick_create_tag" : "quick_create_category";
  }

  // Any "#rgb"/"#rrggbb"/"rrggbb" (optionally without the hash) becomes a real
  // colour; anything else returns "", so the form can say "not a colour" instead
  // of silently saving black. Lower-case, the one form the store keeps.
  function normalizeCmsHexColor(value) {
    const raw = toEnglishDigits(String(value || "")).trim().replace(/\s+/g, "").toLowerCase();
    if (!/^#?[0-9a-f]{3}([0-9a-f]{3})?$/.test(raw)) return "";
    return normalizeHexColor(raw.startsWith("#") ? raw : `#${raw}`, "");
  }

  // The icon may be a preset glyph or anything the user typed/pasted; it is kept
  // to a couple of grapheme-ish characters so a stray sentence cannot become a
  // category's "icon" and break every row that prints it.
  function normalizeCustomIcon(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const segments = typeof Intl !== "undefined" && Intl.Segmenter
      ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (part) => part.segment)
      : Array.from(text);
    return segments.slice(0, 4).join("");
  }

  function renderQuickCreateChoices() {
    const lang = getLang();
    const icons = document.getElementById("quickCreateIcons");
    // A custom glyph is not in the grid, so it gets its own selected tile, first:
    // the picker then always shows the icon that will actually be saved.
    const customIcon = quickCreateState.icon && !QUICK_CREATE_GLYPHS.includes(quickCreateState.icon) ? quickCreateState.icon : "";
    if (icons) {
      icons.innerHTML = (customIcon
        ? `<button type="button" class="quick-create-swatch active is-custom" data-quick-icon="${escapeHtml(customIcon)}" aria-pressed="true">${escapeHtml(customIcon)}</button>`
        : "") + QUICK_CREATE_GLYPHS.map(
        (glyph) =>
          `<button type="button" class="quick-create-swatch${glyph === quickCreateState.icon ? " active" : ""}" data-quick-icon="${escapeHtml(glyph)}" aria-pressed="${glyph === quickCreateState.icon}">${escapeHtml(glyph)}</button>`
      ).join("");
      icons.querySelectorAll("[data-quick-icon]").forEach((btn) => {
        btn.addEventListener("click", () => {
          quickCreateState.icon = btn.getAttribute("data-quick-icon");
          const field = document.getElementById("quickCreateIconCustom");
          if (field) field.value = quickCreateState.icon;
          renderQuickCreateChoices();
        });
      });
    }
    const iconField = document.getElementById("quickCreateIconCustom");
    if (iconField && document.activeElement !== iconField) iconField.value = quickCreateState.icon || "";
    const iconClear = document.getElementById("btnQuickCreateIconClear");
    if (iconClear) iconClear.textContent = tr("quick_create_icon_clear", lang);

    const colors = document.getElementById("quickCreateColors");
    // Same for a hand-picked colour: it joins the swatch row so the chosen colour
    // is visible where the ready-made ones are.
    const customColor = quickCreateState.color && !QUICK_CREATE_COLORS.includes(quickCreateState.color) ? quickCreateState.color : "";
    if (colors) {
      colors.innerHTML = (customColor
        ? `<button type="button" class="quick-create-dot active is-custom" style="--dot:${escapeHtml(customColor)}" data-quick-color="${escapeHtml(customColor)}" aria-label="${escapeHtml(customColor)}" aria-pressed="true"></button>`
        : "") + QUICK_CREATE_COLORS.map(
        (color) =>
          `<button type="button" class="quick-create-dot${color === quickCreateState.color ? " active" : ""}" style="--dot:${color}" data-quick-color="${color}" aria-label="${color}" aria-pressed="${color === quickCreateState.color}"></button>`
      ).join("");
      colors.querySelectorAll("[data-quick-color]").forEach((btn) => {
        btn.addEventListener("click", () => {
          quickCreateState.color = btn.getAttribute("data-quick-color");
          syncColorInputs();
          renderQuickCreateChoices();
        });
      });
    }
    syncColorInputs();
  }

  // The wheel and the hex box both show the colour that is currently chosen, so
  // it is obvious what the item will look like before Save.
  function syncColorInputs() {
    const picker = document.getElementById("quickCreateColorPicker");
    const hex = document.getElementById("quickCreateColorHex");
    const color = quickCreateState.color || QUICK_CREATE_COLORS[0];
    if (picker && /^#[0-9a-f]{6}$/i.test(color)) picker.value = color.toLowerCase();
    if (hex && document.activeElement !== hex) hex.value = color.toUpperCase();
    const pickText = document.getElementById("quickCreateColorPickText");
    if (pickText) pickText.textContent = tr("quick_create_color_custom", getLang());
  }

  // Wire the wheel, the hex box and the "no icon" button once; they act on the
  // shared state, so re-rendering the grid never rebinds them.
  function bindQuickCreateCustomInputs() {
    const iconField = document.getElementById("quickCreateIconCustom");
    if (iconField && iconField.dataset.bound !== "1") {
      iconField.dataset.bound = "1";
      iconField.addEventListener("input", () => {
        const glyph = normalizeCustomIcon(iconField.value);
        quickCreateState.icon = glyph;
        renderQuickCreateChoices();
        // Typing kept the field focused, but the caret must stay at the end of
        // what was typed rather than jumping when the grid re-renders.
        if (document.activeElement !== iconField) iconField.focus({ preventScroll: true });
      });
    }
    const iconClear = document.getElementById("btnQuickCreateIconClear");
    if (iconClear && iconClear.dataset.bound !== "1") {
      iconClear.dataset.bound = "1";
      iconClear.addEventListener("click", () => {
        quickCreateState.icon = "";
        const field = document.getElementById("quickCreateIconCustom");
        if (field) field.value = "";
        renderQuickCreateChoices();
      });
    }
    const picker = document.getElementById("quickCreateColorPicker");
    if (picker && picker.dataset.bound !== "1") {
      picker.dataset.bound = "1";
      picker.addEventListener("input", () => {
        quickCreateState.color = String(picker.value || "").toLowerCase();
        const hex = document.getElementById("quickCreateColorHex");
        if (hex) hex.value = quickCreateState.color;
        hideQuickCreateColorError();
        renderQuickCreateChoices();
      });
    }
    const hex = document.getElementById("quickCreateColorHex");
    const applyHex = () => {
      const value = hex ? hex.value : "";
      if (!String(value).trim()) {
        hideQuickCreateColorError();
        return;
      }
      const color = normalizeCmsHexColor(value);
      if (!color) {
        showQuickCreateColorError(tr("quick_create_color_invalid", getLang()));
        return;
      }
      hideQuickCreateColorError();
      quickCreateState.color = color;
      renderQuickCreateChoices();
    };
    if (hex && hex.dataset.bound !== "1") {
      hex.dataset.bound = "1";
      hex.addEventListener("change", applyHex);
      hex.addEventListener("blur", applyHex);
      hex.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          applyHex();
        }
      });
    }
    const add = document.getElementById("btnQuickCreateColorAdd");
    if (add && add.dataset.bound !== "1") {
      add.dataset.bound = "1";
      add.addEventListener("click", () => {
        applyHex();
        if (quickCreateState.color) renderQuickCreateChoices();
      });
    }
  }

  function showQuickCreateColorError(message) {
    const error = document.getElementById("quickCreateColorError");
    if (!error) return;
    error.textContent = message;
    error.hidden = false;
  }

  function hideQuickCreateColorError() {
    const error = document.getElementById("quickCreateColorError");
    if (error) error.hidden = true;
  }

  // Renders the extra inputs that belong to the model being created/edited.
  function renderQuickCreateModelFields(values) {
    const lang = getLang();
    const host = document.getElementById("quickCreateExtraFields");
    if (!host) return;
    const fields = cmsModelFields(quickCreateState.groupType);
    host.innerHTML = fields
      .map((field) => {
        const label = tr(field.labelKey, lang);
        const attrs = [
          field.ltr ? 'dir="ltr"' : "",
          field.numeric ? 'inputmode="numeric"' : "",
          field.maxlength ? `maxlength="${field.maxlength}"` : ""
        ].filter(Boolean).join(" ");
        const raw = values && values[field.key] !== undefined && values[field.key] !== null ? String(values[field.key]) : "";
        if (field.type === "select") {
          const options = cmsFieldOptions(field.source, lang)
            .map((option) => `<option value="${escapeHtml(option.value)}" ${option.value === raw ? "selected" : ""}>${escapeHtml(option.label)}</option>`)
            .join("");
          const select = `<select class="ios-select" id="qc_${field.key}"><option value="">${tr("cms_field_any", lang)}</option>${options}</select>`;
          return `<div class="form-group quick-create-field"><label class="form-label" for="qc_${field.key}">${label}</label>${select}</div>`;
        }
        const shown = field.type === "amount" && raw !== "" ? Number(raw).toLocaleString("en-US") : raw;
        const input = `<input class="ios-input${field.type === "amount" ? " nazanin-num" : ""}" id="qc_${field.key}" type="text" autocomplete="off" value="${escapeHtml(shown)}" placeholder="${escapeHtml(label)}" ${attrs} />`;
        return `<div class="form-group quick-create-field"><label class="form-label" for="qc_${field.key}">${label}</label>${input}${
          field.hintKey ? `<div class="quick-create-hint">${tr(field.hintKey, lang)}</div>` : ""
        }</div>`;
      })
      .join("");
    host.querySelectorAll(".quick-create-field input.nazanin-num").forEach((input) => {
      input.addEventListener("input", () => formatAmountTyping(input));
    });
  }

  function closeQuickCreate() {
    const overlay = document.getElementById("quickCreateOverlay");
    if (overlay) overlay.hidden = true;
    const iconField = document.getElementById("quickCreateIconCustom");
    if (iconField) iconField.value = "";
    hideQuickCreateColorError();
    quickCreateState = {
      groupType: "expense_category",
      editing: null,
      icon: QUICK_CREATE_GLYPHS[0],
      color: QUICK_CREATE_COLORS[0],
      titleKey: "",
      onSaved: null
    };
  }

  // Opens the window. `item` fills it for editing; `onSaved` receives the saved
  // CMS item. Every caller (transaction form, CMS page) goes through here.
  function openCmsItemForm({ groupType, item = null, titleKey = "", onSaved = null }) {
    const overlay = document.getElementById("quickCreateOverlay");
    const nameInput = document.getElementById("quickCreateName");
    if (!overlay || !nameInput) return;
    const lang = getLang();
    const type = groupType || "expense_category";
    quickCreateState = {
      groupType: type,
      editing: item || null,
      // A new item starts on the first preset; an existing one keeps exactly
      // what it has, including "no icon" and a hand-picked colour.
      icon: item ? item.icon || "" : QUICK_CREATE_GLYPHS[0],
      color: normalizeCmsHexColor(item && item.color) || QUICK_CREATE_COLORS[0],
      titleKey,
      onSaved: typeof onSaved === "function" ? onSaved : null
    };
    const title = document.getElementById("quickCreateTitle");
    const hint = document.getElementById("quickCreateHint");
    const save = document.getElementById("btnQuickCreateSave");
    const cancel = document.getElementById("btnQuickCreateCancel");
    const error = document.getElementById("quickCreateError");
    if (title) {
      title.textContent = titleKey
        ? tr(titleKey, lang)
        : `${item ? tr("cms_form_edit_title", lang) : tr("cms_form_add_title", lang)} · ${getCmsGroupLabel(type, lang)}`;
    }
    if (hint) hint.textContent = item ? tr("cms_form_edit_hint", lang) : titleKey ? tr("quick_create_hint", lang) : tr("cms_form_add_hint", lang);
    if (save) save.textContent = tr("btn_save", lang);
    if (cancel) cancel.textContent = tr("btn_cancel", lang);
    if (error) {
      error.hidden = true;
      error.textContent = "";
    }
    nameInput.value = item ? item.name_fa || "" : "";
    nameInput.placeholder = tr("quick_create_name_ph", lang);
    const nameLabel = document.getElementById("quickCreateNameLabel");
    if (nameLabel) nameLabel.textContent = tr(item ? "cms_lbl_name_fa" : "quick_create_name", lang);
    const shape = cmsModelShape(type);
    const nameEnBlock = document.getElementById("quickCreateNameEnBlock");
    if (nameEnBlock) nameEnBlock.hidden = !shape.englishTitle;
    const nameEnInput = document.getElementById("quickCreateNameEn");
    if (nameEnInput) nameEnInput.value = item && shape.englishTitle ? item.name_en || "" : "";
    const nameEnLabel = document.getElementById("quickCreateNameEnLabel");
    if (nameEnLabel) nameEnLabel.textContent = tr("cms_lbl_name_en", lang);
    const iconLabel = document.getElementById("quickCreateIconLabel");
    if (iconLabel) iconLabel.textContent = tr("quick_create_icon", lang);
    const colorLabel = document.getElementById("quickCreateColorLabel");
    if (colorLabel) colorLabel.textContent = tr("quick_create_color", lang);
    const visuals = shape.visuals;
    ["quickCreateIconBlock", "quickCreateColorBlock"].forEach((id) => {
      const block = document.getElementById(id);
      if (block) block.hidden = !visuals;
    });
    const iconsRow = document.getElementById("quickCreateIcons");
    const colorsRow = document.getElementById("quickCreateColors");
    if (iconsRow) iconsRow.hidden = !visuals;
    if (colorsRow) colorsRow.hidden = !visuals;
    // The free-form controls live inside the two visual blocks, so they show and
    // hide with them, and their copy follows the current language.
    const iconCustom = document.getElementById("quickCreateIconCustom");
    if (iconCustom) iconCustom.placeholder = tr("quick_create_icon_custom_ph", lang);
    const iconHint = document.getElementById("quickCreateIconHint");
    if (iconHint) iconHint.textContent = tr("quick_create_icon_custom", lang);
    const picker = document.getElementById("quickCreateColorPicker");
    if (picker) picker.setAttribute("aria-label", tr("quick_create_color_pick", lang));
    const hexInput = document.getElementById("quickCreateColorHex");
    if (hexInput) hexInput.placeholder = tr("quick_create_color_hex_ph", lang);
    const colorAdd = document.getElementById("btnQuickCreateColorAdd");
    if (colorAdd) colorAdd.textContent = tr("quick_create_color_add", lang);
    hideQuickCreateColorError();
    renderQuickCreateModelFields(item || {});
    bindQuickCreateCustomInputs();
    renderQuickCreateChoices();
    overlay.hidden = false;
    setTimeout(() => nameInput.focus(), 60);
  }

  // Transaction form callers keep the small "new category/account/tag" entry.
  function openQuickCreate(kind, onSaved, txType) {
    openCmsItemForm({
      groupType: quickCreateGroupType(kind, txType),
      titleKey: quickCreateTitleKey(kind),
      onSaved
    });
  }

  function quickCreateError(message) {
    const error = document.getElementById("quickCreateError");
    if (error) {
      error.textContent = message;
      error.hidden = false;
    }
    showToast(message);
  }

  async function submitQuickCreate() {
    const lang = getLang();
    const nameInput = document.getElementById("quickCreateName");
    const nameFa = nameInput ? nameInput.value.trim() : "";
    const nameEnInput = document.getElementById("quickCreateNameEn");
    const nameEn = nameEnInput ? nameEnInput.value.trim() : "";
    const groupType = quickCreateState.groupType || "expense_category";
    if (!nameFa && !nameEn) {
      if (nameInput) {
        markFieldError(nameInput);
        nameInput.focus();
      }
      quickCreateError(tr(groupType === "micro_preset" ? "err_preset_label" : "err_quick_name", lang));
      return;
    }
    const label = nameFa || nameEn;
    const extra = {};
    for (const field of cmsModelFields(groupType)) {
      const el = document.getElementById(`qc_${field.key}`);
      extra[field.key] = el ? el.value.trim() : "";
    }
    if (groupType === "account") {
      const cardNumber = toEnglishDigits(extra.card_number || "").replace(/[\s-]/g, "").toUpperCase();
      const iban = toEnglishDigits(extra.iban || "").replace(/[\s-]/g, "").toUpperCase();
      const accountNumber = toEnglishDigits(extra.account_number || "").replace(/[\s-]/g, "").toUpperCase();
      if (
        (cardNumber && !/^\d{16}$/.test(cardNumber)) ||
        (iban && !/^IR\d{24}$/.test(iban)) ||
        (accountNumber && !/^\d{1,34}$/.test(accountNumber))
      ) {
        quickCreateError(tr("card_invalid", lang));
        return;
      }
      const rawBalance = toEnglishDigits(extra.balance_rial || "").replace(/,/g, "").trim();
      if (rawBalance !== "") {
        const balance = Number(rawBalance);
        if (!Number.isFinite(balance) || balance < 0) {
          quickCreateError(tr("card_balance_invalid", lang));
          return;
        }
        extra.balance_rial = Math.round(balance);
      } else {
        delete extra.balance_rial;
      }
      extra.card_number = cardNumber;
      extra.iban = iban;
      extra.account_number = accountNumber;
    }
    const editing = quickCreateState.editing;
    if (groupType === "micro_preset") {
      const rawAmount = toEnglishDigits(extra.amount_toman || "").replace(/,/g, "").trim();
      const amount = Number(rawAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        quickCreateError(tr("err_preset_amount", lang));
        return;
      }
      const presets = getMicroPresets();
      const id = editing && editing.id ? editing.id : `mp_${Date.now()}_${presets.length}`;
      const record = {
        // Only label + amount are required; the rest is optional and skipped
        // when empty, so the preset fills just what it stored.
        id,
        label,
        amount_toman: Math.round(amount),
        category: extra.category || "",
        account: extra.account || "",
        necessity: extra.necessity || "",
        merchant: extra.merchant || "",
        tags: extra.tags || "",
        notes: extra.notes || ""
      };
      const index = presets.findIndex((preset) => preset.id === id);
      if (index >= 0) presets[index] = record;
      else presets.push(record);
      saveMicroPresets(presets);
      const presetSavedHook = quickCreateState.onSaved;
      const presetButton = document.getElementById("btnQuickCreateSave");
      if (presetButton) setButtonLoading(presetButton, true);
      try { await Store.flush(); } catch (_) {}
      if (presetButton) setButtonLoading(presetButton, false);
      closeQuickCreate();
      showToast(tr(index >= 0 ? "micro_preset_updated_toast" : "micro_preset_saved_toast", lang));
      if (presetSavedHook) presetSavedHook(record);
      return;
    }
    const visuals = cmsModelHasVisuals(groupType);
    // A half-typed colour code is not silently replaced by a preset: the form
    // stays open and says what is wrong, so nothing is saved under a colour the
    // user did not ask for.
    const typedColor = String((document.getElementById("quickCreateColorHex") || {}).value || "").trim();
    const colorValue = visuals ? normalizeCmsHexColor(quickCreateState.color) || QUICK_CREATE_COLORS[0] : "#8B5CF6";
    if (visuals && typedColor && !normalizeCmsHexColor(typedColor)) {
      showQuickCreateColorError(tr("quick_create_color_invalid", lang));
      quickCreateError(tr("quick_create_color_invalid", lang));
      return;
    }
    const item = Store.saveCmsItem({
      ...extra,
      id: editing ? editing.id : undefined,
      code: editing ? editing.code : undefined,
      group_type: groupType,
      name_fa: nameFa || nameEn,
      name_en: nameEn || nameFa,
      icon: visuals ? normalizeCustomIcon(quickCreateState.icon) : "",
      color: colorValue
    });
    const onSaved = quickCreateState.onSaved;
    const saveButton = document.getElementById("btnQuickCreateSave");
    if (saveButton) setButtonLoading(saveButton, true);
    try { await Store.flush(); } catch (_) {}
    if (saveButton) setButtonLoading(saveButton, false);
    closeQuickCreate();
    showToast(tr("quick_create_saved", lang));
    if (onSaved) onSaved(item);
  }

  function bindQuickCreate() {
    const save = document.getElementById("btnQuickCreateSave");
    const cancel = document.getElementById("btnQuickCreateCancel");
    const inputs = [document.getElementById("quickCreateName"), document.getElementById("quickCreateNameEn")].filter(Boolean);
    const overlay = document.getElementById("quickCreateOverlay");
    if (save) save.addEventListener("click", submitQuickCreate);
    if (cancel) cancel.addEventListener("click", closeQuickCreate);
    for (const input of inputs) {
      input.addEventListener("input", () => {
        const error = document.getElementById("quickCreateError");
        if (error) error.hidden = true;
      });
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submitQuickCreate();
        }
      });
    }
    if (overlay) {
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay) closeQuickCreate();
      });
    }
  }

  return {
    QUICK_CREATE_COLORS, bindQuickCreate, normalizeCustomIcon, openQuickCreate, renderCms,
  };
};
