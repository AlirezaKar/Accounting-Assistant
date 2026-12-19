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

  const manualOrderSetting = "transaction_manual_order";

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
  const order = Store.getSettings()[manualOrderSetting];
  if (!Array.isArray(order) || !order.length) return items;
  const byId = new Map(items.map((t) => [String(t.id), t]));
  const ordered = [];
  for (const id of order) {
    if (!byId.has(id)) continue;
    ordered.push(byId.get(id));
    byId.delete(id);
  }
  return ordered.concat([...byId.values()]);
}

// Day groups: newest day first, day never split across two groups.
function buildTxDayGroups(items, lang, manual = false) {
  const byDay = new Map();
  const runs = [];
  for (const tx of items) {
    const key = Store.transactionDayKey(tx);
    if (manual) {
      if (runs.at(-1)?.[0] !== key) runs.push([key, []]);
      runs.at(-1)[1].push(tx);
    } else {
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(tx);
    }
  }
  const groups = manual ? runs : [...byDay].sort(([a], [b]) => b.localeCompare(a));
  return groups.map(([key, group]) => {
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
function buildTxGroupsHtml(items, lang, manual) {
  if (!items.length) return `<div class="tx-empty">${tr("empty_tx", lang)}</div>`;
  const customOrder = manual && Array.isArray(Store.getSettings()[manualOrderSetting]);
  return buildTxDayGroups(manual ? applyTxManualOrder(items) : items, lang, customOrder)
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

function moveTransaction(card, target, after) {
  const id = card.dataset.txCard;
  const targetId = target.dataset.txCard;
  const order = applyTxManualOrder(Store.listTransactions()).map((tx) => String(tx.id));
  if (!order.includes(id) || !order.includes(targetId) || id === targetId) return;
  order.splice(order.indexOf(id), 1);
  order.splice(order.indexOf(targetId) + Number(after), 0, id);
  Store.updateSetting(manualOrderSetting, order);
  renderCurrentTab();
  document.querySelector(`[data-tx-card="${id}"] .tx-drag-handle`)?.focus({ preventScroll: true });
}

function bindTxDrag(grid) {
  const scroller = grid.closest(".ios-content");
  let drag;

  function setTarget(target, after = false) {
    drag.target?.classList.remove("drop-before", "drop-after");
    drag.target = target;
    drag.after = after;
    target?.classList.add(after ? "drop-after" : "drop-before");
  }

  function locateTarget() {
    const target = document.elementFromPoint(drag.x, drag.y)?.closest("[data-tx-card]");
    if (!target || target === drag.card || !grid.contains(target)) {
      setTarget(null);
      return;
    }
    const bounds = target.getBoundingClientRect();
    const source = drag.card.getBoundingClientRect();
    const sameRow = Math.abs(source.top - bounds.top) < 8;
    const after = sameRow
      ? (drag.x > bounds.left + bounds.width / 2) === (document.dir !== "rtl")
      : drag.y > bounds.top + bounds.height / 2;
    setTarget(target, after);
  }

  function keepDragging() {
    if (!drag || !grid.isConnected) return;
    const bounds = scroller.getBoundingClientRect();
    const edge = 50;
    if (drag.y < bounds.top + edge) scroller.scrollTop -= 12;
    if (drag.y > bounds.bottom - edge) scroller.scrollTop += 12;
    locateTarget();
    drag.frame = requestAnimationFrame(keepDragging);
  }

  grid.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest(".tx-drag-handle");
    if (drag || !handle || handle.disabled || event.button !== 0) return;
    handle.setPointerCapture(event.pointerId);
    drag = {
      pointer: event.pointerId, card: handle.closest("[data-tx-card]"),
      x: event.clientX, y: event.clientY,
    };
  });

  grid.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (!drag.frame && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.frame) {
      drag.card.classList.add("dragging");
      keepDragging();
    }
  });

  function finish(event, commit) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (commit && drag.frame) {
      drag.x = event.clientX;
      drag.y = event.clientY;
      locateTarget();
    }
    const { card, target, after, frame } = drag;
    cancelAnimationFrame(frame);
    setTarget(null);
    card.classList.remove("dragging");
    drag = null;
    if (commit && target) moveTransaction(card, target, after);
  }

  grid.addEventListener("pointerup", (event) => finish(event, true));
  grid.addEventListener("pointercancel", (event) => finish(event, false));
  grid.addEventListener("lostpointercapture", (event) => finish(event, false));
  grid.addEventListener("keydown", (event) => {
    const handle = event.target.closest(".tx-drag-handle");
    if (!handle || handle.disabled || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const card = handle.closest("[data-tx-card]");
    const cards = [...grid.querySelectorAll("[data-tx-card]")];
    const after = event.key === "ArrowDown";
    const target = cards[cards.indexOf(card) + (after ? 1 : -1)];
    if (target) moveTransaction(card, target, after);
  });
}

function renderTransactions(container) {
  const lang = getLang();
  let sortSelect = document.getElementById("txSortSelect");
  const sortBy = sortSelect ? sortSelect.value : "manual";
  const manualMode = sortBy === "manual";
  const filtered = sortFilteredTx(Store.listTransactions(txFilters), sortBy, lang);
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
        ? "برای جابه‌جایی، دستگیره را بکش یا از کلیدهای بالا و پایین استفاده کن."
        : "Drag a handle or use its Up and Down arrow keys."
      : lang === "fa"
      ? "برای جابه‌جایی آزاد، «چیدمان دستی» را انتخاب کن."
      : 'Pick "Manual order" to drag cards into a custom order.';

  container.innerHTML = `
      ${pageHeadHtml({
        title: tr("tab_transactions", lang),
        sub: tr("tx_page_sub", lang),
        actionHtml: `<button type="button" class="icon-btn" id="btnTxPageAdd" aria-label="${tr("tab_add", lang)}">${window.AppIcons.svg("plus")}</button>`,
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
          <span class="search-icon" aria-hidden="true">${window.AppIcons.svg("search")}</span>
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
            ${window.AppIcons.svg("bolt")} ${tr("filter_micro", lang)}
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
          ${buildTxGroupsHtml(filtered, lang, manualMode)}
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
    listEl.innerHTML = buildTxGroupsHtml(items, lang, sortBySearch === "manual");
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
    Store.updateSetting(manualOrderSetting, null);
    sortSelect.value = "manual";
    renderTransactions(container);
    showToast(lang === "fa" ? "ترتیب اولیه بازگردانده شد" : "Order reset");
  });

  bindTxDrag(container.querySelector("#txListContainer"));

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
