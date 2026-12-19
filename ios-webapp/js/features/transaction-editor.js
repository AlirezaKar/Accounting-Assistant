"use strict";

(window.AccountingFeatures ??= {}).transactionEditor = function ({
  DRAFT_TTL_OPTIONS, QUICK_CREATE_COLORS, bindAmountEntry, closeSheet,
  escapeHtml, findDuplicateTransaction, findSavedTag, formatAmountTyping, getLang,
  getMicroPresets, markFieldError, money, normalizeTagKey, openQuickCreate, openSheet,
  saveMicroPresets, setButtonLoading, showSavedTransaction, showToast, tagLabel, transactionFormHtml,
}) {

  const Store = window.AppStore;
  const {
    ACCOUNTS, CATEGORIES, CUSTOM_TAGS, formatNumber, parseDateInput, toEnglishDigits, todayJalaliStr, tr,
  } = window.AppI18n;

  let modalState = {
    editingId: null,
    tx_type: "expense",
    // True only while the "draft restored" notice belongs on screen: it is set
    // when the sheet opens with a stored draft and dropped as soon as the user
    // touches the form, so it can never flicker back mid-edit.
    draftBanner: false
  };
  let txDraft = null;
  let suppressTxDraftCapture = false;

  function getDraftTtlMinutes() {
    const value = Number(Store.getSettings().draft_ttl_minutes);
    return DRAFT_TTL_OPTIONS.includes(value) ? value : 5;
  }

  function readTxFormData() {
    const amountEl = document.getElementById("fAmount");
    const titleEl = document.getElementById("fTitle");
    if (!amountEl || !titleEl || !document.getElementById("btnSubmitTx")) return null;
    const rawAmount = toEnglishDigits(amountEl.value).replace(/,/g, "").trim();
    const amount = parseFloat(rawAmount);
    return {
      tx_type: modalState.tx_type,
      title: titleEl.value,
      amount_toman: !isNaN(amount) && amount > 0 ? amount : 0,
      category: document.getElementById("fCategory")?.value || "",
      account: document.getElementById("fAccount")?.value || "",
      merchant: document.getElementById("fMerchant")?.value || "",
      date: document.getElementById("fDate")?.value || "",
      necessity: document.getElementById("fNecessity")?.value || "essential",
      tags: document.getElementById("fTags")?.value || "",
      notes: document.getElementById("fNotes")?.value || ""
    };
  }

  function hasTxDraftContent(data) {
    return Boolean(
      data &&
      (Number(data.amount_toman) > 0 ||
        [data.title, data.merchant, data.tags, data.notes].some((value) => String(value || "").trim()))
    );
  }

  function storeTxDraft(data) {
    if (!data || modalState.editingId) return null;
    if (getDraftTtlMinutes() === 0 || !hasTxDraftContent(data)) {
      txDraft = null;
      return null;
    }
    txDraft = { savedAt: Date.now(), data: { ...data, tx_type: modalState.tx_type } };
    return txDraft;
  }

  function captureTxDraftFromForm() {
    if (suppressTxDraftCapture || modalState.editingId) return null;
    const data = readTxFormData();
    return data ? storeTxDraft(data) : null;
  }

  function getValidTxDraft() {
    if (!txDraft) return null;
    const ttlMs = getDraftTtlMinutes() * 60000;
    if (ttlMs <= 0 || Date.now() - txDraft.savedAt >= ttlMs) {
      txDraft = null;
      return null;
    }
    return txDraft;
  }

  function clearTxDraft() {
    txDraft = null;
  }

  // "Add new" row that sits at the end of a native <select>.
  function appendCreateOption(select, label) {
    if (!select) return;
    const option = document.createElement("option");
    option.value = "__create__";
    option.textContent = label;
    option.className = "select-create-option";
    select.append(option);
  }

  // Rebuilds a transaction-form <select>, optionally selecting a fresh code.
  function refreshTxSelect(kind, selectNewCode) {
    const lang = getLang();
    const select = document.getElementById(kind === "account" ? "fAccount" : "fCategory");
    if (!select) return;
    const current = selectNewCode || select.value;
    if (kind === "account") {
      select.innerHTML = ACCOUNTS.map(
        (account) => `<option value="${escapeHtml(account.id)}">${escapeHtml(account.icon)} ${escapeHtml(account[lang])}</option>`
      ).join("");
      if (!ACCOUNTS.length) {
        select.innerHTML = `<option value="" disabled>${tr("sel_empty_account", lang)}</option>`;
      }
      if ([...select.options].some((option) => option.value === current)) select.value = current;
      appendCreateOption(select, tr("sel_add_account", lang));
      return;
    }
    const relevant = CATEGORIES.filter((category) => category.type === modalState.tx_type);
    select.innerHTML = relevant
      .map((category) => `<option value="${escapeHtml(category.id)}">${escapeHtml(category.icon)} ${escapeHtml(category[lang])}</option>`)
      .join("");
    if (!relevant.length) {
      select.innerHTML = `<option value="" disabled>${tr("sel_empty_category", lang)}</option>`;
    }
    if ([...select.options].some((option) => option.value === current)) select.value = current;
    appendCreateOption(select, tr("sel_add_category", lang));
  }

  // Selecting the trailing "add new" row opens the window and restores the
  // previous choice so the form never ends up on a fake value.
  function bindSelectCreate(select, kind) {
    if (!select) return;
    let previous = select.value;
    select.addEventListener("change", () => {
      if (select.value !== "__create__") {
        previous = select.value;
        return;
      }
      if ([...select.options].some((option) => option.value === previous)) select.value = previous;
      openQuickCreate(kind, (item) => {
        refreshTxSelect(kind, item.code);
        const refreshed = document.getElementById(kind === "account" ? "fAccount" : "fCategory");
        if (refreshed) {
          refreshed.value = item.code;
          refreshed.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }, modalState.tx_type);
    });
  }

  function openTransactionModal(defaultType = "expense", editId = null, prefillAmount = null, prefillNotes = "") {
    const lang = getLang();
    const existing = editId ? Store.getTransaction(editId) : null;
    const draft = !existing && prefillAmount === null && !prefillNotes ? getValidTxDraft() : null;
    modalState.editingId = editId;
    modalState.tx_type = existing ? existing.tx_type : draft ? draft.data.tx_type || defaultType : defaultType;

    openSheet({ onDismiss: closeTransactionModal });
    modalState.draftBanner = Boolean(draft);
    renderModalForm(existing, prefillAmount, prefillNotes, lang, draft ? draft.data : null);
  }

  function closeTransactionModal() {
    if (!suppressTxDraftCapture) captureTxDraftFromForm();
    modalState.draftBanner = false;
    closeSheet();
  }

  function renderModalForm(existing, prefillAmount, prefillNotes, lang, formData = null) {
    const sheet = document.getElementById("txModalSheet");
    sheet.classList.add("has-sticky-actions");
    const txType = modalState.tx_type;
    const validDraft = !existing ? getValidTxDraft() : null;
    const draftMinutesLeft = validDraft
      ? Math.max(1, Math.ceil((validDraft.savedAt + getDraftTtlMinutes() * 60000 - Date.now()) / 60000))
      : 0;
    // The banner means "your previous draft came back". It is shown for the
    // moment the sheet is opened with a stored draft and disappears the first
    // time the form is touched - re-rendering (switching type, for example)
    // keeps it as it was instead of flashing it back on.
    const showDraftBanner = Boolean(modalState.draftBanner && validDraft && !existing);

    const existingDate = existing
      ? existing.transaction_jalali_date ||
        existing.jalali_date ||
        parseDateInput(existing.iso_date || "").jalali_date
      : "";
    const initDate = formData?.date || (existing ? existingDate : todayJalaliStr());

    sheet.innerHTML = transactionFormHtml({
      existing, prefillAmount, prefillNotes, lang, formData, txType, initDate, showDraftBanner, draftMinutesLeft,
    });

    // Touching the form (typing, changing a select, switching type) means the
    // notice has done its job: hide it and keep it hidden for this session.
    const dismissDraftBanner = () => {
      modalState.draftBanner = false;
      const banner = document.getElementById("txDraftBanner");
      if (banner) banner.remove();
    };
    // Registered once: the sheet element survives the re-renders of its content.
    if (sheet.dataset.draftDismissBound !== "1") {
      sheet.dataset.draftDismissBound = "1";
      sheet.addEventListener("input", dismissDraftBanner);
      sheet.addEventListener("change", dismissDraftBanner);
    }
    sheet.querySelectorAll("[data-amount-add], [data-amount-multiply], .seg-btn").forEach((btn) => {
      btn.addEventListener("click", dismissDraftBanner);
    });

    window.JalaliPicker.attach(document.getElementById("fDate"), lang);
    const amountField = bindAmountEntry(sheet, { id: "fAmount", wordsId: "fAmountWords", lang });
    const parseModalAmount = () => (amountField ? amountField.readAmount() : 0);

    // ---- Tags: chips + implicit saving of anything newly typed ----
    const readTagParts = () => {
      const tagsEl = document.getElementById("fTags");
      return (tagsEl ? tagsEl.value : "")
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    };

    // Typed words are matched against the saved labels, leniently: آ/ا, ی/ي,
    // ک/ك, ZWNJ, diacritics and spacing differences all count as the same label,
    // so "قهوه صبح" and "قهوه‌صبح" never become two labels. Two spellings of one
    // label inside the field collapse to a single entry.
    const resolveTagParts = () => {
      const resolved = readTagParts().map((part) => {
        const saved = findSavedTag(part);
        return saved ? tagLabel(saved, lang) : part;
      });
      const unique = [];
      const seen = new Set();
      resolved.forEach((name) => {
        const key = normalizeTagKey(name);
        if (seen.has(key)) return;
        seen.add(key);
        unique.push(name);
      });
      return unique;
    };

    // A label is only added to the saved list once the transaction it belongs to
    // has actually been created: typing it in the field (or closing the sheet)
    // no longer registers it on its own.
    const persistNewTags = async () => {
      const labels = resolveTagParts();
      if (!labels.length) return;
      const tagsEl = document.getElementById("fTags");
      let changed = false;
      labels.forEach((name) => {
        if (findSavedTag(name)) return;
        Store.saveCmsItem({ group_type: "tag", name_fa: name, name_en: name, icon: "", color: QUICK_CREATE_COLORS[0] });
        changed = true;
      });
      const next = labels.join(", ");
      if (tagsEl && tagsEl.value.trim() !== next) {
        tagsEl.value = next;
        tagsEl.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (!changed) return;
      try { await Store.flush(); } catch (_) {}
      renderTagChips();
    };

    // The chip row shows every saved label plus a chip for each label typed in
    // the field that is not saved yet (marked as new: it joins the saved list
    // when the transaction is created).
    let tagChipSignature = "";

    const typedNewTags = () => {
      const seen = new Set();
      return readTagParts().filter((part) => {
        if (findSavedTag(part)) return false;
        const key = normalizeTagKey(part);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    const renderTagChips = () => {
      const row = document.getElementById("fTagChips");
      if (!row) return;
      const saved = CUSTOM_TAGS.map((tag) => tag[lang] || tag.fa);
      const fresh = typedNewTags();
      tagChipSignature = JSON.stringify([saved, fresh]);
      row.innerHTML =
        CUSTOM_TAGS.map(
          (tag) =>
            `<button type="button" class="chip-btn tag-chip" aria-pressed="false" data-add-tag="${escapeHtml(tag[lang] || tag.fa)}">${tag.icon ? escapeHtml(tag.icon) + " " : ""}${escapeHtml(tag[lang] || tag.fa)}</button>`
        ).join("") +
        fresh
          .map(
            (label) =>
              `<button type="button" class="chip-btn tag-chip tag-chip-new" aria-pressed="true" data-add-tag="${escapeHtml(label)}" title="${tr("tags_hint", lang)}">${escapeHtml(label)}</button>`
          )
          .join("");
      bindTagChipRow();
      syncTagChipState();
    };

    // A chip stays highlighted for as long as its label is inside the tags
    // field, so the form shows at a glance which labels are on the
    // transaction - whether they were tapped, typed or restored with a draft.
    const syncTagChipState = () => {
      const row = document.getElementById("fTagChips");
      if (!row) return;
      const savedLabels = CUSTOM_TAGS.map((tag) => tag[lang] || tag.fa);
      if (JSON.stringify([savedLabels, typedNewTags()]) !== tagChipSignature) {
        // A label was typed (or taken out) that has no chip yet.
        renderTagChips();
        return;
      }
      const selectedKeys = readTagParts().map((part) => normalizeTagKey(part));
      row.querySelectorAll("[data-add-tag]").forEach((btn) => {
        const isOn = selectedKeys.includes(normalizeTagKey(btn.getAttribute("data-add-tag")));
        btn.classList.toggle("active", isOn);
        btn.setAttribute("aria-pressed", String(isOn));
      });
    };

    const addTagToField = (tag) => {
      const tagsEl = document.getElementById("fTags");
      if (!tagsEl || !tag) return;
      const key = normalizeTagKey(tag);
      const parts = readTagParts();
      if (!parts.some((part) => normalizeTagKey(part) === key)) parts.push(tag);
      tagsEl.value = parts.join(", ");
      tagsEl.dispatchEvent(new Event("input", { bubbles: true }));
      syncTagChipState();
    };

    // Tapping a highlighted chip takes that label back out.
    const removeTagFromField = (tag) => {
      const tagsEl = document.getElementById("fTags");
      if (!tagsEl || !tag) return;
      const key = normalizeTagKey(tag);
      const parts = readTagParts().filter((part) => normalizeTagKey(part) !== key);
      tagsEl.value = parts.join(", ");
      tagsEl.dispatchEvent(new Event("input", { bubbles: true }));
      syncTagChipState();
    };

    function bindTagChipRow() {
      const row = document.getElementById("fTagChips");
      if (!row) return;
      row.querySelectorAll("[data-add-tag]").forEach((btn) => {
        const tag = btn.getAttribute("data-add-tag");
        btn.addEventListener("click", () => {
          if (btn.classList.contains("active")) removeTagFromField(tag);
          else addTagToField(tag);
        });
      });
    }
    bindTagChipRow();
    syncTagChipState();

    // Typing only refreshes the highlights: nothing is registered as a label
    // until the transaction is saved (see submitTransaction).
    const tagsField = document.getElementById("fTags");
    if (tagsField) {
      tagsField.addEventListener("input", syncTagChipState);
    }

    // ---- Dropdowns end with "add new" ----
    bindSelectCreate(document.getElementById("fCategory"), "category");
    bindSelectCreate(document.getElementById("fAccount"), "account");

    // --- Micro presets -----------------------------------------------------
    const microPresetEditor = document.getElementById("microPresetEditor");
    const microPresetLabel = document.getElementById("microPresetLabel");
    const microPresetAmount = document.getElementById("microPresetAmount");
    const microPresetError = document.getElementById("microPresetError");

    const showPresetError = (message) => {
      if (!microPresetError) return;
      microPresetError.textContent = message || "";
      microPresetError.hidden = !message;
    };

    // The preset box has two modes. Normal mode: a chip fills the form in one
    // tap. Editing mode (the box's Edit button): a chip loads that preset back
    // into the editor so it can be changed or deleted.
    let presetEditingId = null;
    let presetEditMode = false;

    const PRESET_EDITOR_TEXT_IDS = [
      "microPresetMerchant",
      "microPresetTags",
      "microPresetNotes"
    ];
    const PRESET_EDITOR_FIELD_IDS = [
      "microPresetLabel",
      "microPresetAmount",
      "microPresetCategory",
      "microPresetAccount",
      "microPresetNecessity",
      ...PRESET_EDITOR_TEXT_IDS
    ];

    const readPresetInput = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || "").trim() : "";
    };

    const clearPresetEditor = () => {
      PRESET_EDITOR_FIELD_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
      const moreBlock = document.getElementById("microPresetMore");
      if (moreBlock) moreBlock.open = false;
      showPresetError("");
    };

    const setPresetEditing = (preset) => {
      presetEditingId = preset ? preset.id : null;
      const saveBtn = document.getElementById("btnSaveMicroPreset");
      if (saveBtn) saveBtn.textContent = tr(preset ? "micro_preset_save_changes" : "micro_preset_save", lang);
      const cancelEdit = document.getElementById("btnCancelMicroPresetEdit");
      if (cancelEdit) cancelEdit.hidden = !preset;
      const note = document.getElementById("microPresetEditingNote");
      if (note) {
        note.hidden = !preset;
        note.textContent = preset ? `${tr("micro_preset_editing", lang)} ${preset.label}` : "";
      }
    };

    // Loads a saved preset into the editor (label, amount and optional fields).
    const startPresetEdit = (preset) => {
      if (!preset) return;
      setPresetEditorOpen(true);
      setPresetEditing(preset);
      if (microPresetLabel) microPresetLabel.value = preset.label || "";
      if (microPresetAmount) {
        microPresetAmount.value = preset.amount_toman ? Number(preset.amount_toman).toLocaleString("en-US") : "";
        formatAmountTyping(microPresetAmount);
      }
      const setValue = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.value = value || "";
      };
      setValue("microPresetCategory", preset.category);
      setValue("microPresetAccount", preset.account);
      setValue("microPresetNecessity", preset.necessity);
      setValue("microPresetMerchant", preset.merchant);
      setValue("microPresetTags", preset.tags);
      setValue("microPresetNotes", preset.notes);
      const moreBlock = document.getElementById("microPresetMore");
      if (moreBlock) moreBlock.open = Boolean(preset.category || preset.account || preset.necessity || preset.merchant || preset.tags || preset.notes);
      showPresetError("");
      microPresetEditor && microPresetEditor.scrollIntoView && microPresetEditor.scrollIntoView({ block: "nearest" });
      setTimeout(() => microPresetLabel && microPresetLabel.focus(), 40);
    };

    const setPresetEditorOpen = (open, editMode = false) => {
      if (!microPresetEditor) return;
      microPresetEditor.hidden = !open;
      presetEditMode = open ? editMode : false;
      const manageBtn = document.getElementById("btnManageMicroPresets");
      if (manageBtn) manageBtn.textContent = tr(open ? "micro_preset_done" : "micro_preset_manage", lang);
      if (open) {
        showPresetError("");
        if (microPresetAmount) formatAmountTyping(microPresetAmount);
        setTimeout(() => microPresetLabel && microPresetLabel.focus(), 40);
      } else {
        setPresetEditing(null);
        clearPresetEditor();
      }
    };

    // True while the box is open in editing mode.
    const presetEditorIsEditing = () => Boolean(microPresetEditor && !microPresetEditor.hidden && presetEditMode);

    // Fills the whole form from a preset. Amount and title always apply; the
    // rest only when the preset stored them and the control accepts the value.
    const applyMicroPreset = (preset) => {
      if (!preset || !amountField) return;
      amountField.applyAmount(Number(preset.amount_toman), false);
      const setInput = (id, value) => {
        if (!value) return;
        const el = document.getElementById(id);
        if (!el) return;
        el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const setSelect = (id, value) => {
        const el = document.getElementById(id);
        if (!el || !value) return;
        if (![...el.options].some((o) => o.value === value)) return;
        el.value = value;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      };
      setInput("fTitle", preset.label);
      setSelect("fCategory", preset.category);
      setSelect("fAccount", preset.account);
      setSelect("fNecessity", preset.necessity);
      setInput("fMerchant", preset.merchant);
      setInput("fTags", preset.tags);
      setInput("fNotes", preset.notes);
      showToast(tr("micro_preset_applied_toast", lang));
    };

    if (microPresetAmount) {
      microPresetAmount.addEventListener("input", () => formatAmountTyping(microPresetAmount));
    }

    // Redraw just the chips (and the manage list) after adding/removing, so the
    // rest of the half-filled form is left untouched.
    const renderMicroPresetChips = () => {
      const presets = getMicroPresets();
      const chips = document.getElementById("microPresetChips");
      if (chips) {
        chips.innerHTML =
          presets
            .map(
              (preset) =>
                `<button type="button" class="chip-btn preset-chip" data-micro-preset="${escapeHtml(preset.id)}">${escapeHtml(preset.label)}<span class="preset-amount">${formatNumber(preset.amount_toman, lang)}</span></button>`
            )
            .join("") +
          `<button type="button" class="chip-btn preset-chip preset-chip-add" data-micro-preset-add="1">+ ${tr("micro_preset_add", lang)}</button>`;
        chips.querySelectorAll("[data-micro-preset]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const preset = getMicroPresets().find((p) => p.id === btn.getAttribute("data-micro-preset"));
            // In editing mode a tap opens the preset for editing instead of
            // filling the half-written transaction.
            if (presetEditorIsEditing()) startPresetEdit(preset);
            else applyMicroPreset(preset);
          });
        });
        const addBtn = chips.querySelector("[data-micro-preset-add]");
        if (addBtn) {
          addBtn.addEventListener("click", () => {
            setPresetEditing(null);
            clearPresetEditor();
            setPresetEditorOpen(true, true);
            // Start from the title already typed in the transaction form.
            const titleEl = document.getElementById("fTitle");
            if (microPresetLabel && titleEl && titleEl.value.trim()) {
              microPresetLabel.value = titleEl.value.trim();
            }
          });
        }
      }
      const emptyHint = document.getElementById("microPresetsEmpty");
      if (emptyHint) emptyHint.hidden = presets.length > 0;
      const manageList = document.getElementById("microPresetManageList");
      if (manageList) {
        manageList.hidden = presets.length === 0;
        manageList.innerHTML = presets
          .map(
            (preset) =>
              `<li><span>${escapeHtml(preset.label)} · ${formatNumber(preset.amount_toman, lang)}</span>
                <button type="button" class="micro-preset-edit" data-micro-preset-edit="${escapeHtml(preset.id)}">${tr("btn_edit", lang)}</button>
                <button type="button" class="micro-preset-delete" data-micro-preset-delete="${escapeHtml(preset.id)}">${tr("micro_preset_delete", lang)}</button></li>`
          )
          .join("");
        manageList.querySelectorAll("[data-micro-preset-edit]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const preset = getMicroPresets().find((p) => p.id === btn.getAttribute("data-micro-preset-edit"));
            startPresetEdit(preset);
          });
        });
        manageList.querySelectorAll("[data-micro-preset-delete]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-micro-preset-delete");
            saveMicroPresets(getMicroPresets().filter((p) => p.id !== id));
            if (presetEditingId === id) {
              setPresetEditing(null);
              clearPresetEditor();
            }
            showToast(tr("micro_preset_removed_toast", lang));
            renderMicroPresetChips();
          });
        });
      }
    };

    if (document.getElementById("microPresetChips")) renderMicroPresetChips();

    // "Edit" puts the box into editing mode: chips and rows load a preset into
    // the editor instead of filling the form.
    const btnManageMicroPresets = document.getElementById("btnManageMicroPresets");
    if (btnManageMicroPresets) {
      btnManageMicroPresets.addEventListener("click", () => {
        const open = Boolean(microPresetEditor && !microPresetEditor.hidden);
        setPresetEditorOpen(!open, true);
      });
    }

    const btnCancelMicroPresetEdit = document.getElementById("btnCancelMicroPresetEdit");
    if (btnCancelMicroPresetEdit) {
      btnCancelMicroPresetEdit.addEventListener("click", () => {
        setPresetEditing(null);
        clearPresetEditor();
      });
    }

    const btnUseCurrentMicroPreset = document.getElementById("btnUseCurrentMicroPreset");
    if (btnUseCurrentMicroPreset) {
      btnUseCurrentMicroPreset.addEventListener("click", () => {
        const readCurrent = readTxFormData() || {};
        if (microPresetLabel) microPresetLabel.value = String(readCurrent.title || "").trim();
        if (microPresetAmount) {
          const current = parseModalAmount();
          microPresetAmount.value = current > 0 ? current.toLocaleString("en-US") : "";
        }
        const fill = (id, value) => {
          const el = document.getElementById(id);
          if (el) el.value = value || "";
        };
        fill("microPresetCategory", readCurrent.category);
        fill("microPresetAccount", readCurrent.account);
        fill("microPresetNecessity", readCurrent.necessity);
        fill("microPresetMerchant", readCurrent.merchant);
        fill("microPresetTags", readCurrent.tags);
        fill("microPresetNotes", readCurrent.notes);
        // Open the optional block so the copied fields are visible.
        const more = document.getElementById("microPresetMore");
        if (more) more.open = true;
        showPresetError("");
        microPresetLabel && microPresetLabel.focus();
      });
    }

    const btnSaveMicroPreset = document.getElementById("btnSaveMicroPreset");
    if (btnSaveMicroPreset) {
      btnSaveMicroPreset.addEventListener("click", async () => {
        const label = microPresetLabel ? microPresetLabel.value.trim() : "";
        const amount = microPresetAmount
          ? Number(toEnglishDigits(microPresetAmount.value).replace(/,/g, "").trim())
          : 0;
        if (!label) {
          markFieldError(microPresetLabel);
          showPresetError(tr("err_preset_label", lang));
          return;
        }
        if (!amount || amount <= 0) {
          markFieldError(microPresetAmount);
          showPresetError(tr("err_preset_amount", lang));
          return;
        }
        const readOptional = (id) => {
          const el = document.getElementById(id);
          return el ? String(el.value || "").trim() : "";
        };
        const presets = getMicroPresets();
        const editingId = presetEditingId;
        const record = {
          // Only label + amount are required; everything else is optional and
          // simply skipped when empty.
          id: editingId || `mp_${Date.now()}_${presets.length}`,
          label,
          amount_toman: Math.round(amount),
          category: readOptional("microPresetCategory"),
          account: readOptional("microPresetAccount"),
          necessity: readOptional("microPresetNecessity"),
          merchant: readOptional("microPresetMerchant"),
          tags: readOptional("microPresetTags"),
          notes: readOptional("microPresetNotes")
        };
        const existingIndex = editingId ? presets.findIndex((preset) => preset.id === editingId) : -1;
        if (existingIndex >= 0) presets[existingIndex] = record;
        else presets.push(record);
        saveMicroPresets(presets);
        try { await Store.flush(); } catch (_) {}
        showToast(tr(existingIndex >= 0 ? "micro_preset_updated_toast" : "micro_preset_saved_toast", lang));
        // Leave editing mode once the preset is stored, so a chip tap fills the
        // form again (re-open Edit to keep changing presets).
        setPresetEditorOpen(false);
        renderMicroPresetChips();
      });
    }

    const switchTxType = (nextType) => {
      const currentForm = readTxFormData();
      modalState.tx_type = nextType;
      if (currentForm) currentForm.tx_type = nextType;
      // Values carry over, but a type switch is not a draft: the draft is only
      // written when the sheet is closed, and the "draft restored" notice is
      // dropped because the user is now working in the form.
      modalState.draftBanner = false;
      renderModalForm(existing, null, "", lang, currentForm);
    };
    document.getElementById("segExpense").addEventListener("click", () => switchTxType("expense"));
    document.getElementById("segIncome").addEventListener("click", () => switchTxType("income"));
    document.getElementById("segMicro").addEventListener("click", () => switchTxType("micro"));

    document.getElementById("btnSetToday").addEventListener("click", () => {
      const dateEl = document.getElementById("fDate");
      dateEl.value = todayJalaliStr();
      dateEl.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const btnDiscardDraft = document.getElementById("btnDiscardDraft");
    if (btnDiscardDraft) {
      btnDiscardDraft.addEventListener("click", () => {
        clearTxDraft();
        modalState.draftBanner = false;
        renderModalForm(null, null, "", lang, null);
        showToast(tr("draft_discarded", lang));
      });
    }

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelTx").addEventListener("click", closeTransactionModal);

    const duplicateWarning = document.getElementById("txDuplicateWarning");
    const duplicateWarningText = document.getElementById("txDuplicateWarningText");

    // Saving is the same for the button and for "save anyway". Title and amount
    // are required: an empty field sends the cursor back to it instead of being
    // stored as an untitled/zero row.
    const submitTransaction = async ({ skipDuplicateCheck = false } = {}) => {
      const titleField = document.getElementById("fTitle");
      const amountField = document.getElementById("fAmount");
      const title = titleField ? titleField.value.trim() : "";
      const amt = Math.round(parseModalAmount());

      if (!title) {
        if (duplicateWarning) duplicateWarning.hidden = true;
        markFieldError(titleField);
        if (titleField) titleField.focus();
        showToast(tr("err_title", lang));
        return;
      }
      if (!(amt > 0)) {
        if (duplicateWarning) duplicateWarning.hidden = true;
        markFieldError(amountField);
        if (amountField) amountField.focus();
        showToast(tr("err_amount", lang));
        return;
      }

      // Only new transactions are checked: editing an existing one is not a
      // duplicate of itself, and the user is already working on that record.
      if (!modalState.editingId && !skipDuplicateCheck) {
        const duplicate = findDuplicateTransaction(title, amt, modalState.editingId);
        if (duplicate && duplicateWarning && duplicateWarningText) {
          duplicateWarningText.textContent = `${tr("dup_warning", lang)}\n«${title}» · ${money(amt, lang)}`;
          duplicateWarning.hidden = false;
          try { duplicateWarning.scrollIntoView({ block: "nearest" }); } catch (_) {}
          return;
        }
      }
      if (duplicateWarning) duplicateWarning.hidden = true;

      const dateField = document.getElementById("fDate");
      const dateValue = (dateField ? dateField.value : "").trim() || initDate || existingDate;
      const savedTx = Store.saveTransaction({
        id: modalState.editingId,
        tx_type: modalState.tx_type,
        title,
        amount_toman: amt,
        category: document.getElementById("fCategory").value,
        account: document.getElementById("fAccount").value,
        merchant: document.getElementById("fMerchant").value.trim(),
        date: dateValue,
        necessity: document.getElementById("fNecessity").value,
        tags: resolveTagParts().join(", "),
        notes: document.getElementById("fNotes").value.trim()
      });
      // The transaction exists now, so its brand-new labels may join the saved
      // list. Not awaited on purpose: the CMS writes happen synchronously.
      persistNewTags();

      const saveButton = document.getElementById("btnSubmitTx");
      setButtonLoading(saveButton, true);
      try { await Store.flush(); } catch (_) { setButtonLoading(saveButton, false); return; }
      suppressTxDraftCapture = true;
      clearTxDraft();
      closeTransactionModal();
      suppressTxDraftCapture = false;
      showToast(tr("toast_saved", lang));
      showSavedTransaction(savedTx?.id);
    };

    document.getElementById("btnSubmitTx").addEventListener("click", () => submitTransaction());
    const btnSaveDuplicate = document.getElementById("btnSaveDuplicate");
    if (btnSaveDuplicate) {
      btnSaveDuplicate.addEventListener("click", () => submitTransaction({ skipDuplicateCheck: true }));
    }
    const btnDismissDuplicate = document.getElementById("btnDismissDuplicate");
    if (btnDismissDuplicate) {
      btnDismissDuplicate.addEventListener("click", () => {
        if (duplicateWarning) duplicateWarning.hidden = true;
        document.getElementById("fTitle").focus();
      });
    }
    // Editing the two fields that define a duplicate clears the warning, so it
    // never lingers next to values it no longer describes.
    ["fTitle", "fAmount"].forEach((id) => {
      const el = document.getElementById(id);
      if (el && duplicateWarning) el.addEventListener("input", () => { duplicateWarning.hidden = true; });
    });
  }

  return {
    clearTxDraft, getDraftTtlMinutes, openTransactionModal,
  };
};
