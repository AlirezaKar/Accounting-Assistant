"use strict";

(window.AccountingFeatures ??= {}).transactionList = function ({
  bindTxItemButtons, buildTxCardHtml, escapeHtml, getLang, money, openTransactionModal,
  pageHeadHtml, renderCurrentTab, showToast, transactionCalendar,
}) {

  const Store = window.AppStore;
  const {
    ACCOUNTS, CATEGORIES, formatDateDisplay, formatNumber, getCategoryMeta, tr,
  } = window.AppI18n;

  let workspaceView = "list";
  let txFilters = {
    tx_type: "all",
    category: "all",
    account: "all",
    search: ""
  };

  // Groups an already date-sorted list under day headings, preserving order.
let txManualOrder = null;

// Sort an already-filtered transaction list. "manual" keeps the incoming
// order (callers apply applyTxManualOrder() when needed).
function sortFilteredTx(items, by, lang) {
  if (by === "manual") return items;
  const arr = [...items];
  const fa = (a, b) => String(a || "").localeCompare(String(b || ""), "fa");
  if (by === "date") {
    arr.sort(
      (a, b) =>
        String(b.transaction_date || b.iso_date || "").localeCompare(
          String(a.transaction_date || a.iso_date || "")
        )
    );
  } else if (by === "category") {
    arr.sort((a, b) => fa(getCategoryMeta(a.category).fa, getCategoryMeta(b.category).fa));
  } else if (by === "tag") {
    arr.sort((a, b) => fa((a.tags || ""), (b.tags || "")));
  } else if (by === "amount") {
    arr.sort((a, b) => Number(b.amount_toman || 0) - Number(a.amount_toman || 0));
  }
  return arr;
}

// Apply the user-defined drag order. Ids missing from the list are appended.
function applyTxManualOrder(items) {
  if (!txManualOrder || !txManualOrder.length) return items;
  const byId = new Map(items.map((t) => [t.id, t]));
  const ordered = txManualOrder.filter((id) => byId.has(id)).map((id) => byId.get(id));
  items.forEach((t) => { if (!txManualOrder.includes(t.id)) ordered.push(t); });
  return ordered;
}

// Day groups: newest day first, day never split across two groups.
function buildTxDayGroups(items, lang) {
  const byDay = new Map();
  for (const tx of items) {
    const key = Store.transactionDayKey(tx);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(tx);
  }
  return [...byDay.entries()]
    .sort((a, b) => (a[0] === b[0] ? 0 : a[0] < b[0] ? 1 : -1))
    .map(([key, group]) => {
      const first = group[0];
      const label = key === "0000-00-00"
        ? formatDateDisplay(
            first.transaction_date || first.iso_date,
            first.transaction_jalali_date || first.jalali_date,
            lang
          )
        : formatDateDisplay(key, "", lang);
      return { key, label, items: group };
    });
}

// Day-separated HTML (day labels + cards) for an already-sorted item list.
// Reused by the search input so the list updates without a full page render.
function buildTxGroupsHtml(items, lang) {
  if (!items.length) return `<div class="tx-empty">${tr("empty_tx", lang)}</div>`;
  const manual = document.getElementById("txSortSelect")?.value === "manual";
  const ordered = manual ? applyTxManualOrder(items) : items;
  return buildTxDayGroups(ordered, lang)
    .map(
      (g) => `
        <div class="day-label"><span>${escapeHtml(g.label)}</span><span class="nazanin-num">${formatNumber(g.items.length, lang)}</span></div>
        ${g.items.map((t) => buildTxCardHtml(t, lang, false, manual)).join("")}
      `
    )
    .join("");
}

// Totals for the currently shown (filtered) rows. Every non-income type
// (expense + micro) counts as an expense — same semantics as getSummary().
function txShownTotals(items) {
  let income = 0;
  let expense = 0;
  for (const t of items) {
    const amt = Number(t.amount_toman) || 0;
    if (t.tx_type === "income") income += amt;
    else expense += amt;
  }
  return { income, expense };
}

let txDragBound = false;
let txIsDragging = false;

function bindTxDrag() {
  if (txDragBound) return;
  txDragBound = true;
  let dragId = null;
  let dragCardEl = null;
  const startDrag = (e) => {
    if (txIsDragging) return;
    if (document.getElementById("txSortSelect")?.value !== "manual") return;
    const handle = e.target.closest(".tx-drag-handle");
    if (!handle) return;
    const card = handle.closest("[data-tx-card]");
    if (!card) return;
    dragId = Number(card.dataset.txCard);
    dragCardEl = card;
    txIsDragging = true;
    card.classList.add("dragging");
    document.body.style.touchAction = "none";
    handle.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const moveDrag = (e) => {
    if (dragId === null || !dragCardEl || !txIsDragging) return;
    // Temporarily hide the dragged card so elementFromPoint finds the card underneath
    dragCardEl.style.display = "none";
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-tx-card]");
    dragCardEl.style.display = "";
    document.querySelectorAll(".drop-target").forEach((x) => x.classList.remove("drop-target"));
    if (!target || Number(target.dataset.txCard) === dragId) return;
    target.classList.add("drop-target");
    const grid = document.getElementById("txListContainer");
    const dragged = grid.querySelector(`[data-tx-card="${dragId}"]`);
    if (!dragged) return;
    const rect = target.getBoundingClientRect();
    if (e.clientY < rect.top + rect.height / 2) grid.insertBefore(dragged, target);
    else grid.insertBefore(dragged, target.nextSibling);
  };
  const endDrag = () => {
    if (!txIsDragging) return;
    txIsDragging = false;
    document.body.style.touchAction = "";
    document.querySelectorAll("[data-tx-card]").forEach((x) => x.classList.remove("dragging", "drop-target"));
    const grid = document.getElementById("txListContainer");
    if (grid) txManualOrder = [...grid.querySelectorAll("[data-tx-card]")].map((x) => Number(x.dataset.txCard));
    dragId = null;
    dragCardEl = null;
    renderCurrentTab();
  };
  document.addEventListener("pointerdown", startDrag, { passive: false });
  document.addEventListener("pointermove", moveDrag);
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);
}

