"use strict";

(window.AccountingFeatures ??= {}).transactionCards = function ({
  cloneUndoSnapshot, deleteIconSvg, editIconSvg, escapeHtml, getMasked, money,
  onEditTransaction, renderCurrentTab, showToast, showUndoDelete,
}) {
  const Store = window.AppStore;
  const { formatDateDisplay, formatNumber, getAccountMeta, getCategoryMeta, getNecessityMeta, tomanToWords, tr } = window.AppI18n;

  const expandedTxIds = new Set();

  function expandTransactionCard(id) {
    if (id) expandedTxIds.add(id);
  }

  function buildTxCardHtml(tx, lang, readOnly = false, manual = false) {
    const isInc = tx.tx_type === "income";
    const isMicro = tx.tx_type === "micro";
    const cat = getCategoryMeta(tx.category);
    const acc = getAccountMeta(tx.account);
    const nec = getNecessityMeta(tx.necessity);
    const dateStr = formatDateDisplay(
      tx.transaction_date || tx.iso_date,
      tx.transaction_jalali_date || tx.jalali_date,
      lang
    );
    const sign = isInc ? "+ " : "- ";
    const isExpanded = expandedTxIds.has(tx.id);
    const firstTag = String(tx.tags || "").split(",").map((s) => s.trim()).filter(Boolean)[0] || "";

    // Three stacked lines keep every title readable: the icon and the full
    // title share the first line, the amount and its category share the second,
    // and the edit/delete buttons sit on their own rail underneath. Before,
    // the title shared one line with the amount and the two 36px buttons on a
    // 390px phone, so only a handful of characters fit.
    return `
      <div class="tx-item ${isExpanded ? "expanded" : ""}" data-tx-card="${tx.id}" data-color="${cat.color}">
        <div class="tx-main-row">
          <div class="tx-head-row">
            <div class="tx-cat-icon" style="background:${cat.color}22;color:${cat.color}" aria-hidden="true">
              ${escapeHtml(cat.icon)}
            </div>
            <button type="button" class="tx-title-btn" data-toggle-tx="${tx.id}" title="${tr("click_title_hint", lang)}">
              <span class="tx-title-text">${escapeHtml(tx.title)}</span>
              <span class="tx-expand-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
            </button>
            <button type="button" class="tx-drag-handle" aria-label="${lang === "fa" ? "جابجایی کارت" : "Reorder card"}" title="${lang === "fa" ? "برای جابه‌جایی، دستگیر را بکشید" : "Drag the handle to reorder"}" ${manual ? "" : "disabled"}>${window.AppIcons.svg("grip")}</button>
          </div>

          <div class="tx-meta-row">
            <div class="tx-amount ${isInc ? "income" : isMicro ? "micro" : "expense"}">
              ${sign}${money(tx.amount_toman, lang)}
            </div>
            <div class="tx-sub">
              ${isMicro ? `<span class="tx-type-badge micro">${window.AppIcons.svg("bolt")} ${tr("type_micro", lang)}</span> ` : ""}${cat[lang]} ${tx.merchant ? `• ${escapeHtml(tx.merchant)}` : ""}
            </div>
            ${readOnly ? `<div class="tx-date tx-date-end">${dateStr}</div>` : ""}
          </div>

          ${
            readOnly
              ? ""
              : `<div class="tx-foot-row">
            <div class="tx-date">${dateStr}</div>
            ${firstTag ? `<span class="tx-tag">${escapeHtml(firstTag)}</span>` : ""}
            <div class="tx-icon-actions">
              <button type="button" class="icon-action-btn" data-edit-id="${tx.id}" title="${tr("btn_edit", lang)}" aria-label="${tr("btn_edit", lang)}">${editIconSvg()}</button>
              <button type="button" class="icon-action-btn danger" data-del-id="${tx.id}" title="${tr("btn_delete", lang)}" aria-label="${tr("btn_delete", lang)}">${deleteIconSvg()}</button>
            </div>
          </div>`
          }
        </div>

        <!-- Expandable Details Drawer when Title is clicked -->
        <div class="tx-more-drawer">
          <div style="color:var(--income);font-weight:700;margin-bottom:8px;">
            ${getMasked() ? "••••••" : tomanToWords(tx.amount_toman, lang)}
          </div>
          <div class="tx-detail-grid">
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_category", lang)}</span>
              <span class="tx-detail-val">${escapeHtml(cat.icon)} ${escapeHtml(cat[lang])}</span>
            </div>
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_account", lang)}</span>
              <span class="tx-detail-val">${escapeHtml(acc.icon)} ${escapeHtml(acc[lang])}</span>
            </div>
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_merchant", lang)}</span>
              <span class="tx-detail-val">${escapeHtml(tx.merchant || "—")}</span>
            </div>
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_necessity", lang)}</span>
              <span class="tx-detail-val" style="color:${nec.color}">${nec[lang]}</span>
            </div>
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_date", lang)}</span>
              <span class="tx-detail-val nazanin-num">${tx.jalali_date || ""} (${tx.iso_date || ""})</span>
            </div>
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_tags", lang)}</span>
              <span class="tx-detail-val">${escapeHtml(tx.tags || "—")}</span>
            </div>
          </div>
          ${
            tx.notes
              ? `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--border-color);">
                   <span class="tx-detail-lbl">${tr("lbl_notes", lang)}:</span>
                   <div class="tx-detail-val" style="margin-top:2px;">${escapeHtml(tx.notes)}</div>
                 </div>`
              : ""
          }
        </div>
      </div>
    `;
  }

  function bindTxItemButtons(container, lang) {
    container.querySelectorAll("[data-toggle-tx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-toggle-tx");
        const card = container.querySelector(`[data-tx-card="${id}"]`);
        const chev = btn.querySelector(".tx-expand-chevron");
        if (expandedTxIds.has(id)) {
          expandedTxIds.delete(id);
          if (card) card.classList.remove("expanded");
          if (chev) chev.textContent = "▾";
        } else {
          expandedTxIds.add(id);
          if (card) card.classList.add("expanded");
          if (chev) chev.textContent = "▴";
        }
      });
    });

    container.querySelectorAll("[data-edit-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        onEditTransaction(btn.getAttribute("data-edit-id"));
      });
    });

    container.querySelectorAll("[data-del-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-id");
        if (window.confirm(tr("confirm_delete", lang))) {
          const snapshot = cloneUndoSnapshot(Store.getTransaction(id));
          Store.deleteTransaction(id);
          expandedTxIds.delete(id);
          renderCurrentTab();
          showUndoDelete(() => { if (snapshot) Store.saveTransaction(snapshot); }, lang);
        }
      });
    });
  }

  return { bindTxItemButtons, buildTxCardHtml, expandTransactionCard };
};
