"use strict";

(window.AccountingFeatures ??= {}).transactionList = function ({
  bindTxItemButtons, buildTxCardHtml, escapeHtml, getLang, money, openTransactionModal,
  pageHeadHtml, renderCurrentTab, showToast,
}) {

  const Store = window.AppStore;
  const {
    ACCOUNTS, CATEGORIES, JALALI_MONTHS_FA, formatDateDisplay, formatNumber, getCategoryMeta,
    gregorianToJalali, jalaliToGregorian, toPersianDigits, tr,
  } = window.AppI18n;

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

// --- Calendar state (Jalali display, Gregorian cursor) ---
let txCalRange = "month"; // month | week | year
let txCalMode = "detailed"; // compact | list | detailed
let txCalView = "list"; // multi | list | single (weekly view only)
let txCalCursor = new Date();
const TX_CAL_WEEKDAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

function txCalJalaliParts(d) {
  return gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate()); // [jy, jm, jd]
}

function txCalJalaliLabel(d, lang) {
  const [jy, jm, jd] = txCalJalaliParts(d);
  return `${toPersianDigits(String(jd))} ${JALALI_MONTHS_FA[jm]} ${toPersianDigits(String(jy))}`;
}

function syncTxCalTabs() {
  const rangeEl = document.getElementById("txCalRange");
  const modeEl = document.getElementById("txCalMode");
  if (!rangeEl || !modeEl) return;
  rangeEl.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.range === txCalRange));
  modeEl.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.mode === txCalMode));
}