function renderTransactions(container) {
  const lang = getLang();
  let sortSelect = document.getElementById("txSortSelect");
  const sortBy = sortSelect ? sortSelect.value : "manual";
  const manualMode = sortBy === "manual";
  const filtered = manualMode
    ? applyTxManualOrder(sortFilteredTx(Store.listTransactions(txFilters), "manual", lang))
    : sortFilteredTx(Store.listTransactions(txFilters), sortBy, lang);
  const totals = txShownTotals(filtered);

  const catOptions = [
    `<option value="all">${tr("filter_all_cats", lang)}</option>`,
    ...CATEGORIES.map(
      (c) =>
        `<option value="${c.id}" ${txFilters.category === c.id ? "selected" : ""}>${escapeHtml(c.icon)} ${escapeHtml(c[lang])}</option>`
    )
  ].join("");

  const accOptions = [
    `<option value="all">${tr("filter_all_accs", lang)}</option>`,
    ...ACCOUNTS.map(
      (a) =>
        `<option value="${escapeHtml(a.id)}" ${txFilters.account === a.id ? "selected" : ""}>${escapeHtml(a.icon)} ${escapeHtml(a[lang])}</option>`
    )
  ].join("");

  const sortOptions = [
    `<option value="manual" ${sortBy === "manual" ? "selected" : ""}>${lang === "fa" ? "چیدمان دستی" : "Manual order"}</option>`,
    `<option value="date" ${sortBy === "date" ? "selected" : ""}>${lang === "fa" ? "تاریخ" : "Date"}</option>`,
    `<option value="category" ${sortBy === "category" ? "selected" : ""}>${lang === "fa" ? "دسته‌بندی" : "Category"}</option>`,
    `<option value="amount" ${sortBy === "amount" ? "selected" : ""}>${lang === "fa" ? "مبلغ" : "Amount"}</option>`
  ].join("");

  const sortHint =
    manualMode
      ? lang === "fa"
        ? "برای جابه‌جایی، دستگیرهٔ هر کارت را بکش."
        : "Drag card handles to reorder."
      : lang === "fa"
      ? "برای جابه‌جایی آزاد، «چیدمان دستی» را انتخاب کن."
      : 'Pick "Manual order" to drag cards into a custom order.';

  container.innerHTML = `
      ${pageHeadHtml({
        title: tr("tab_transactions", lang),
        sub: tr("tx_page_sub", lang),
        actionHtml: `<button type="button" class="icon-btn" id="btnTxPageAdd" aria-label="${tr("tab_add", lang)}">＋</button>`,
        lang
      })}
      <div class="tx-workspace" data-view="${workspaceView}">
        <div class="tx-workspace-switch" role="group" aria-label="${lang === "fa" ? "نمای تراکنش‌ها" : "Transaction view"}">
          <button type="button" data-workspace-view="list" aria-pressed="${workspaceView === "list"}">${lang === "fa" ? "فهرست" : "List"}</button>
          <button type="button" data-workspace-view="calendar" aria-pressed="${workspaceView === "calendar"}">${lang === "fa" ? "تقویم" : "Calendar"}</button>
        </div>
        <div class="tx-page">
        <div class="tx-summary">
          <div class="tx-stat tx-inc"><span>${tr("shown_income", lang)}</span><strong id="txSumIncome">${money(totals.income, lang)}</strong></div>
          <div class="tx-stat tx-out"><span>${tr("shown_expense", lang)}</span><strong id="txSumExpense">${money(totals.expense, lang)}</strong></div>
          <div class="tx-stat"><span>${lang === "fa" ? "تعداد" : "Count"}</span><strong id="txStatCount">${formatNumber(filtered.length, lang)} ${lang === "fa" ? "مورد" : "items"}</strong></div>
        </div>

        <div class="Search">
          <span class="search-icon" aria-hidden="true">${window.uiIcon("search")}</span>
          <input
            type="text"
            class="ios-input"
            id="txSearchInput"
            placeholder="${tr("search_placeholder", lang)}"
            value="${escapeHtml(txFilters.search)}"
            aria-label="${tr("search_placeholder", lang)}"
          />
        </div>

        <div class="filter-pills">
          <button class="pill-btn ${txFilters.tx_type === "all" ? "active" : ""}" data-type-pill="all" aria-pressed="${txFilters.tx_type === "all"}">
            ${tr("filter_all", lang)}
          </button>
          <button class="pill-btn ${txFilters.tx_type === "expense" ? "active" : ""}" data-type-pill="expense" aria-pressed="${txFilters.tx_type === "expense"}">
            − ${tr("filter_expense", lang)}
          </button>
          <button class="pill-btn ${txFilters.tx_type === "income" ? "active" : ""}" data-type-pill="income" aria-pressed="${txFilters.tx_type === "income"}">
            + ${tr("filter_income", lang)}
          </button>
          <button class="pill-btn ${txFilters.tx_type === "micro" ? "active" : ""}" data-type-pill="micro" aria-pressed="${txFilters.tx_type === "micro"}">
            ⚡ ${tr("filter_micro", lang)}
          </button>
        </div>

        <div class="filter-selects-row">
          <select class="ios-select" id="txCatFilter">${catOptions}</select>
          <select class="ios-select" id="txAccFilter">${accOptions}</select>
        </div>

        <div class="note-text" style="margin:0 2px;">${tr("click_title_hint", lang)}</div>

        <!-- Flat sort bar below filters (no dedicated box) -->
        <div class="tx-sort-bar">
          <div class="tx-sort-group">
            <label for="txSortSelect">${lang === "fa" ? "مرتب‌سازی بر اساس" : "Sort by"}</label>
            <select class="ios-select" id="txSortSelect">${sortOptions}</select>
          </div>
          <span class="tx-view-note" id="txSortHint">${sortHint}</span>
          <button type="button" class="btn-ghost" id="txResetOrder">${lang === "fa" ? "بازنشانی ترتیب" : "Reset order"}</button>
        </div>

        <div class="tx-grid" id="txListContainer">
          ${buildTxGroupsHtml(filtered, lang)}
        </div>

        </div>
        <section class="tx-calendar" aria-labelledby="txCalHeading">
          <h2 id="txCalHeading">${lang === "fa" ? "تقویم تراکنش‌ها" : "Transaction Calendar"}</h2>
          <div id="txCalShell"></div>
        </section>
      </div>
    `;

  sortSelect = container.querySelector("#txSortSelect") || sortSelect;

  document.getElementById("btnTxPageAdd").addEventListener("click", () => {
    openTransactionModal("expense");
  });

  const searchEl = document.getElementById("txSearchInput");
  searchEl.addEventListener("input", (e) => {
    txFilters.search = e.target.value;
    const sortBySearch = document.getElementById("txSortSelect")?.value || "manual";
    const items = sortFilteredTx(Store.listTransactions(txFilters), sortBySearch, lang);
    const nextTotals = txShownTotals(items);
    const listEl = document.getElementById("txListContainer");
    listEl.innerHTML = buildTxGroupsHtml(items, lang);
    document.getElementById("txSumIncome").textContent = money(nextTotals.income, lang);
    document.getElementById("txSumExpense").textContent = money(nextTotals.expense, lang);
    document.getElementById("txStatCount").textContent = `${formatNumber(items.length, lang)} ${lang === "fa" ? "مورد" : "items"}`;
    bindTxItemButtons(listEl, lang);
    transactionCalendar.mount(container.querySelector("#txCalShell"), items, lang);
  });

  container.querySelectorAll("[data-type-pill]").forEach((btn) => {
    btn.addEventListener("click", () => {
      txFilters.tx_type = btn.dataset.typePill;
      renderTransactions(container);
      container.querySelector('[data-type-pill][aria-pressed="true"]').focus({ preventScroll: true });
    });
  });

  document.getElementById("txCatFilter").addEventListener("change", (e) => {
    txFilters.category = e.target.value;
    renderTransactions(container);
  });

  document.getElementById("txAccFilter").addEventListener("change", (e) => {
    txFilters.account = e.target.value;
    renderTransactions(container);
  });

  sortSelect.addEventListener("change", () => {
    renderTransactions(container);
  });

  document.getElementById("txResetOrder").addEventListener("click", () => {
    txManualOrder = null;
    sortSelect.value = "manual";
    renderTransactions(container);
    showToast(lang === "fa" ? "ترتیب اولیه بازگردانده شد" : "Order reset");
  });

  bindTxDrag();

  const workspace = container.querySelector(".tx-workspace");
  const calendar = container.querySelector("#txCalShell");
  const viewButtons = [...workspace.querySelectorAll("[data-workspace-view]")];
  for (const button of viewButtons) {
    button.addEventListener("click", () => {
      workspaceView = button.dataset.workspaceView;
      workspace.dataset.view = workspaceView;
      for (const candidate of viewButtons) {
        candidate.setAttribute("aria-pressed", String(candidate === button));
      }
    });
  }
  transactionCalendar.mount(calendar, filtered, lang);
  bindTxItemButtons(container, lang);
}

  function setTransactionFilters(filters = {}) {
    workspaceView = "list";
    txFilters = { tx_type: "all", category: "all", account: "all", search: "", ...filters };
  }

  return {
    renderTransactions, setTransactionFilters,
  };
};
