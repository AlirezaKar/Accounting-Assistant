/**
 * Main UI Controller for the iOS / iPhone Personal Accounting Assistant Web App.
 * Includes:
 * - Spacious scrollable pages optimized for phone & desktop resolutions
 * - Click-on-Title expandable transaction details + compact icon-only (✏️ / 🗑️) actions
 * - Project & Goal-based Budget Manager (create goals + add data/entries to each goal)
 * - Live Currency Rate Fetcher using free public APIs + USD base rate auto-calculator
 * - Vazir & B Nazanin Persian typography selector
 */

(() => {
  const {
    CATEGORIES,
    ACCOUNTS,
    NECESSITY_LEVELS,
    CUSTOM_MERCHANTS,
    CUSTOM_TAGS,
    CUSTOM_TITLES,
    CMS_ICON_CHOICES,
    CMS_COLOR_CHOICES,
    tr,
    toEnglishDigits,
    todayJalaliStr,
    getDynamicTodayBanner,
    formatDateDisplay,
    formatNumber,
    formatToman,
    tomanToWords,
    getCategoryMeta,
    getAccountMeta,
    getNecessityMeta
  } = window.AppI18n;

  const Store = window.AppStore;

  let currentTab = "dashboard";
  let expandedTxIds = new Set();
  let txFilters = {
    tx_type: "all",
    category: "all",
    account: "all",
    search: ""
  };
  let converterState = {
    tomanAmount: 10000000,
    fxAmount: 100,
    fxCode: "USD"
  };
  let modalState = {
    editingId: null,
    tx_type: "expense"
  };

  function getLang() {
    return Store.getSettings().language || "fa";
  }

  function getTheme() {
    return Store.getSettings().theme || "dark";
  }

  function showToast(msg) {
    const el = document.getElementById("iosToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function applyAppearance() {
    const settings = Store.getSettings();
    const lang = settings.language || "fa";
    const theme = settings.theme || "dark";
    const fontChoice = settings.font_choice || "vazir_nazanin";
    const isFrame = settings.iphone_frame !== false;

    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
    document.documentElement.setAttribute("data-theme", theme);
    document.body.setAttribute("data-font", fontChoice);

    if (isFrame) {
      document.body.classList.add("iphone-frame-mode");
    } else {
      document.body.classList.remove("iphone-frame-mode");
    }

    document.getElementById("appTitle").textContent = tr("app_title", lang);
    document.getElementById("appSubtitle").textContent = tr("app_subtitle", lang);
    document.getElementById("btnLangToggle").textContent = lang === "fa" ? "EN" : "فارسی";
    document.getElementById("btnThemeToggle").textContent = theme === "dark" ? "☀️" : "🌙";

    const btnFrame = document.getElementById("btnFrameToggle");
    if (btnFrame) {
      btnFrame.textContent = isFrame
        ? tr("frame_toggle_full", lang)
        : tr("frame_toggle_iphone", lang);
    }

    const btnLock = document.getElementById("btnLockNow");
    if (btnLock) {
      btnLock.style.display = settings.app_pin ? "inline-flex" : "none";
    }

    const lblLockTitle = document.getElementById("lblLockTitle");
    if (lblLockTitle) {
      lblLockTitle.textContent = tr("lock_screen_title", lang);
      document.getElementById("lblLockSub").textContent = tr("lock_screen_sub", lang);
      document.getElementById("btnUnlockSubmit").textContent = tr("btn_unlock", lang);
    }

    document.getElementById("lblTabDashboard").textContent = tr("tab_dashboard", lang);
    document.getElementById("lblTabTransactions").textContent = tr("tab_transactions", lang);
    const lblTabCms = document.getElementById("lblTabCms");
    if (lblTabCms) lblTabCms.textContent = tr("tab_cms", lang);
    document.getElementById("lblTabConverter").textContent = tr("tab_converter", lang);
    document.getElementById("lblTabAnalytics").textContent = tr("tab_goals", lang);

    document.querySelectorAll(".tab-item[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === currentTab);
    });
  }

  function switchTab(tabName) {
    currentTab = tabName;
    applyAppearance();
    renderCurrentTab();
    const container = document.getElementById("iosContent");
    if (container) container.scrollTop = 0;
  }

  function renderCurrentTab() {
    const container = document.getElementById("iosContent");
    if (!container) return;

    if (currentTab === "dashboard") {
      renderDashboard(container);
    } else if (currentTab === "transactions") {
      renderTransactions(container);
    } else if (currentTab === "cms") {
      renderCms(container);
    } else if (currentTab === "converter") {
      renderConverter(container);
    } else if (currentTab === "analytics") {
      renderGoalsAndAnalytics(container);
    }
  }

  // --- SVG Donut Helper ---
  function buildDonutSvg(byCategory, lang) {
    const entries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((acc, [, v]) => acc + v, 0);
    if (total <= 0) {
      return `<div style="color:var(--text-secondary);font-size:13px;padding:12px 0;">${tr("empty_tx", lang)}</div>`;
    }

    const r = 44;
    const c = 2 * Math.PI * r;
    let offset = 0;
    const circles = entries
      .map(([catId, val]) => {
        const meta = getCategoryMeta(catId);
        const frac = val / total;
        const dash = frac * c;
        const svgCircle = `<circle cx="60" cy="60" r="${r}" fill="transparent" stroke="${meta.color}" stroke-width="18" stroke-dasharray="${dash} ${c - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)" />`;
        offset += dash;
        return svgCircle;
      })
      .join("");

    const legendRows = entries
      .slice(0, 6)
      .map(([catId, val]) => {
        const meta = getCategoryMeta(catId);
        const pct = ((val / total) * 100).toFixed(1);
        return `
          <div class="legend-item">
            <span class="legend-name">
              <span class="legend-dot" style="background:${meta.color}"></span>
              <span>${meta.icon} ${meta[lang]}</span>
            </span>
            <strong class="nazanin-num">${formatNumber(pct, lang, 1)}%</strong>
          </div>
        `;
      })
      .join("");

    return `
      <div class="donut-container">
        <div class="donut-svg-wrap">
          <svg viewBox="0 0 120 120" width="125" height="125">
            ${circles}
          </svg>
        </div>
        <div class="donut-legend">
          ${legendRows}
        </div>
      </div>
    `;
  }

  // --- Transaction Item Card HTML (Click Title to Expand + Compact Icon Buttons) ---
  function buildTxCardHtml(tx, lang) {
    const isInc = tx.tx_type === "income";
    const cat = getCategoryMeta(tx.category);
    const acc = getAccountMeta(tx.account);
    const nec = getNecessityMeta(tx.necessity);
    const dateStr = formatDateDisplay(tx.iso_date, tx.jalali_date, lang);
    const sign = isInc ? "+ " : "- ";
    const isExpanded = expandedTxIds.has(tx.id);

    return `
      <div class="tx-item ${isExpanded ? "expanded" : ""}" data-tx-card="${tx.id}">
        <div class="tx-main-row">
          <div class="tx-left">
            <div class="tx-cat-icon" style="background:${cat.color}22;color:${cat.color}">
              ${cat.icon}
            </div>
            <div class="tx-info">
              <button type="button" class="tx-title-btn" data-toggle-tx="${tx.id}" title="${tr("click_title_hint", lang)}">
                <span>${escapeHtml(tx.title)}</span>
                <span class="tx-expand-chevron">${isExpanded ? "▴" : "▾"}</span>
              </button>
              <div class="tx-sub">
                ${cat[lang]} ${tx.merchant ? `• ${escapeHtml(tx.merchant)}` : ""}
              </div>
            </div>
          </div>

          <div class="tx-right">
            <div class="tx-amount-col">
              <div class="tx-amount ${isInc ? "income" : "expense"}">
                ${sign}${formatToman(tx.amount_toman, lang)}
              </div>
              <div class="tx-date">${dateStr}</div>
            </div>
            <div class="tx-icon-actions">
              <button type="button" class="icon-action-btn" data-edit-id="${tx.id}" title="${tr("btn_edit", lang)}">✏️</button>
              <button type="button" class="icon-action-btn danger" data-del-id="${tx.id}" title="${tr("btn_delete", lang)}">🗑️</button>
            </div>
          </div>
        </div>

        <!-- Expandable Details Drawer when Title is clicked -->
        <div class="tx-more-drawer">
          <div style="color:var(--income);font-weight:700;margin-bottom:8px;">
            💬 ${tomanToWords(tx.amount_toman, lang)}
          </div>
          <div class="tx-detail-grid">
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_category", lang)}</span>
              <span class="tx-detail-val">${cat.icon} ${cat[lang]}</span>
            </div>
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_account", lang)}</span>
              <span class="tx-detail-val">${acc.icon} ${acc[lang]}</span>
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
        openTransactionModal("expense", btn.getAttribute("data-edit-id"));
      });
    });

    container.querySelectorAll("[data-del-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-id");
        if (window.confirm(tr("confirm_delete", lang))) {
          Store.deleteTransaction(id);
          showToast(tr("toast_deleted", lang));
          renderCurrentTab();
        }
      });
    });
  }

  // --- 1. Dashboard View ---
  function renderDashboard(container) {
    const lang = getLang();
    const settings = Store.getSettings();
    const summary = Store.getSummary();
    const recent = Store.listTransactions().slice(0, 6);
    const goals = summary.goals || [];
    const selectedGoal = summary.selected_goal;
    const activeGoalId = summary.dashboard_goal_id || "all";

    const goalsTarget = Math.max(summary.active_goal_target || 1, 1);
    const goalsSaved = summary.active_goal_saved || 0;
    const goalsPct = Math.min(Math.round((goalsSaved / goalsTarget) * 100), 100);
    const goalsRem = Math.max(goalsTarget - goalsSaved, 0);

    const showKpis = settings.dash_show_kpis !== false;
    const showBudget = settings.dash_show_budget !== false;
    const showCharts = settings.dash_show_charts !== false;
    const showRecent = settings.dash_show_recent !== false;

    const goalSelectorOptions = [
      `<option value="all" ${activeGoalId === "all" ? "selected" : ""}>${tr("dash_all_goals_opt", lang)}</option>`,
      ...goals.map(
        (g) =>
          `<option value="${g.id}" ${activeGoalId === g.id ? "selected" : ""}>${g.icon || "🎯"} ${escapeHtml(g.title)}</option>`
      )
    ].join("");

    const activeGoalTitle = selectedGoal
      ? `${selectedGoal.icon || "🎯"} ${escapeHtml(selectedGoal.title)}`
      : `🎯 ${tr("budget_title", lang)}`;

    container.innerHTML = `
      <!-- Dynamic Date & Quick Controls Banner -->
      <div class="dynamic-date-banner">
        <div id="liveDynamicDateBanner" class="nazanin-num" style="font-weight:800;font-size:13px;">
          ${getDynamicTodayBanner(lang)}
        </div>
        <div style="display:flex;gap:6px;">
          <button class="icon-pill-btn" id="btnQuickSyncDash" title="${tr("btn_update_data", lang)}">🔄</button>
          <button class="icon-pill-btn" id="btnCustomizeDash">${tr("dash_customize_btn", lang)}</button>
        </div>
      </div>

      ${
        showKpis
          ? `
      <!-- Hero Balance Card -->
      <div class="hero-card">
        <div class="hero-top">
          <span>${tr("hero_balance_label", lang)}</span>
          <span class="hero-savings-badge nazanin-num">
            ${tr("kpi_savings_rate", lang)}: ${formatNumber(summary.savings_rate.toFixed(1), lang, 1)}%
          </span>
        </div>
        <div class="hero-balance-value">${formatToman(summary.net_balance, lang)}</div>
        <div class="hero-balance-words">${tomanToWords(summary.net_balance, lang)}</div>
        <div class="hero-stats-grid">
          <div class="hero-stat-box">
            <span class="hero-stat-label">➕ ${tr("kpi_income", lang)}</span>
            <span class="hero-stat-val inc">${formatToman(summary.total_income, lang)}</span>
          </div>
          <div class="hero-stat-box">
            <span class="hero-stat-label">➖ ${tr("kpi_expense", lang)}</span>
            <span class="hero-stat-val exp">${formatToman(summary.total_expense, lang)}</span>
          </div>
        </div>
      </div>`
          : ""
      }

      <!-- Quick Add Purchase / Income Buttons -->
      <div class="quick-actions-row">
        <button class="btn-quick expense" id="btnQuickExpense">
          ${tr("btn_quick_expense", lang)}
        </button>
        <button class="btn-quick income" id="btnQuickIncome">
          ${tr("btn_quick_income", lang)}
        </button>
      </div>

      ${
        showBudget
          ? `
      <!-- Customizable Assigned Budget Goal Progress Card -->
      <div class="ios-card">
        <div class="card-header" style="flex-wrap:wrap;gap:8px;">
          <h3 class="card-title">${activeGoalTitle}</h3>
          <div style="display:flex;gap:6px;align-items:center;">
            ${
              goals.length > 0
                ? `<button class="icon-pill-btn" id="btnDashAddGoalEntry" style="color:var(--income);">➕</button>`
                : ""
            }
            <button class="link-btn" id="btnGoGoals">${tr("tab_goals", lang)} ←</button>
          </div>
        </div>
        <div style="margin-bottom:10px;">
          <select class="ios-select" id="dashGoalSelect" style="padding:7px 10px;font-size:13px;">
            ${goalSelectorOptions}
          </select>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${goalsPct}%"></div>
        </div>
        <div class="budget-meta">
          <span>${tr("budget_spent", lang)} <strong class="nazanin-num">${formatToman(goalsSaved, lang)}</strong> / <strong class="nazanin-num">${formatToman(goalsTarget, lang)}</strong> (${formatNumber(goalsPct, lang)}%)</span>
          <span>${tr("budget_remaining", lang)} <strong class="nazanin-num">${formatToman(goalsRem, lang)}</strong></span>
        </div>
      </div>`
          : ""
      }

      ${
        showCharts
          ? `
      <!-- Category Donut Chart Card -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">🍩 ${tr("chart_cat_title", lang)}</h3>
        </div>
        ${buildDonutSvg(summary.by_category, lang)}
      </div>`
          : ""
      }

      ${
        showRecent
          ? `
      <!-- Recent Transactions Card -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">🧾 ${tr("recent_tx_title", lang)}</h3>
          <button class="link-btn" id="btnDashViewAll">${tr("view_all", lang)}</button>
        </div>
        <div class="tx-list">
          ${
            recent.length > 0
              ? recent.map((t) => buildTxCardHtml(t, lang)).join("")
              : `<div style="text-align:center;color:var(--text-secondary);padding:16px;">${tr("empty_tx", lang)}</div>`
          }
        </div>
      </div>`
          : ""
      }
    `;

    document.getElementById("btnQuickSyncDash").addEventListener("click", () => {
      Store.updateAndSyncAllData();
      showToast(tr("toast_data_updated", lang));
      renderDashboard(container);
    });

    document.getElementById("btnCustomizeDash").addEventListener("click", () => {
      openDashboardCustomizeModal();
    });

    document.getElementById("btnQuickExpense").addEventListener("click", () => {
      openTransactionModal("expense");
    });
    document.getElementById("btnQuickIncome").addEventListener("click", () => {
      openTransactionModal("income");
    });

    const dashGoalSelect = document.getElementById("dashGoalSelect");
    if (dashGoalSelect) {
      dashGoalSelect.addEventListener("change", (e) => {
        Store.updateSetting("dashboard_goal_id", e.target.value || "all");
        renderDashboard(container);
      });
    }

    const btnDashAddGoalEntry = document.getElementById("btnDashAddGoalEntry");
    if (btnDashAddGoalEntry) {
      btnDashAddGoalEntry.addEventListener("click", () => {
        const targetG = selectedGoal || goals[0];
        if (targetG) openGoalEntryModal(targetG.id);
      });
    }

    const btnGoGoals = document.getElementById("btnGoGoals");
    if (btnGoGoals) {
      btnGoGoals.addEventListener("click", () => {
        switchTab("analytics");
      });
    }

    const btnDashViewAll = document.getElementById("btnDashViewAll");
    if (btnDashViewAll) {
      btnDashViewAll.addEventListener("click", () => {
        switchTab("transactions");
      });
    }

    bindTxItemButtons(container, lang);
  }

  function openDashboardCustomizeModal() {
    const lang = getLang();
    const settings = Store.getSettings();
    const goals = Store.listGoals();
    const curGoalId = settings.dashboard_goal_id || "all";

    const modal = document.getElementById("txModalBackdrop");
    const sheet = document.getElementById("txModalSheet");
    modal.classList.add("open");

    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="card-header">
        <h3 class="card-title">${tr("dash_customize_title", lang)}</h3>
        <button class="icon-pill-btn" id="btnCloseModal">✕</button>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("dash_select_goal_lbl", lang)}</label>
        <select class="ios-select" id="custGoalSelect">
          <option value="all" ${curGoalId === "all" ? "selected" : ""}>${tr("dash_all_goals_opt", lang)}</option>
          ${goals
            .map(
              (g) =>
                `<option value="${g.id}" ${curGoalId === g.id ? "selected" : ""}>${g.icon || "🎯"} ${escapeHtml(g.title)}</option>`
            )
            .join("")}
        </select>
      </div>

      <div class="form-group" style="display:flex;flex-direction:column;gap:10px;margin-top:14px;">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="chkShowKpis" ${settings.dash_show_kpis !== false ? "checked" : ""} />
          <span>${tr("dash_show_kpis", lang)}</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="chkShowBudget" ${settings.dash_show_budget !== false ? "checked" : ""} />
          <span>${tr("dash_show_budget", lang)}</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="chkShowCharts" ${settings.dash_show_charts !== false ? "checked" : ""} />
          <span>${tr("dash_show_charts", lang)}</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="chkShowRecent" ${settings.dash_show_recent !== false ? "checked" : ""} />
          <span>${tr("dash_show_recent", lang)}</span>
        </label>
      </div>

      <div class="quick-actions-row" style="margin-bottom:0;margin-top:16px;">
        <button type="button" class="btn-primary" id="btnSaveDashCust">${tr("btn_save", lang)}</button>
        <button type="button" class="btn-secondary" id="btnCancelDashCust">${tr("btn_cancel", lang)}</button>
      </div>
    `;

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelDashCust").addEventListener("click", closeTransactionModal);

    document.getElementById("btnSaveDashCust").addEventListener("click", () => {
      Store.updateSetting("dashboard_goal_id", document.getElementById("custGoalSelect").value || "all");
      Store.updateSetting("dash_show_kpis", document.getElementById("chkShowKpis").checked);
      Store.updateSetting("dash_show_budget", document.getElementById("chkShowBudget").checked);
      Store.updateSetting("dash_show_charts", document.getElementById("chkShowCharts").checked);
      Store.updateSetting("dash_show_recent", document.getElementById("chkShowRecent").checked);
      closeTransactionModal();
      showToast(tr("toast_saved", lang));
      renderCurrentTab();
    });
  }

  // --- CMS (Categories & Custom Data Manager) View ---
  let cmsEditingId = null;
  let cmsGroupFilter = "expense_category";

  function getCmsGroupLabel(gtype, lang) {
    const map = {
      expense_category: "cms_group_expense_cat",
      income_category: "cms_group_income_cat",
      account: "cms_group_account",
      necessity: "cms_group_necessity",
      merchant: "cms_group_merchant",
      tag: "cms_group_tag",
      quick_title: "cms_group_quick_title"
    };
    return tr(map[gtype] || gtype, lang);
  }

  function renderCms(container) {
    const lang = getLang();
    const allItems = Store.listCmsItems();
    const editingItem = cmsEditingId ? allItems.find((x) => x.id === cmsEditingId) : null;
    const filtered =
      cmsGroupFilter === "all"
        ? allItems
        : allItems.filter((x) => x.group_type === cmsGroupFilter);

    const groups = [
      "expense_category",
      "income_category",
      "account",
      "necessity",
      "merchant",
      "tag",
      "quick_title"
    ];

    const curGroup = cmsGroupFilter;
    const curIcon = editingItem ? editingItem.icon || "" : "";
    const curColor = editingItem ? editingItem.color || "#10B981" : "#10B981";

    container.innerHTML = `
      <div class="cms-subnav" role="tablist" aria-label="${tr("cms_title", lang)}">
        ${groups.map((g) => `<button type="button" role="tab" aria-selected="${g === cmsGroupFilter}" class="chip-btn ${g === cmsGroupFilter ? "active" : ""}" data-cms-page="${g}">${getCmsGroupLabel(g, lang)}</button>`).join("")}
      </div>
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("cms_title", lang)}</h3>
          <button class="icon-pill-btn" id="btnResetCmsDefaults">${tr("cms_btn_reset_defaults", lang)}</button>
        </div>
        <p style="font-size:12.5px;color:var(--text-secondary);margin-top:0;">
          ${tr("cms_subtitle", lang)}
        </p>

        <h4>${getCmsGroupLabel(curGroup, lang)}</h4>
        <input type="hidden" id="cmsGroupInput" value="${curGroup}" />
        <div class="filter-selects-row form-group">
          <div>
            <label class="form-label">${tr("cms_lbl_name_fa", lang)}</label>
            <input
              type="text"
              class="ios-input"
              id="cmsNameFa"
              placeholder="${tr("cms_ph_name_fa", lang)}"
              value="${escapeHtml(editingItem ? editingItem.name_fa : "")}"
            />
          </div>
          <div>
            <label class="form-label">${tr("cms_lbl_name_en", lang)}</label>
            <input
              type="text"
              class="ios-input"
              id="cmsNameEn"
              value="${escapeHtml(editingItem ? editingItem.name_en : "")}"
            />
          </div>
        </div>

        <div class="filter-selects-row form-group">
          <div>
            <label class="form-label">${tr("cms_lbl_icon", lang)}</label>
            <select class="ios-select" id="cmsIconSelect">
              ${CMS_ICON_CHOICES.map(
                (ic) =>
                  `<option value="${ic}" ${ic === curIcon ? "selected" : ""}>${
                    ic === "" ? tr("cms_icon_optional_none", lang) : ic
                  }</option>`
              ).join("")}
            </select>
          </div>
          <div>
            <label class="form-label">${tr("cms_lbl_color", lang)}</label>
            <select class="ios-select" id="cmsColorSelect">
              ${CMS_COLOR_CHOICES.map(
                (c) =>
                  `<option value="${c.hex}" ${c.hex === curColor ? "selected" : ""}>${c[lang]}</option>`
              ).join("")}
            </select>
          </div>
        </div>

        <div class="quick-actions-row" style="margin-bottom:0;">
          <button type="button" class="btn-primary" id="btnSaveCmsItem">
            ${editingItem ? tr("cms_btn_update", lang) : tr("cms_btn_add", lang)}
          </button>
          ${
            editingItem
              ? `<button type="button" class="btn-secondary" id="btnCancelCmsEdit">${tr("btn_cancel", lang)}</button>`
              : ""
          }
        </div>
      </div>

      <div class="ios-card">
        <div class="fx-grid">
          ${filtered
            .map(
              (item) => `
              <div class="fx-row-card">
                <div class="fx-left">
                  <span class="fx-flag" style="font-size:20px;">${item.icon || "—"}</span>
                  <div>
                    <div class="fx-name">${escapeHtml(item.name_fa)} ${
                item.name_en && item.name_en !== item.name_fa
                  ? `<small style="color:var(--text-secondary)">(${escapeHtml(item.name_en)})</small>`
                  : ""
              }</div>
                    <div class="fx-rate-sub" style="color:${item.color || "var(--text-secondary)"}">
                      ${getCmsGroupLabel(item.group_type, lang)}
                    </div>
                  </div>
                </div>
                <div class="tx-icon-actions">
                  <button type="button" class="icon-action-btn" data-edit-cms="${item.id}">✏️</button>
                  <button type="button" class="icon-action-btn danger" data-del-cms="${item.id}">🗑️</button>
                </div>
              </div>
            `
            )
            .join("")}
        </div>
      </div>
    `;

    document.getElementById("btnResetCmsDefaults").addEventListener("click", () => {
      Store.resetDefaultCmsItems();
      showToast(tr("toast_saved", lang));
      renderCms(container);
    });

    document.getElementById("btnSaveCmsItem").addEventListener("click", () => {
      const fa = document.getElementById("cmsNameFa").value.trim();
      const en = document.getElementById("cmsNameEn").value.trim();
      if (!fa && !en) {
        alert(tr("err_title", lang));
        return;
      }
      Store.saveCmsItem({
        id: editingItem ? editingItem.id : undefined,
        code: editingItem ? editingItem.code : undefined,
        group_type: document.getElementById("cmsGroupInput").value,
        name_fa: fa || en,
        name_en: en || fa,
        icon: document.getElementById("cmsIconSelect").value,
        color: document.getElementById("cmsColorSelect").value
      });
      cmsEditingId = null;
      showToast(tr("toast_saved", lang));
      renderCms(container);
    });

    const btnCancel = document.getElementById("btnCancelCmsEdit");
    if (btnCancel) {
      btnCancel.addEventListener("click", () => {
        cmsEditingId = null;
        renderCms(container);
      });
    }

    container.querySelectorAll("[data-cms-page]").forEach((button) => {
      button.addEventListener("click", () => {
        cmsGroupFilter = button.dataset.cmsPage;
        cmsEditingId = null;
        renderCms(container);
      });
    });

    container.querySelectorAll("[data-edit-cms]").forEach((btn) => {
      btn.addEventListener("click", () => {
        cmsEditingId = btn.getAttribute("data-edit-cms");
        renderCms(container);
        container.scrollTop = 0;
      });
    });

    container.querySelectorAll("[data-del-cms]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-cms");
        if (window.confirm(tr("confirm_delete", lang))) {
          try { Store.deleteCmsItem(id); } catch (error) { alert(tr(error.message, lang)); return; }
          showToast(tr("toast_deleted", lang));
          renderCms(container);
        }
      });
    });
  }

  // --- 2. Transactions View ---
  function renderTransactions(container) {
    const lang = getLang();
    const filtered = Store.listTransactions(txFilters);

    const catOptions = [
      `<option value="all">${tr("filter_all_cats", lang)}</option>`,
      ...CATEGORIES.map(
        (c) =>
          `<option value="${c.id}" ${txFilters.category === c.id ? "selected" : ""}>${c.icon} ${c[lang]}</option>`
      )
    ].join("");

    const accOptions = [
      `<option value="all">${tr("filter_all_accs", lang)}</option>`,
      ...ACCOUNTS.map(
        (a) =>
          `<option value="${a.id}" ${txFilters.account === a.id ? "selected" : ""}>${a.icon} ${a[lang]}</option>`
      )
    ].join("");

    container.innerHTML = `
      <div class="ios-card">
        <input
          type="text"
          class="ios-input"
          id="txSearchInput"
          placeholder="${tr("search_placeholder", lang)}"
          value="${escapeHtml(txFilters.search)}"
        />
        <div class="filter-pills">
          <button class="pill-btn ${txFilters.tx_type === "all" ? "active" : ""}" data-type-pill="all">
            ${tr("filter_all", lang)}
          </button>
          <button class="pill-btn ${txFilters.tx_type === "expense" ? "active" : ""}" data-type-pill="expense">
            ➖ ${tr("filter_expense", lang)}
          </button>
          <button class="pill-btn ${txFilters.tx_type === "income" ? "active" : ""}" data-type-pill="income">
            ➕ ${tr("filter_income", lang)}
          </button>
        </div>
        <div class="filter-selects-row">
          <select class="ios-select" id="txCatFilter">${catOptions}</select>
          <select class="ios-select" id="txAccFilter">${accOptions}</select>
        </div>
        <div style="font-size:12px;color:var(--accent);margin-top:10px;font-weight:700;">
          💡 ${tr("click_title_hint", lang)}
        </div>
      </div>

      <div class="tx-list" id="txListContainer">
        ${
          filtered.length > 0
            ? filtered.map((t) => buildTxCardHtml(t, lang)).join("")
            : `<div class="ios-card" style="text-align:center;color:var(--text-secondary);padding:24px;">${tr("empty_tx", lang)}</div>`
        }
      </div>
    `;

    const searchEl = document.getElementById("txSearchInput");
    searchEl.addEventListener("input", (e) => {
      txFilters.search = e.target.value;
      const listEl = document.getElementById("txListContainer");
      const items = Store.listTransactions(txFilters);
      listEl.innerHTML =
        items.length > 0
          ? items.map((t) => buildTxCardHtml(t, lang)).join("")
          : `<div class="ios-card" style="text-align:center;color:var(--text-secondary);padding:24px;">${tr("empty_tx", lang)}</div>`;
      bindTxItemButtons(listEl, lang);
    });

    container.querySelectorAll("[data-type-pill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        txFilters.tx_type = btn.getAttribute("data-type-pill");
        renderTransactions(container);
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

    bindTxItemButtons(container, lang);
  }

  // --- 3. Toman <-> World Currencies & Gold Converter View (with Free Live API) ---
  function renderConverter(container) {
    const lang = getLang();
    const currencies = Store.getCurrencies();
    const lastUpdate = Store.getSettings().last_rate_update || "—";


    const fxOptions = currencies
      .map((c) => {
        const name = lang === "fa" ? c.name_fa : c.name_en;
        return `<option value="${c.code}" ${converterState.fxCode === c.code ? "selected" : ""}>${c.flag} ${name} (${c.code})</option>`;
      })
      .join("");

    container.innerHTML = `
      <!-- Live API Sync Card -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">💱 ${tr("conv_title", lang)}</h3>
        </div>
        <p style="font-size:12.5px;color:var(--text-secondary);margin-top:0;">
          ${tr("conv_subtitle", lang)}
        </p>

        <button class="btn-primary" id="btnFetchLiveRates" style="background:linear-gradient(135deg,#059669,#10b981);margin-bottom:10px;">
          ${tr("conv_live_btn", lang)}
        </button>
        <div id="liveRateStatus" style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">
          ${tr("conv_last_update", lang)} <strong class="nazanin-num">${escapeHtml(lastUpdate)}</strong>
        </div>

      </div>

      <div class="ios-card"><h3 class="card-title">${tr("conv_rates_header", lang)}</h3>
        <div class="fx-grid">${currencies.map((c) => `<div class="fx-row-card"><span>${c.flag} ${lang === "fa" ? c.name_fa : c.name_en}</span><strong class="nazanin-num">1 ${c.code} = ${Store.getSettings().api_rates_verified && c.rate_toman > 0 ? formatToman(c.rate_toman, lang) : "—"}</strong></div>`).join("")}</div>
      </div>

      <!-- Card 1: Toman -> Popular World Currencies -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("conv_mode_t2f", lang)}</h3>
        </div>
        <label class="form-label">${tr("conv_lbl_toman", lang)}</label>
        <input
          type="text"
          class="ios-input nazanin-num"
          id="convTomanInput"
          value="${converterState.tomanAmount.toLocaleString("en-US")}"
        />
        <div class="chip-row">
          <button class="chip-btn" data-conv-increment="1000">${tr("add_k", lang)}</button>
          <button class="chip-btn" data-conv-increment="1000000">${tr("add_m", lang)}</button>
          <button class="chip-btn" data-conv-set="1000000">+1M</button>
          <button class="chip-btn" data-conv-set="10000000">+10M</button>
          <button class="chip-btn" data-conv-set="50000000">+50M</button>
          <button class="chip-btn" data-conv-set="100000000">+100M</button>
        </div>
        <div class="words-preview" id="convTomanWords"></div>

        <div class="fx-grid" id="convResultsGrid" style="margin-top:12px;"></div>
      </div>

      <!-- Card 2: Foreign Currency -> Toman -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("conv_mode_f2t", lang)}</h3>
        </div>
        <div class="filter-selects-row" style="margin-bottom:10px;">
          <div>
            <label class="form-label">${tr("conv_lbl_fx_amount", lang)}</label>
            <input
              type="text"
              class="ios-input nazanin-num"
              id="convFxAmountInput"
              value="${converterState.fxAmount}"
            />
          </div>
          <div>
            <label class="form-label">${tr("conv_lbl_fx_select", lang)}</label>
            <select class="ios-select" id="convFxSelect">${fxOptions}</select>
          </div>
        </div>
        <div style="background:var(--bg-input);border-radius:14px;padding:12px;margin-bottom:10px;">
          <div id="convFxToTomanVal" class="nazanin-num" style="font-size:21px;font-weight:800;color:var(--income);"></div>
          <div id="convFxToTomanWords" class="words-preview"></div>
        </div>
        <button class="btn-primary" id="btnRecordConvertedTx">
          ${tr("conv_btn_record_tx", lang)}
        </button>
      </div>

    `;

    function getLiveRatesMap() {
      if (!Store.getSettings().api_rates_verified) return {};
      return Object.fromEntries(currencies.map((c) => [c.code, c.rate_toman]));
    }

    function updateConverterCalculations() {
      const liveRates = getLiveRatesMap();
      const rawToman = parseFloat(
        toEnglishDigits(document.getElementById("convTomanInput").value).replace(/,/g, "")
      );
      converterState.tomanAmount = !isNaN(rawToman) && rawToman >= 0 ? rawToman : 0;

      document.getElementById("convTomanWords").textContent =
        converterState.tomanAmount > 0 ? tomanToWords(converterState.tomanAmount, lang) : "";

      const gridEl = document.getElementById("convResultsGrid");
      gridEl.innerHTML = currencies
        .map((c) => {
          const rate = liveRates[c.code] || 0;
          const equiv = rate > 0 ? converterState.tomanAmount / rate : 0;
          const name = lang === "fa" ? c.name_fa : c.name_en;
          return `
            <div class="fx-row-card">
              <div class="fx-left">
                <span class="fx-flag">${c.flag}</span>
                <div>
                  <div class="fx-name">${name} (${c.code})</div>
                  <div class="fx-rate-sub nazanin-num">1 ${c.code} = ${rate > 0 ? formatToman(rate, lang) : "—"}</div>
                </div>
              </div>
              <div class="fx-right">
                <div class="fx-equiv-val">${rate > 0 ? formatNumber(equiv, lang, 2) : "—"} ${c.symbol}</div>
              </div>
            </div>
          `;
        })
        .join("");

      const rawFx = parseFloat(
        toEnglishDigits(document.getElementById("convFxAmountInput").value).replace(/,/g, "")
      );
      converterState.fxAmount = !isNaN(rawFx) && rawFx >= 0 ? rawFx : 0;
      converterState.fxCode = document.getElementById("convFxSelect").value;
      const selRate = liveRates[converterState.fxCode] || 0;
      const tomanTotal = Math.round(converterState.fxAmount * selRate);

      document.getElementById("convFxToTomanVal").textContent = selRate > 0 ? formatToman(tomanTotal, lang) : "—";
      document.getElementById("convFxToTomanWords").textContent = selRate > 0 ? tomanToWords(tomanTotal, lang) : "";
    }

    document.getElementById("btnFetchLiveRates").addEventListener("click", async () => {
      const button = document.getElementById("btnFetchLiveRates");
      button.disabled = true;
      const statusEl = document.getElementById("liveRateStatus");
      statusEl.textContent = tr("conv_live_fetching", lang);
      const res = await Store.fetchLiveExchangeRates();
      showToast(res.ok ? tr("conv_live_success", lang) : tr("conv_live_err", lang));
      renderConverter(container);
    });

    document.getElementById("convTomanInput").addEventListener("input", updateConverterCalculations);
    document.getElementById("convFxAmountInput").addEventListener("input", updateConverterCalculations);
    document.getElementById("convFxSelect").addEventListener("change", updateConverterCalculations);

    container.querySelectorAll("[data-conv-increment]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const factor = Number(btn.getAttribute("data-conv-increment"));
        const base = converterState.tomanAmount;
        converterState.tomanAmount = Math.round(base + factor);
        document.getElementById("convTomanInput").value = converterState.tomanAmount.toLocaleString("en-US");
        updateConverterCalculations();
      });
    });

    container.querySelectorAll("[data-conv-set]").forEach((btn) => {
      btn.addEventListener("click", () => {
        converterState.tomanAmount += Number(btn.getAttribute("data-conv-set"));
        document.getElementById("convTomanInput").value = converterState.tomanAmount.toLocaleString("en-US");
        updateConverterCalculations();
      });
    });

    document.getElementById("btnRecordConvertedTx").addEventListener("click", () => {
      const liveRates = getLiveRatesMap();
      const rate = liveRates[converterState.fxCode] || 0;
      const tomanTotal = Math.round(converterState.fxAmount * rate);
      if (tomanTotal <= 0) {
        alert(tr("err_amount", lang));
        return;
      }
      const note =
        lang === "fa"
          ? `معادل ${converterState.fxAmount} ${converterState.fxCode} (نرخ هر واحد: ${rate.toLocaleString("en-US")} تومان)`
          : `Converted from ${converterState.fxAmount} ${converterState.fxCode} @ ${rate.toLocaleString("en-US")} Toman`;
      openTransactionModal("expense", null, tomanTotal, note);
    });

    updateConverterCalculations();
  }

  function bankCardsHtml(lang) {
    const cards = Store.listCmsItems("account").filter((item) => item.code.startsWith("card") || item.card_number || item.iban || item.account_number);
    return `<section class="ios-card">
      <div class="card-header"><h3 class="card-title">💳 ${tr("bank_cards", lang)}</h3>
        <button class="btn-secondary" style="width:auto" id="btnAddBankCard">${tr("card_add", lang)}</button></div>
      <p class="words-preview">${tr("cards_privacy", lang)}</p>
      ${cards.length ? cards.map((card) => `<div class="fx-row-card">
        <div><strong>${escapeHtml(card[lang === "fa" ? "name_fa" : "name_en"] || card.name_fa)}</strong>
          <div dir="ltr" class="words-preview">${card.card_number ? "•••• " + escapeHtml(card.card_number.slice(-4)) : ""}</div>
          <small>${escapeHtml(card.bank_name || "")}</small></div>
        <div class="tx-icon-actions"><button class="icon-action-btn" data-edit-bank-card="${escapeHtml(card.id)}" aria-label="${tr("btn_edit", lang)}">✏️</button>
          <button class="icon-action-btn danger" data-delete-bank-card="${escapeHtml(card.id)}" aria-label="${tr("btn_delete", lang)}">🗑️</button></div>
      </div>`).join("") : `<p>${tr("cards_empty", lang)}</p>`}
    </section>`;
  }

  function bindBankCards(container, lang) {
    document.getElementById("btnAddBankCard").addEventListener("click", () => openBankCardModal());
    container.querySelectorAll("[data-edit-bank-card]").forEach((button) => button.addEventListener("click", () => openBankCardModal(button.dataset.editBankCard)));
    container.querySelectorAll("[data-delete-bank-card]").forEach((button) => button.addEventListener("click", () => {
      if (!confirm(tr("confirm_delete", lang))) return;
      try { Store.deleteCmsItem(button.dataset.deleteBankCard); }
      catch (error) { alert(tr(error.message, lang)); return; }
      renderGoalsAndAnalytics(container);
    }));
  }

  function openBankCardModal(id = null) {
    const lang = getLang();
    const card = Store.listCmsItems("account").find((item) => item.id === id) || {};
    const fields = [["name_fa", "card_name"], ["bank_name", "bank_name"], ["card_holder", "card_holder"], ["card_number", "card_number"], ["iban", "iban"], ["account_number", "account_number"]];
    const sheet = document.getElementById("txModalSheet");
    document.getElementById("txModalBackdrop").classList.add("open");
    sheet.innerHTML = `<div class="sheet-handle"></div><h3>${tr("bank_cards", lang)}</h3>
      <p class="words-preview">${tr("cards_privacy", lang)}</p>
      ${fields.map(([key, label]) => `<div class="form-group"><label class="form-label" for="bank_${key}">${tr(label, lang)}</label>
        <input class="ios-input" id="bank_${key}" value="${escapeHtml(card[key] || "")}" placeholder="${tr(label, lang)}" autocomplete="off" ${["card_number", "account_number"].includes(key) ? 'inputmode="numeric" dir="ltr"' : key === "iban" ? 'dir="ltr"' : ""} /></div>`).join("")}
      <div class="quick-actions-row"><button class="btn-primary" id="btnSaveBankCard">${tr("btn_save", lang)}</button><button class="btn-secondary" id="btnCancelBankCard">${tr("btn_cancel", lang)}</button></div>`;
    document.getElementById("btnCancelBankCard").addEventListener("click", closeTransactionModal);
    document.getElementById("btnSaveBankCard").addEventListener("click", () => {
      const data = Object.fromEntries(fields.map(([key]) => [key, document.getElementById(`bank_${key}`).value.trim()]));
      try { Store.saveBankCard({ ...data, id: card.id, code: card.code, name_en: data.name_fa }); }
      catch (error) { alert(tr(error.message, lang)); return; }
      closeTransactionModal();
      renderCurrentTab();
      showToast(tr("toast_saved", lang));
    });
  }

  // --- 4. Goals & Projects Budget Manager + Analytics & Settings View ---
  function renderGoalsAndAnalytics(container) {
    const lang = getLang();
    const summary = Store.getSummary();
    const goals = Store.listGoals();
    const totalExp = Math.max(summary.total_expense, 1);
    const currentFont = Store.getSettings().font_choice || "vazir_nazanin";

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
                      <strong class="nazanin-num" style="color:var(--income)">+${formatToman(e.amount_toman, lang)}</strong>
                      <button type="button" class="icon-action-btn danger" data-del-goal-entry="${g.id}:::${e.id}" title="${tr("btn_delete", lang)}">🗑️</button>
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
                <div class="goal-icon-badge" style="background:${g.color || "#6366F1"}22;color:${g.color || "#6366F1"}">
                  ${g.icon || "🎯"}
                </div>
                <div>
                  <div style="font-weight:800;font-size:15px;">${escapeHtml(g.title)}</div>
                  <div style="font-size:12px;color:var(--text-secondary);">
                    ${g.deadline ? `📅 ${escapeHtml(g.deadline)} ` : ""}
                    ${g.notes ? `• ${escapeHtml(g.notes)}` : ""}
                  </div>
                </div>
              </div>
              <div class="tx-icon-actions">
                <button type="button" class="icon-action-btn" data-edit-goal="${g.id}" title="${tr("btn_edit", lang)}">✏️</button>
                <button type="button" class="icon-action-btn danger" data-del-goal="${g.id}" title="${tr("btn_delete", lang)}">🗑️</button>
              </div>
            </div>

            <div class="progress-track" style="margin:12px 0 8px;">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>

            <div class="budget-meta nazanin-num" style="margin-bottom:10px;">
              <span><strong>${formatToman(saved, lang)}</strong> ${tr("goal_progress_of", lang)} <strong>${formatToman(target, lang)}</strong> (${formatNumber(pct, lang)}%)</span>
              <span>
                ${
                  rem > 0
                    ? `${tr("goal_remaining_lbl", lang)} <strong>${formatToman(rem, lang)}</strong>`
                    : `<strong style="color:var(--income)">${tr("goal_completed_lbl", lang)}</strong>`
                }
              </span>
            </div>

            <button type="button" class="btn-primary" data-add-goal-entry="${g.id}" style="padding:8px 12px;font-size:13px;">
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

    const catRows = Object.entries(summary.by_category)
      .sort((a, b) => b[1] - a[1])
      .map(([catId, amt]) => {
        const meta = getCategoryMeta(catId);
        const pct = Math.round((amt / totalExp) * 100);
        return `
          <div style="margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;">
              <span>${meta.icon} <strong>${meta[lang]}</strong></span>
              <span class="nazanin-num">${formatToman(amt, lang)} (${formatNumber(pct, lang)}%)</span>
            </div>
            <div class="progress-track" style="height:8px;margin:0;">
              <div style="height:100%;width:${pct}%;background:${meta.color};border-radius:999px;"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const necRows = Object.entries(summary.by_necessity)
      .map(([necId, amt]) => {
        const meta = getNecessityMeta(necId);
        const pct = summary.total_expense > 0 ? Math.round((amt / totalExp) * 100) : 0;
        return `
          <div class="fx-row-card" style="margin-bottom:8px;">
            <span><strong style="color:${meta.color}">${meta[lang]}</strong></span>
            <span class="nazanin-num"><strong>${formatToman(amt, lang)}</strong> (${formatNumber(pct, lang)}%)</span>
          </div>
        `;
      })
      .join("");

    const accRows = Object.entries(summary.by_account)
      .map(([accId, st]) => {
        const meta = getAccountMeta(accId);
        return `
          <div class="fx-row-card" style="margin-bottom:8px;">
            <div>
              <div class="fx-name">${meta.icon} ${meta[lang]}</div>
              <div class="fx-rate-sub nazanin-num">
                +${formatNumber(st.income, lang)} | -${formatNumber(st.expense, lang)}
              </div>
            </div>
            <div class="fx-equiv-val" style="color:${st.balance >= 0 ? "var(--income)" : "var(--expense)"}">
              ${formatToman(st.balance, lang)}
            </div>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      <!-- 1. Goals & Projects Budget Section -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("goals_header", lang)}</h3>
        </div>
        <p style="font-size:12.5px;color:var(--text-secondary);margin-top:0;margin-bottom:12px;">
          ${tr("goals_subtitle", lang)}
        </p>
        <button class="btn-primary" id="btnCreateNewGoal" style="margin-bottom:16px;">
          ${tr("btn_new_goal", lang)}
        </button>

        <div id="goalsListContainer">
          ${goalsCardsHtml}
        </div>
      </div>

      <!-- 2. Persian Font Selector (Vazir / B Nazanin) -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("font_selector_title", lang)}</h3>
        </div>
        <div class="filter-pills" style="margin:0;">
          <button class="pill-btn ${currentFont === "vazir_nazanin" ? "active" : ""}" data-font-choice="vazir_nazanin">
            ${tr("font_vazir_nazanin", lang)}
          </button>
          <button class="pill-btn ${currentFont === "b_nazanin" ? "active" : ""}" data-font-choice="b_nazanin">
            ${tr("font_b_nazanin", lang)}
          </button>
          <button class="pill-btn ${currentFont === "vazir" ? "active" : ""}" data-font-choice="vazir">
            ${tr("font_vazir", lang)}
          </button>
        </div>
      </div>

      <!-- 3. Category Breakdown -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">📊 ${tr("analytics_by_cat", lang)}</h3>
        </div>
        ${catRows || `<div style="color:var(--text-secondary)">${tr("empty_tx", lang)}</div>`}
      </div>

      <!-- 4. Essential vs Optional Breakdown -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">⚖️ ${tr("analytics_by_nec", lang)}</h3>
        </div>
        ${necRows}
      </div>

      <!-- 5. Account / Card Balances -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">💳 ${tr("analytics_by_acc", lang)}</h3>
        </div>
        ${accRows}
      </div>

      ${bankCardsHtml(lang)}

      <!-- 6. Cross-Device Backup, Dynamic Date Update & Sync (iPhone <-> Windows Desktop) -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">🔄 ${tr("settings_sync_title", lang)}</h3>
        </div>
        <p style="font-size:12.5px;color:var(--text-secondary);margin-top:0;">
          ${tr("settings_sync_desc", lang)}
        </p>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button class="btn-primary" id="btnUpdateDataSettings" style="background:linear-gradient(135deg,#059669,#10b981);">
            ${tr("btn_update_data", lang)}
          </button>
          <button class="btn-primary" id="btnExportJson">${tr("btn_export_json", lang)}</button>
          <button class="btn-secondary" id="btnImportJsonTrigger">${tr("btn_import_json", lang)}</button>
          <input type="file" id="jsonFileInput" accept=".json,application/json" style="display:none;" />
          <button class="btn-secondary" id="btnExportCsv">${tr("btn_export_csv", lang)}</button>
        </div>
      </div>

      <!-- 7. Security / App PIN Passcode Lock -->
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("security_title", lang)}</h3>
        </div>
        <p style="font-size:12.5px;color:var(--text-secondary);margin-top:0;">
          ${tr("security_desc", lang)}
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input
            type="password"
            inputmode="numeric"
            class="ios-input"
            style="flex:1;min-width:150px;"
            id="pinSetupInput"
            placeholder="${tr("pin_placeholder", lang)}"
          />
          <button class="btn-primary" style="width:auto;white-space:nowrap;" id="btnSavePin">
            ${tr("btn_set_pin", lang)}
          </button>
          ${
            Store.getSettings().app_pin
              ? `<button class="btn-secondary" style="width:auto;white-space:nowrap;color:var(--expense);" id="btnRemovePin">${tr("btn_remove_pin", lang)}</button>`
              : ""
          }
        </div>
      </div>

      <!-- 8. Demo Reset / Clear All -->
      <div class="ios-card">
        <div class="quick-actions-row" style="margin:0;">
          <button class="btn-secondary" id="btnResetDemo">${tr("btn_reset_demo", lang)}</button>
          <button class="btn-secondary" style="color:var(--expense);" id="btnClearAll">${tr("btn_clear_all", lang)}</button>
        </div>
      </div>
    `;

    bindBankCards(container, lang);

    // Bind Goal Actions
    document.getElementById("btnCreateNewGoal").addEventListener("click", () => {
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
          Store.deleteGoal(gid);
          showToast(tr("toast_deleted", lang));
          renderGoalsAndAnalytics(container);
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
        Store.deleteGoalEntry(gid, eid);
        showToast(tr("toast_deleted", lang));
        renderGoalsAndAnalytics(container);
      });
    });

    // Font selector pills
    container.querySelectorAll("[data-font-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.updateSetting("font_choice", btn.getAttribute("data-font-choice"));
        applyAppearance();
        renderGoalsAndAnalytics(container);
      });
    });

    document.getElementById("btnUpdateDataSettings").addEventListener("click", () => {
      Store.updateAndSyncAllData();
      showToast(tr("toast_data_updated", lang));
      renderGoalsAndAnalytics(container);
    });

    document.getElementById("btnExportJson").addEventListener("click", () => {
      const content = Store.exportJsonBackup();
      downloadBlob(content, "accounting_backup.json", "application/json;charset=utf-8");
    });

    document.getElementById("btnImportJsonTrigger").addEventListener("click", () => {
      document.getElementById("jsonFileInput").click();
    });

    document.getElementById("jsonFileInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          Store.importJsonBackup(ev.target.result);
          showToast(tr("toast_saved", lang));
          renderGoalsAndAnalytics(container);
        } catch (err) {
          alert("Invalid JSON backup file: " + err.message);
        }
      };
      reader.readAsText(file);
    });

    document.getElementById("btnExportCsv").addEventListener("click", () => {
      const csv = Store.exportCsv();
      downloadBlob(csv, "transactions_toman.csv", "text/csv;charset=utf-8");
    });

    document.getElementById("btnResetDemo").addEventListener("click", () => {
      Store.resetDemoData();
      showToast(tr("toast_saved", lang));
      renderGoalsAndAnalytics(container);
    });

    document.getElementById("btnClearAll").addEventListener("click", () => {
      if (window.confirm(tr("confirm_delete", lang))) {
        Store.clearAllData();
        renderGoalsAndAnalytics(container);
      }
    });

    const btnSavePin = document.getElementById("btnSavePin");
    if (btnSavePin) {
      btnSavePin.addEventListener("click", () => {
        const rawPin = toEnglishDigits(document.getElementById("pinSetupInput").value.trim());
        if (rawPin.length < 4) {
          alert(tr("err_pin_invalid", lang));
          return;
        }
        Store.updateSetting("app_pin", rawPin);
        showToast(tr("toast_saved", lang));
        applyAppearance();
        renderGoalsAndAnalytics(container);
      });
    }

    const btnRemovePin = document.getElementById("btnRemovePin");
    if (btnRemovePin) {
      btnRemovePin.addEventListener("click", () => {
        Store.updateSetting("app_pin", "");
        showToast(tr("toast_saved", lang));
        applyAppearance();
        renderGoalsAndAnalytics(container);
      });
    }
  }

  // --- Modal for Creating / Editing a Budget Goal / Project ---
  function openGoalModal(goalId = null) {
    const lang = getLang();
    const existing = goalId ? Store.getGoal(goalId) : null;
    const modal = document.getElementById("txModalBackdrop");
    const sheet = document.getElementById("txModalSheet");
    modal.classList.add("open");

    const icons = ["🎯", "💻", "✈️", "🏠", "🚗", "🎓", "💍", "🛡️", "🛍️", "📈"];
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

      <div class="form-group">
        <label class="form-label">${tr("goal_lbl_target", lang)}</label>
        <input
          type="text"
          class="ios-input nazanin-num"
          id="gTarget"
          placeholder="${tr("ph_amount", lang)}"
          value="${existing ? Number(existing.target_toman).toLocaleString("en-US") : ""}"
        />
        <div class="chip-row">
          <button type="button" class="chip-btn" data-g-increment="1000">${tr("add_k", lang)}</button>
          <button type="button" class="chip-btn" data-g-increment="1000000">${tr("add_m", lang)}</button>
          <button type="button" class="chip-btn" data-g-set="10000000">+10M</button>
          <button type="button" class="chip-btn" data-g-set="50000000">+50M</button>
        </div>
        <div class="words-preview" id="gTargetWords">
          ${existing ? tomanToWords(existing.target_toman, lang) : ""}
        </div>
      </div>

      <div class="filter-selects-row form-group">
        <div>
          <label class="form-label">${tr("goal_lbl_icon", lang)}</label>
          <select class="ios-select" id="gIcon">
            ${icons
              .map((ic) => `<option value="${ic}" ${ic === curIcon ? "selected" : ""}>${ic}</option>`)
              .join("")}
          </select>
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

    const targetEl = document.getElementById("gTarget");
    const parseGoalAmt = () => {
      const v = parseFloat(toEnglishDigits(targetEl.value).replace(/,/g, ""));
      return !isNaN(v) && v > 0 ? v : 0;
    };

    targetEl.addEventListener("input", () => {
      const v = parseGoalAmt();
      document.getElementById("gTargetWords").textContent = v > 0 ? tomanToWords(v, lang) : "";
    });

    sheet.querySelectorAll("[data-g-increment]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const factor = Number(btn.getAttribute("data-g-increment"));
        const next = Math.round(parseGoalAmt() + factor);
        targetEl.value = next.toLocaleString("en-US");
        document.getElementById("gTargetWords").textContent = tomanToWords(next, lang);
      });
    });

    sheet.querySelectorAll("[data-g-set]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = parseGoalAmt() + Number(btn.getAttribute("data-g-set"));
        targetEl.value = next.toLocaleString("en-US");
        document.getElementById("gTargetWords").textContent = tomanToWords(next, lang);
      });
    });

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelGoal").addEventListener("click", closeTransactionModal);

    document.getElementById("btnSaveGoal").addEventListener("click", () => {
      const title = document.getElementById("gTitle").value.trim();
      if (!title) {
        alert(tr("err_title", lang));
        return;
      }
      const target = parseGoalAmt();
      if (target <= 0) {
        alert(tr("err_amount", lang));
        return;
      }
      Store.saveGoal({
        id: goalId,
        title,
        target_toman: target,
        icon: document.getElementById("gIcon").value,
        deadline: document.getElementById("gDeadline").value.trim(),
        notes: document.getElementById("gNotes").value.trim()
      });
      closeTransactionModal();
      showToast(tr("toast_saved", lang));
      renderCurrentTab();
    });
  }

  // --- Modal for Adding Data / Amount Entry to a Specific Goal ---
  function openGoalEntryModal(goalId) {
    const lang = getLang();
    const goal = Store.getGoal(goalId);
    if (!goal) return;

    const modal = document.getElementById("txModalBackdrop");
    const sheet = document.getElementById("txModalSheet");
    modal.classList.add("open");

    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="card-header">
        <h3 class="card-title">${goal.icon || "🎯"} ${tr("goal_entry_modal_title", lang)}: ${escapeHtml(goal.title)}</h3>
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

      <div class="form-group">
        <label class="form-label">${tr("goal_entry_lbl_amount", lang)}</label>
        <input
          type="text"
          class="ios-input nazanin-num"
          id="geAmount"
          placeholder="${tr("ph_amount", lang)}"
        />
        <div class="chip-row">
          <button type="button" class="chip-btn" data-ge-increment="1000">${tr("add_k", lang)}</button>
          <button type="button" class="chip-btn" data-ge-increment="1000000">${tr("add_m", lang)}</button>
          <button type="button" class="chip-btn" data-ge-set="1000000">+1M</button>
          <button type="button" class="chip-btn" data-ge-set="5000000">+5M</button>
        </div>
        <div class="words-preview" id="geWords"></div>
      </div>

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

    const amtEl = document.getElementById("geAmount");
    const parseEntryAmt = () => {
      const v = parseFloat(toEnglishDigits(amtEl.value).replace(/,/g, ""));
      return !isNaN(v) && v > 0 ? v : 0;
    };

    amtEl.addEventListener("input", () => {
      const v = parseEntryAmt();
      document.getElementById("geWords").textContent = v > 0 ? tomanToWords(v, lang) : "";
    });

    sheet.querySelectorAll("[data-ge-increment]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const factor = Number(btn.getAttribute("data-ge-increment"));
        const next = Math.round(parseEntryAmt() + factor);
        amtEl.value = next.toLocaleString("en-US");
        document.getElementById("geWords").textContent = tomanToWords(next, lang);
      });
    });

    sheet.querySelectorAll("[data-ge-set]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const add = Number(btn.getAttribute("data-ge-set"));
        const next = Math.round(parseEntryAmt() + add);
        amtEl.value = next.toLocaleString("en-US");
        document.getElementById("geWords").textContent = tomanToWords(next, lang);
      });
    });

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelGoalEntry").addEventListener("click", closeTransactionModal);

    document.getElementById("btnSaveGoalEntry").addEventListener("click", () => {
      const title = document.getElementById("geTitle").value.trim();
      if (!title) {
        alert(tr("err_title", lang));
        return;
      }
      const amt = parseEntryAmt();
      if (amt <= 0) {
        alert(tr("err_amount", lang));
        return;
      }
      Store.addGoalEntry(goalId, {
        title,
        amount_toman: amt,
        date: document.getElementById("geDate").value.trim(),
        notes: document.getElementById("geNotes").value.trim()
      });
      closeTransactionModal();
      showToast(tr("toast_saved", lang));
      renderCurrentTab();
    });
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // --- Slide-up Add/Edit Transaction Modal ---
  function openTransactionModal(defaultType = "expense", editId = null, prefillAmount = null, prefillNotes = "") {
    const lang = getLang();
    const existing = editId ? Store.getTransaction(editId) : null;
    modalState.editingId = editId;
    modalState.tx_type = existing ? existing.tx_type : defaultType;

    const modal = document.getElementById("txModalBackdrop");
    modal.classList.add("open");
    renderModalForm(existing, prefillAmount, prefillNotes, lang);
  }

  function closeTransactionModal() {
    document.getElementById("txModalBackdrop").classList.remove("open");
  }

  function renderModalForm(existing, prefillAmount, prefillNotes, lang) {
    const sheet = document.getElementById("txModalSheet");
    const txType = modalState.tx_type;
    const relevantCats = CATEGORIES.filter((c) => c.type === txType);

    const selectedCat = existing ? existing.category : relevantCats[0].id;
    const savedCard = Store.listCmsItems("account").find((item) => item.code.startsWith("card") || item.card_number || item.iban || item.account_number);
    const selectedAcc = existing ? existing.account : savedCard ? savedCard.code : "main_card";
    const selectedNec = existing ? existing.necessity : "essential";
    const initAmount = existing
      ? existing.amount_toman
      : prefillAmount !== null
      ? prefillAmount
      : "";
    const initDate = existing ? existing.jalali_date || existing.iso_date : todayJalaliStr();
    const initNotes = existing ? existing.notes : prefillNotes || "";

    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="card-header" style="margin-bottom:12px;">
        <h3 class="card-title" style="font-size:16px;">
          ${existing ? tr("modal_edit_title", lang) : tr("modal_add_title", lang)}
        </h3>
        <button class="icon-pill-btn" id="btnCloseModal">✕</button>
      </div>

      <!-- Segmented Type Switcher -->
      <div class="segmented-control">
        <button type="button" class="seg-btn expense ${txType === "expense" ? "active" : ""}" id="segExpense">
          ➖ ${tr("type_expense", lang)}
        </button>
        <button type="button" class="seg-btn income ${txType === "income" ? "active" : ""}" id="segIncome">
          ➕ ${tr("type_income", lang)}
        </button>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("lbl_title", lang)}</label>
        <input
          type="text"
          class="ios-input"
          id="fTitle"
          list="cmsQuickTitlesList"
          placeholder="${tr("ph_title", lang)}"
          value="${escapeHtml(existing ? existing.title : "")}"
        />
        <datalist id="cmsQuickTitlesList">
          ${CUSTOM_TITLES.map((qt) => `<option value="${escapeHtml(qt[lang] || qt.fa)}"></option>`).join("")}
        </datalist>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("lbl_amount", lang)}</label>
        <input
          type="text"
          class="ios-input nazanin-num"
          id="fAmount"
          placeholder="${tr("ph_amount", lang)}"
          value="${initAmount !== "" ? Number(initAmount).toLocaleString("en-US") : ""}"
        />
        <div class="chip-row">
          <button type="button" class="chip-btn" data-f-add="1000">${tr("add_k", lang)}</button>
          <button type="button" class="chip-btn" data-f-add="1000000">${tr("add_m", lang)}</button>
          <button type="button" class="chip-btn" data-f-add="100000">+100k</button>
          <button type="button" class="chip-btn" data-f-add="500000">+500k</button>
          <button type="button" class="chip-btn" data-f-add="1000000">+1M</button>
        </div>
        <div class="words-preview" id="fAmountWords">
          ${initAmount ? tomanToWords(initAmount, lang) : ""}
        </div>
      </div>

      <div class="filter-selects-row form-group">
        <div>
          <label class="form-label">${tr("lbl_category", lang)}</label>
          <select class="ios-select" id="fCategory">
            ${relevantCats
              .map(
                (c) =>
                  `<option value="${c.id}" ${c.id === selectedCat ? "selected" : ""}>${c.icon} ${c[lang]}</option>`
              )
              .join("")}
          </select>
        </div>
        <div>
          <label class="form-label">${tr("lbl_account", lang)}</label>
          <select class="ios-select" id="fAccount">
            ${ACCOUNTS.map(
              (a) =>
                `<option value="${a.id}" ${a.id === selectedAcc ? "selected" : ""}>${a.icon} ${a[lang]}</option>`
            ).join("")}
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
          value="${escapeHtml(existing ? existing.merchant : "")}"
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
          value="${escapeHtml(existing ? existing.tags : "")}"
        />
        <div class="chip-row">
          ${CUSTOM_TAGS.map(
            (tg) =>
              `<button type="button" class="chip-btn" data-add-tag="${escapeHtml(tg[lang] || tg.fa)}">${tg.icon ? tg.icon + " " : ""}${escapeHtml(tg[lang] || tg.fa)}</button>`
          ).join("")}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("lbl_notes", lang)}</label>
        <textarea class="ios-textarea" id="fNotes" rows="2" placeholder="${tr("ph_notes", lang)}">${escapeHtml(initNotes)}</textarea>
      </div>

      <div class="quick-actions-row" style="margin-bottom:0;">
        <button type="button" class="btn-primary" id="btnSubmitTx">${tr("btn_save", lang)}</button>
        <button type="button" class="btn-secondary" id="btnCancelTx">${tr("btn_cancel", lang)}</button>
      </div>
    `;

    const parseModalAmount = () => {
      const raw = toEnglishDigits(document.getElementById("fAmount").value).replace(/,/g, "").trim();
      const v = parseFloat(raw);
      return !isNaN(v) && v > 0 ? v : 0;
    };

    const amountEl = document.getElementById("fAmount");
    amountEl.addEventListener("input", () => {
      const v = parseModalAmount();
      document.getElementById("fAmountWords").textContent = v > 0 ? tomanToWords(v, lang) : "";
    });

    sheet.querySelectorAll("[data-f-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const add = Number(btn.getAttribute("data-f-add"));
        const cur = parseModalAmount();
        const next = Math.round(cur + add);
        amountEl.value = next.toLocaleString("en-US");
        document.getElementById("fAmountWords").textContent = tomanToWords(next, lang);
      });
    });

    sheet.querySelectorAll("[data-add-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tg = btn.getAttribute("data-add-tag");
        const tagsEl = document.getElementById("fTags");
        const parts = tagsEl.value
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (!parts.includes(tg)) parts.push(tg);
        tagsEl.value = parts.join(", ");
      });
    });

    document.getElementById("segExpense").addEventListener("click", () => {
      modalState.tx_type = "expense";
      renderModalForm(existing, parseModalAmount() || null, document.getElementById("fNotes").value, lang);
    });

    document.getElementById("segIncome").addEventListener("click", () => {
      modalState.tx_type = "income";
      renderModalForm(existing, parseModalAmount() || null, document.getElementById("fNotes").value, lang);
    });

    document.getElementById("btnSetToday").addEventListener("click", () => {
      document.getElementById("fDate").value = todayJalaliStr();
    });

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelTx").addEventListener("click", closeTransactionModal);

    document.getElementById("btnSubmitTx").addEventListener("click", () => {
      const title = document.getElementById("fTitle").value.trim();
      if (!title) {
        alert(tr("err_title", lang));
        return;
      }
      const amt = parseModalAmount();
      if (amt <= 0) {
        alert(tr("err_amount", lang));
        return;
      }

      Store.saveTransaction({
        id: modalState.editingId,
        tx_type: modalState.tx_type,
        title,
        amount_toman: amt,
        category: document.getElementById("fCategory").value,
        account: document.getElementById("fAccount").value,
        merchant: document.getElementById("fMerchant").value.trim(),
        date: document.getElementById("fDate").value.trim(),
        necessity: document.getElementById("fNecessity").value,
        tags: document.getElementById("fTags").value.trim(),
        notes: document.getElementById("fNotes").value.trim()
      });

      closeTransactionModal();
      showToast(tr("toast_saved", lang));
      renderCurrentTab();
    });
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // --- Initialization ---
  function initApp() {
    document.getElementById("btnLangToggle").addEventListener("click", () => {
      const next = getLang() === "fa" ? "en" : "fa";
      Store.updateSetting("language", next);
      applyAppearance();
      renderCurrentTab();
    });

    document.getElementById("btnThemeToggle").addEventListener("click", () => {
      const next = getTheme() === "dark" ? "light" : "dark";
      Store.updateSetting("theme", next);
      applyAppearance();
      renderCurrentTab();
    });

    const btnFrame = document.getElementById("btnFrameToggle");
    if (btnFrame) {
      btnFrame.addEventListener("click", () => {
        const cur = Store.getSettings().iphone_frame !== false;
        Store.updateSetting("iphone_frame", !cur);
        applyAppearance();
      });
    }

    document.querySelectorAll(".tab-item[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchTab(btn.getAttribute("data-tab"));
      });
    });

    document.getElementById("btnFabAdd").addEventListener("click", () => {
      openTransactionModal("expense");
    });

    document.getElementById("txModalBackdrop").addEventListener("click", (e) => {
      if (e.target.id === "txModalBackdrop") {
        closeTransactionModal();
      }
    });

    const lockOverlay = document.getElementById("lockOverlay");
    const unlockInput = document.getElementById("unlockPinInput");
    const btnLockNow = document.getElementById("btnLockNow");
    const btnUnlockSubmit = document.getElementById("btnUnlockSubmit");

    function lockApp() {
      if (Store.getSettings().app_pin && lockOverlay) {
        unlockInput.value = "";
        lockOverlay.classList.add("locked");
        setTimeout(() => unlockInput.focus(), 80);
      }
    }

    function tryUnlock() {
      const savedPin = Store.getSettings().app_pin;
      const entered = toEnglishDigits(unlockInput.value.trim());
      if (!savedPin || entered === savedPin) {
        lockOverlay.classList.remove("locked");
        unlockInput.value = "";
      } else {
        alert(tr("err_pin_wrong", getLang()));
        unlockInput.value = "";
      }
    }

    if (btnLockNow) {
      btnLockNow.addEventListener("click", lockApp);
    }
    if (btnUnlockSubmit) {
      btnUnlockSubmit.addEventListener("click", tryUnlock);
    }
    if (unlockInput) {
      unlockInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") tryUnlock();
      });
    }

    if (Store.getSettings().app_pin) {
      lockApp();
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    applyAppearance();
    Store.updateAndSyncAllData();
    renderCurrentTab();
    setInterval(() => {
      const el = document.getElementById("liveDynamicDateBanner");
      if (el) el.textContent = getDynamicTodayBanner(getLang());
    }, 20000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
  } else {
    initApp();
  }
})();
