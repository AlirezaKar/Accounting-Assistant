"use strict";

(window.AccountingFeatures ??= {}).goals = function ({
  amountEntryHtml, bindAmountEntry, cloneUndoSnapshot, closeSheet, deleteIconSvg, editIconSvg,
  escapeHtml, getLang, markFieldError, money, normalizeCustomIcon, openSheet, pageHeadHtml,
  renderCurrentTab, setButtonLoading, showToast, showUndoDelete,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, todayJalaliStr, tr,
  } = window.AppI18n;

  function renderGoals(container) {
    const lang = getLang();
    const goals = Store.listGoals();

    const goalsCardsHtml = goals
      .map((g) => {
        const entries = g.entries || [];
        const saved = entries.reduce((acc, e) => acc + (Number(e.amount_toman) || 0), 0);
        const target = Math.max(Number(g.target_toman) || 1, 1);
        const pct = Math.min(Math.round((saved / target) * 100), 100);
        const rem = Math.max(target - saved, 0);

        const entriesHtml =
          entries.length > 0
            ? entries
                .map(
                  (e) => `
                  <div class="goal-entry-item">
                    <div>
                      <strong>${escapeHtml(e.title)}</strong>
                      <span style="color:var(--text-secondary);font-size:11.5px;"> • ${escapeHtml(e.jalali_date || "")}</span>
                      ${e.notes ? `<div style="font-size:11px;color:var(--text-secondary)">${escapeHtml(e.notes)}</div>` : ""}
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <strong class="nazanin-num" style="color:var(--income)">+${money(e.amount_toman, lang)}</strong>
                      <button type="button" class="icon-action-btn danger" data-del-goal-entry="${g.id}:::${e.id}" title="${tr("btn_delete", lang)}" aria-label="${tr("btn_delete", lang)}">${deleteIconSvg()}</button>
                    </div>
                  </div>
                `
                )
                .join("")
            : `<div style="font-size:12px;color:var(--text-secondary);margin-top:6px;">${tr("goal_no_entries", lang)}</div>`;

        return `
          <div class="goal-card">
            <div class="goal-header-row">
              <div class="goal-title-group">
                <div class="goal-icon-badge" style="background:${g.color || "#27765b"}22;color:${g.color || "#27765b"}">
                  ${escapeHtml(g.icon || "🎯")}
                </div>
                <div>
                  <div style="font-weight:700;font-size:15px;">${escapeHtml(g.title)}</div>
                  <div style="font-size:12px;color:var(--text-secondary);">
                    ${g.deadline ? `${escapeHtml(g.deadline)} ` : ""}
                    ${g.notes ? `• ${escapeHtml(g.notes)}` : ""}
                  </div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <strong class="nazanin-num" style="color:var(--accent)">${formatNumber(pct, lang)}%</strong>
                <div class="tx-icon-actions">
                  <button type="button" class="icon-action-btn" data-edit-goal="${g.id}" title="${tr("btn_edit", lang)}" aria-label="${tr("btn_edit", lang)}">${editIconSvg()}</button>
                  <button type="button" class="icon-action-btn danger" data-del-goal="${g.id}" title="${tr("btn_delete", lang)}" aria-label="${tr("btn_delete", lang)}">${deleteIconSvg()}</button>
                </div>
              </div>
            </div>

            <div class="progress-track" style="margin:14px 0 8px;">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>

            <div class="budget-meta nazanin-num" style="margin-bottom:12px;">
              <span><strong>${money(saved, lang)}</strong> ${tr("goal_progress_of", lang)} <strong>${money(target, lang)}</strong></span>
              <span>
                ${
                  rem > 0
                    ? `${tr("goal_remaining_lbl", lang)} <strong>${money(rem, lang)}</strong>`
                    : `<strong style="color:var(--income)">${tr("goal_completed_lbl", lang)}</strong>`
                }
              </span>
            </div>

            <button type="button" class="btn-primary" data-add-goal-entry="${g.id}" style="padding:10px 12px;font-size:13px;">
              ${tr("goal_add_entry_btn", lang)}
            </button>

            <div class="goal-entries-box">
              <div style="font-size:12px;font-weight:700;color:var(--text-secondary);">
                ${tr("goal_entries_title", lang)}
              </div>
              ${entriesHtml}
            </div>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      ${pageHeadHtml({
        title: tr("tab_goals", lang),
        sub: tr("goals_page_sub", lang),
        actionHtml: `<button type="button" class="icon-btn" id="btnCreateNewGoalTop" aria-label="${tr("btn_new_goal", lang)}">＋</button>`,
        lang
      })}
      <p class="note-text" style="margin:0 2px;">${tr("goals_subtitle", lang)}</p>
      <div id="goalsListContainer" style="display:flex;flex-direction:column;gap:14px;">
        ${goalsCardsHtml || `<div class="ios-card empty-state"><div class="empty-icon" aria-hidden="true">${window.AppIcons.svg("target")}</div><h3>${tr("empty_goals_title", lang)}</h3><p>${tr("empty_goals_body", lang)}</p></div>`}
      </div>
      <button class="btn-primary" id="btnCreateNewGoal">${tr("btn_new_goal", lang)}</button>
    `;

    document.getElementById("btnCreateNewGoal").addEventListener("click", () => {
      openGoalModal(null);
    });
    document.getElementById("btnCreateNewGoalTop").addEventListener("click", () => {
      openGoalModal(null);
    });

    container.querySelectorAll("[data-edit-goal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openGoalModal(btn.getAttribute("data-edit-goal"));
      });
    });

    container.querySelectorAll("[data-del-goal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const gid = btn.getAttribute("data-del-goal");
        if (window.confirm(tr("confirm_delete", lang))) {
          const index = Store.listGoals().findIndex((goal) => goal.id === gid);
          const snapshot = cloneUndoSnapshot(Store.getGoal(gid));
          Store.deleteGoal(gid);
          renderGoals(container);
          showUndoDelete(() => { if (snapshot) Store.restoreGoal(snapshot, index); }, lang);
        }
      });
    });

    container.querySelectorAll("[data-add-goal-entry]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openGoalEntryModal(btn.getAttribute("data-add-goal-entry"));
      });
    });

    container.querySelectorAll("[data-del-goal-entry]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [gid, eid] = btn.getAttribute("data-del-goal-entry").split(":::");
        const goal = Store.getGoal(gid);
        const entries = goal && Array.isArray(goal.entries) ? goal.entries : [];
        const index = entries.findIndex((entry) => entry.id === eid);
        const snapshot = index >= 0 ? cloneUndoSnapshot(entries[index]) : null;
        Store.deleteGoalEntry(gid, eid);
        renderGoals(container);
        showUndoDelete(() => { if (snapshot) Store.restoreGoalEntry(gid, snapshot, index); }, lang);
      });
    });
  }

  // --- Modal for Creating / Editing a Budget Goal / Project ---
  function openGoalModal(goalId = null) {
    const lang = getLang();
    const existing = goalId ? Store.getGoal(goalId) : null;
    const sheet = document.getElementById("txModalSheet");
    openSheet();

    const curIcon = existing ? existing.icon : "🎯";

    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="card-header">
        <h3 class="card-title">${tr("goal_modal_title", lang)}</h3>
        <button class="icon-pill-btn" id="btnCloseModal">✕</button>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("goal_lbl_title", lang)}</label>
        <input
          type="text"
          class="ios-input"
          id="gTitle"
          placeholder="${tr("goal_ph_title", lang)}"
          value="${escapeHtml(existing ? existing.title : "")}"
        />
      </div>

      ${amountEntryHtml({
        id: "gTarget",
        wordsId: "gTargetWords",
        labelKey: "goal_lbl_target",
        value: existing ? existing.target_toman : "",
        adders: "standard",
        lang
      })}

      <div class="filter-selects-row form-group">
        <div>
          <label class="form-label">${tr("goal_lbl_icon", lang)}</label>
          <input type="text" class="ios-input" id="gIcon" maxlength="16" value="${escapeHtml(curIcon)}" placeholder="🎯" aria-label="${escapeHtml(tr("goal_lbl_icon", lang))}" />
        </div>
        <div>
          <label class="form-label">${tr("goal_lbl_deadline", lang)}</label>
          <input
            type="text"
            class="ios-input nazanin-num"
            id="gDeadline"
            placeholder="${tr("lbl_date", lang)}"
            value="${escapeHtml(existing ? existing.deadline : "")}"
          />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("goal_lbl_notes", lang)}</label>
        <input
          type="text"
          class="ios-input"
          id="gNotes"
          value="${escapeHtml(existing ? existing.notes : "")}"
        />
      </div>

      <div class="quick-actions-row" style="margin-bottom:0;">
        <button type="button" class="btn-primary" id="btnSaveGoal">${tr("btn_save", lang)}</button>
        <button type="button" class="btn-secondary" id="btnCancelGoal">${tr("btn_cancel", lang)}</button>
      </div>
    `;

    const targetField = bindAmountEntry(sheet, { id: "gTarget", wordsId: "gTargetWords", lang });
    const targetEl = targetField ? targetField.input : document.getElementById("gTarget");
    const parseGoalAmt = () => (targetField ? targetField.readAmount() : 0);

    document.getElementById("btnCloseModal").addEventListener("click", closeSheet);
    document.getElementById("btnCancelGoal").addEventListener("click", closeSheet);

    document.getElementById("btnSaveGoal").addEventListener("click", async () => {
      const title = document.getElementById("gTitle").value.trim();
      if (!title) {
        markFieldError(document.getElementById("gTitle"));
        alert(tr("err_title", lang));
        document.getElementById("gTitle").focus();
        return;
      }
      const target = parseGoalAmt();
      if (target <= 0) {
        markFieldError(targetEl);
        alert(tr("err_amount", lang));
        targetEl.focus();
        return;
      }
      Store.saveGoal({
        id: goalId,
        title,
        target_toman: target,
        icon: normalizeCustomIcon(document.getElementById("gIcon").value) || "🎯",
        deadline: document.getElementById("gDeadline").value.trim(),
        notes: document.getElementById("gNotes").value.trim()
      });
      const saveButton = document.getElementById("btnSaveGoal");
      setButtonLoading(saveButton, true);
      try { await Store.flush(); } catch (_) { setButtonLoading(saveButton, false); return; }
      closeSheet();
      showToast(tr("toast_saved", lang));
      renderCurrentTab();
    });
  }

  // --- Modal for Adding Data / Amount Entry to a Specific Goal ---
  function openGoalEntryModal(goalId) {
    const lang = getLang();
    const goal = Store.getGoal(goalId);
    if (!goal) return;

    const sheet = document.getElementById("txModalSheet");
    openSheet();
    sheet.classList.remove("has-sticky-actions");

    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="card-header">
        <h3 class="card-title">${escapeHtml(goal.icon || "🎯")} ${tr("goal_entry_modal_title", lang)}: ${escapeHtml(goal.title)}</h3>
        <button class="icon-pill-btn" id="btnCloseModal">✕</button>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("goal_entry_lbl_title", lang)}</label>
        <input
          type="text"
          class="ios-input"
          id="geTitle"
          placeholder="${tr("goal_entry_ph_title", lang)}"
        />
      </div>

      ${amountEntryHtml({
        id: "geAmount",
        wordsId: "geWords",
        labelKey: "goal_entry_lbl_amount",
        value: "",
        adders: "standard",
        lang
      })}

      <div class="filter-selects-row form-group">
        <div>
          <label class="form-label">${tr("lbl_date", lang)}</label>
          <input type="text" class="ios-input nazanin-num" id="geDate" value="${todayJalaliStr()}" />
        </div>
        <div>
          <label class="form-label">${tr("lbl_notes", lang)}</label>
          <input type="text" class="ios-input" id="geNotes" />
        </div>
      </div>

      <div class="quick-actions-row" style="margin-bottom:0;">
        <button type="button" class="btn-primary" id="btnSaveGoalEntry">${tr("btn_save", lang)}</button>
        <button type="button" class="btn-secondary" id="btnCancelGoalEntry">${tr("btn_cancel", lang)}</button>
      </div>
    `;

    window.JalaliPicker.attach(document.getElementById("geDate"), lang);
    const amountField = bindAmountEntry(sheet, { id: "geAmount", wordsId: "geWords", lang });
    const amtEl = amountField ? amountField.input : document.getElementById("geAmount");
    const parseEntryAmt = () => (amountField ? amountField.readAmount() : 0);

    document.getElementById("btnCloseModal").addEventListener("click", closeSheet);
    document.getElementById("btnCancelGoalEntry").addEventListener("click", closeSheet);

    document.getElementById("btnSaveGoalEntry").addEventListener("click", async () => {
      const title = document.getElementById("geTitle").value.trim();
      if (!title) {
        markFieldError(document.getElementById("geTitle"));
        alert(tr("err_title", lang));
        document.getElementById("geTitle").focus();
        return;
      }
      const amt = parseEntryAmt();
      if (amt <= 0) {
        markFieldError(amtEl);
        alert(tr("err_amount", lang));
        amtEl.focus();
        return;
      }
      Store.addGoalEntry(goalId, {
        title,
        amount_toman: amt,
        date: document.getElementById("geDate").value.trim(),
        notes: document.getElementById("geNotes").value.trim()
      });
      const saveButton = document.getElementById("btnSaveGoalEntry");
      setButtonLoading(saveButton, true);
      try { await Store.flush(); } catch (_) { setButtonLoading(saveButton, false); return; }
      closeSheet();
      showToast(tr("toast_saved", lang));
      renderCurrentTab();
    });
  }

  return {
    renderGoals,
  };
};