function renderTxYear(shell, lang, allTx) {
  const gy = txCalCursor.getFullYear();
  const [jy] = txCalJalaliParts(new Date(gy, 5, 1)); // Jalali year of this period
  const labelEl = document.getElementById("txCalLabel");
  if (labelEl) labelEl.textContent = toPersianDigits(String(jy));
  shell.className = "tx-shell";
  let out = `<div class="tx-year-grid">`;
  for (let jm = 1; jm <= 12; jm++) {
    const [gsy, gsm, gsd] = jalaliToGregorian(jy, jm, 1);
    const next = jalaliToGregorian(jy, jm + 1, 1);
    const end = new Date(next[0], next[1] - 1, next[2] - 1);
    const startISO = `${String(gsy).padStart(4, "0")}-${String(gsm).padStart(2, "0")}-${String(gsd).padStart(2, "0")}`;
    const endISO = `${String(end.getFullYear()).padStart(4, "0")}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
    const count = allTx.filter(
      (t) =>
        (t.transaction_date || t.iso_date) >= startISO &&
        (t.transaction_date || t.iso_date) <= endISO
    ).length;
    out += `<button type="button" class="tx-mini-month" data-month="${jm - 1}">
      <div class="tx-mini-title">${JALALI_MONTHS_FA[jm]}</div>
      <div class="tx-mini-dots">${Array.from({ length: Math.min(count, 12) }, () => '<i></i>').join("")}</div>
      <div class="tx-mini-caption">${toPersianDigits(String(count))} ${lang === "fa" ? "تراکنش" : "tx"}</div>
    </button>`;
  }
  out += "</div>";
  shell.innerHTML = out;
  shell.querySelectorAll(".tx-mini-month").forEach((b) => {
    b.addEventListener("click", () => {
      const jm = Number(b.dataset.month) + 1;
      const [gy, gm] = jalaliToGregorian(jy, jm, 1);
      txCalCursor = new Date(gy, gm - 1, 1);
      txCalRange = "month";
      syncTxCalTabs();
      renderTxCalendar();
    });
  });
}

// Monthly grid view: all days of the month as cards in a 3-4 column grid,
// similar to the yearly view but with days instead of months.
function renderTxMonthGrid(shell, lang, allTx) {
  const y = txCalCursor.getFullYear();
  const m = txCalCursor.getMonth();
  const firstDay = new Date(y, m, 1);
  const lastDay = new Date(y, m + 1, 0);
  const daysInMonth = lastDay.getDate();
  const todayISO = new Date().toISOString().slice(0, 10);

  const [jy, jm] = txCalJalaliParts(new Date(y, m, 1));
  const labelEl = document.getElementById("txCalLabel");
  if (labelEl) {
    labelEl.textContent = `${JALALI_MONTHS_FA[jm]} ${toPersianDigits(String(jy))}`;
  }

  shell.className = "tx-shell";
  let out = `<div class="tx-month-grid">`;

  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(y, m, d);
    const iso = date.toISOString().slice(0, 10);
    const [, , jd] = txCalJalaliParts(date);
    const items = allTx.filter((t) => (t.transaction_date || t.iso_date) === iso);
    const today = iso === todayISO;

    out += `<button type="button" class="tx-mini-day ${today ? "today" : ""}" data-day="${d}" data-iso="${iso}">
      <div class="tx-mini-day-num">${toPersianDigits(String(jd))}</div>
      <div class="tx-mini-day-dots">${Array.from({ length: Math.min(items.length, 8) }, () => '<i></i>').join("")}</div>
      <div class="tx-mini-day-caption">${items.length > 0 ? toPersianDigits(String(items.length)) : ""}</div>
    </button>`;
  }

  out += "</div>";
  shell.innerHTML = out;

  shell.querySelectorAll(".tx-mini-day").forEach((b) => {
    b.addEventListener("click", () => {
      const iso = b.dataset.iso;
      const [gy, gm, gd] = iso.split("-").map(Number);
      txCalCursor = new Date(gy, gm - 1, gd);
      txCalRange = "week";
      txCalView = "single";
      syncTxCalTabs();
      renderTxCalendar();
    });
  });
}

function renderTxCalendar() {
  const shell = document.getElementById("txCalShell");
  if (!shell) return;
  const lang = getLang();
  const allTx = Store.listTransactions({ tx_type: "all" });
  const todayISO = new Date().toISOString().slice(0, 10);

  if (txCalRange === "year") {
    renderTxYear(shell, lang, allTx);
    return;
  }

  if (txCalRange === "month" && txCalMode === "grid") {
    renderTxMonthGrid(shell, lang, allTx);
    return;
  }

  const y = txCalCursor.getFullYear();
  const m = txCalCursor.getMonth();
  const start = new Date(y, m, 1);
  const wd = (start.getDay() + 1) % 7; // week starts on Saturday (Iranian calendar)
  start.setDate(start.getDate() - wd);

  let count, end;
  if (txCalRange === "week") {
    if (txCalView === "single") {
      // Single day view: show only the cursor date
      count = 1;
      end = new Date(start);
      end.setDate(start.getDate());
    } else {
      // Multi-day / list: show full week
      count = 7;
      end = new Date(start);
      end.setDate(start.getDate() + 6);
    }
  } else {
    count = 42;
    end = new Date(start);
    end.setDate(start.getDate() + count - 1);
  }

  const [jy, jm] = txCalJalaliParts(new Date(y, m, 1));
  const labelEl = document.getElementById("txCalLabel");
  if (labelEl) {
    if (txCalRange === "week" && txCalView === "single") {
      const [sy, sm, sd] = txCalJalaliParts(start);
      labelEl.textContent = `${JALALI_MONTHS_FA[sm]} ${toPersianDigits(String(sd))} ${toPersianDigits(String(sy))}`;
    } else if (txCalRange === "week") {
      labelEl.textContent = `${txCalJalaliLabel(start, lang)} ${lang === "fa" ? "تا" : "to"} ${txCalJalaliLabel(end, lang)}`;
    } else {
      labelEl.textContent = `${JALALI_MONTHS_FA[jm]} ${toPersianDigits(String(jy))}`;
    }
  }

  shell.className = `tx-shell ${txCalRange === "week" ? "tx-week-view" : ""} ${txCalView ? `view-${txCalView}` : ""} mode-${txCalMode}`;
  let out = "";

  if (txCalRange === "week" && txCalView === "list") {
    // List view: vertical list of days
    out += `<div class="tx-week-list">`;
    for (let i = 0; i < count; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      const [, , jd] = txCalJalaliParts(d);
      const weekday = TX_CAL_WEEKDAYS[(d.getDay() + 1) % 7];
      const items = allTx.filter((t) => (t.transaction_date || t.iso_date) === iso);
      const today = iso === todayISO;
      out += `<div class="tx-day-list ${today ? "today" : ""}">
        <div class="tx-day-list-head">
          <span class="tx-day-list-wd">${weekday}</span>
          <span class="tx-day-list-num">${toPersianDigits(String(jd))}</span>
        </div>
        <div class="tx-day-events">
          ${items
            .map(
              (t) =>
                `<div class="tx-day-event" style="--tx-color:${getCategoryMeta(t.category).color}" title="${escapeHtml(t.title)}"><i class="tx-day-mark"></i><span class="tx-day-text">${escapeHtml(t.title)}</span></div>`
            )
            .join("")}
        </div>
      </div>`;
    }
    out += `</div>`;
  } else {
    // Grid view (month or week multi/single)
    out += `<div class="tx-weekdays">${TX_CAL_WEEKDAYS.map((d) => `<div>${d}</div>`).join("")}</div><div class="tx-cal-grid">`;
    for (let i = 0; i < count; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      const [, , jd] = txCalJalaliParts(d);
      const items = allTx.filter((t) => (t.transaction_date || t.iso_date) === iso);
      const today = iso === todayISO;
      const outside = txCalRange === "month" && d.getMonth() !== m;
      out += `<div class="tx-day ${outside ? "outside" : ""} ${today ? "today" : ""}">
        <span class="tx-day-num">${toPersianDigits(String(jd))}</span>
        <div class="tx-day-events">
          ${items
            .map(
              (t) =>
                `<div class="tx-day-event" style="--tx-color:${getCategoryMeta(t.category).color}" title="${escapeHtml(t.title)}"><i class="tx-day-mark"></i><span class="tx-day-text">${escapeHtml(t.title)}</span></div>`
            )
            .join("")}
        </div>
      </div>`;
    }
    out += "</div>";
  }
  shell.innerHTML = out;
}

// Pointer drag reorder for the transaction grid (manual sort mode only).
// Only the 6-dot drag handle (⠿) initiates a drag; touching the card body scrolls normally.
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

  const [jy, jm] = txCalJalaliParts(txCalCursor);

  container.innerHTML = `
      ${pageHeadHtml({
        title: tr("tab_transactions", lang),
        sub: tr("tx_page_sub", lang),
        actionHtml: `<button type="button" class="icon-btn" id="btnTxPageAdd" aria-label="${tr("tab_add", lang)}">＋</button>`,
        lang
      })}
      <div class="tx-page">
        <div class="tx-summary">
          <div class="tx-stat tx-inc"><span>${tr("shown_income", lang)}</span><strong id="txSumIncome">${money(totals.income, lang)}</strong></div>
          <div class="tx-stat tx-out"><span>${tr("shown_expense", lang)}</span><strong id="txSumExpense">${money(totals.expense, lang)}</strong></div>
          <div class="tx-stat"><span>${lang === "fa" ? "تعداد" : "Count"}</span><strong id="txStatCount">${formatNumber(filtered.length, lang)} ${lang === "fa" ? "مورد" : "items"}</strong></div>
        </div>

        <div class="Search">
          <span class="search-icon" aria-hidden="true">🔎</span>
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

        <div class="tx-divider"></div>

        <section class="tx-calendar" aria-labelledby="txCalHeading">
          <h2 id="txCalHeading" class="tx-cal-title">${lang === "fa" ? "تقویم تراکنش‌ها" : "Transaction Calendar"}</h2>
          <p class="tx-cal-sub">${lang === "fa" ? "نمای کلی تراکنش‌ها در طول زمان" : "Transactions over time"}</p>
          <div class="tx-cal-toolbar">
            <div class="tx-cal-segment" id="txCalRange">
              <button type="button" data-range="month" class="${txCalRange === "month" ? "active" : ""}">${lang === "fa" ? "ماهانه" : "Monthly"}</button>
              <button type="button" data-range="week" class="${txCalRange === "week" ? "active" : ""}">${lang === "fa" ? "هفتگی" : "Weekly"}</button>
              <button type="button" data-range="year" class="${txCalRange === "year" ? "active" : ""}">${lang === "fa" ? "سالانه" : "Yearly"}</button>
            </div>
            <div class="tx-cal-segment" id="txCalMode">
              <button type="button" data-mode="compact" class="${txCalMode === "compact" ? "active" : ""}">${lang === "fa" ? "فشرده" : "Compact"}</button>
              <button type="button" data-mode="list" class="${txCalMode === "list" ? "active" : ""}">${lang === "fa" ? "خطی" : "List"}</button>
              <button type="button" data-mode="detailed" class="${txCalMode === "detailed" ? "active" : ""}">${lang === "fa" ? "جزئیات" : "Detailed"}</button>
              <button type="button" data-mode="grid" class="${txCalMode === "grid" ? "active" : ""}">${lang === "fa" ? "شبکه" : "Grid"}</button>
            </div>
          </div>

          ${txCalRange === "week"
            ? `
          <div class="tx-cal-view-toggle">
            <button type="button" class="tx-cal-view-btn ${txCalView === "multi" ? "active" : ""}" data-view="multi">${lang === "fa" ? "چند روزه" : "Multi-day"}</button>
            <button type="button" class="tx-cal-view-btn ${txCalView === "list" ? "active" : ""}" data-view="list">${lang === "fa" ? "لیستی" : "List"}</button>
            <button type="button" class="tx-cal-view-btn ${txCalView === "single" ? "active" : ""}" data-view="single">${lang === "fa" ? "یک روزه" : "Single day"}</button>
          </div>
          `
            : ""
          }
          <div class="tx-cal-head">
            <div class="tx-cal-controls">
              <button type="button" class="tx-nav-btn" id="txCalPrev" aria-label="${lang === "fa" ? "قبلی" : "Previous"}">‹</button>
              <button type="button" class="tx-nav-btn" id="txCalNext" aria-label="${lang === "fa" ? "بعدی" : "Next"}">›</button>
              <button type="button" class="btn-ghost" id="txCalToday">${lang === "fa" ? "امروز" : "Today"}</button>
            </div>
            <div class="tx-cal-label" id="txCalLabel">${JALALI_MONTHS_FA[jm]}${toPersianDigits(String(jy))}</div>
          </div>
          <div class="tx-shell" id="txCalShell"></div>
          <div class="tx-cal-footer"><span>● ${lang === "fa" ? "تراکنش‌های ثبت‌شده" : "Recorded transactions"}</span><span>${lang === "fa" ? "برای مشاهدهٔ بازهٔ دیگر از فلش‌ها استفاده کن." : "Use the arrows to change the period."}</span></div>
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

  const rangeEl = document.getElementById("txCalRange");
  const modeEl = document.getElementById("txCalMode");
  rangeEl.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    txCalRange = b.dataset.range;
    syncTxCalTabs();
    renderTxCalendar();
  });
  modeEl.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    txCalMode = b.dataset.mode;
    syncTxCalTabs();
    renderTxCalendar();
  });
  document.getElementById("txCalPrev").addEventListener("click", () => {
    if (txCalRange === "year") txCalCursor.setFullYear(txCalCursor.getFullYear() - 1);
    else if (txCalRange === "week") txCalCursor.setDate(txCalCursor.getDate() - 7);
    else txCalCursor.setMonth(txCalCursor.getMonth() - 1);
    renderTxCalendar();
  });
  document.getElementById("txCalNext").addEventListener("click", () => {
    if (txCalRange === "year") txCalCursor.setFullYear(txCalCursor.getFullYear() + 1);
    else if (txCalRange === "week") txCalCursor.setDate(txCalCursor.getDate() + 7);
    else txCalCursor.setMonth(txCalCursor.getMonth() + 1);
    renderTxCalendar();
  });
  document.getElementById("txCalToday").addEventListener("click", () => {
    txCalCursor = new Date();
    txCalRange = "month";
    syncTxCalTabs();
    renderTxCalendar();
  });

  // Weekly view toggle (multi / list / single day)
  document.querySelectorAll(".tx-cal-view-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const view = e.currentTarget.getAttribute("data-view");
      if (view) {
        txCalView = view;
        document.querySelectorAll(".tx-cal-view-btn").forEach((b) =>
          b.classList.toggle("active", b === e.currentTarget)
        );
        renderTxCalendar();
      }
    });
  });

  syncTxCalTabs();
  renderTxCalendar();
  bindTxItemButtons(container, lang);
}

  function setTransactionFilters(filters = {}) {
    txFilters = { tx_type: "all", category: "all", account: "all", search: "", ...filters };
  }

  return {
    renderTransactions, setTransactionFilters,
  };
};
