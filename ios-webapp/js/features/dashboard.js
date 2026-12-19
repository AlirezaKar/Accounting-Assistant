"use strict";

(window.AccountingFeatures ??= {}).dashboard = function ({
  bindMotivationCard, bindTxItemButtons, buildDonutSvg, buildTxCardHtml, closeSheet, escapeHtml,
  getLang, getMasked, getWeekStats, money, motivationCardHtml, openCategoryChart, openSheet,
  openSmsImportModal, openTransactionModal, openTutorial, openWeeklyOverview, renderCurrentTab,
  setButtonLoading, showToast, switchTab, tutorialIconSvg, weekRangeLabel,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, getDynamicTodayBanner, tomanToWords, tr,
  } = window.AppI18n;

  function renderDashboard(container) {
    const lang = getLang();
    const settings = Store.getSettings();
    const summary = Store.getSummary();
    const allTransactions = Store.listTransactions();
    const recent = allTransactions.slice(0, 6);
    const isFirstRun = allTransactions.length === 0;
    const masked = getMasked();
    const selectedGoal = summary.selected_goal;

    // Preview line for the weekly review button (the page recomputes it).
    const weekEntryStats = getWeekStats(0);

    const goalsTarget = Math.max(summary.active_goal_target || 1, 1);
    const goalsSaved = summary.active_goal_saved || 0;
    const goalsPct = Math.min(Math.round((goalsSaved / goalsTarget) * 100), 100);
    const goalsRem = Math.max(goalsTarget - goalsSaved, 0);

    const showKpis = settings.dash_show_kpis !== false;
    const showBudget = settings.dash_show_budget !== false;
    const showCharts = settings.dash_show_charts !== false;
    const showRecent = settings.dash_show_recent !== false;
    // The blocks added after the overview box are customizable too, so the
    // Home customizer covers every section on this page.
    const showQuick = settings.dash_show_quick !== false;
    const showSms = settings.dash_show_sms !== false;
    const showWeek = settings.dash_show_week !== false;
    const showMotivation = settings.dash_show_motivation !== false;

    const activeGoalTitle = selectedGoal
      ? `${escapeHtml(selectedGoal.icon || "🎯")} ${escapeHtml(selectedGoal.title)}`
      : tr("budget_title", lang);

    container.innerHTML = `
      <div class="greeting-row">
        <div class="page-title-wrap">
          <h2 class="page-title">${tr("home_greeting", lang)}</h2>
        </div>
      </div>
      <div class="dynamic-date-banner">
        <div id="liveDynamicDateBanner" class="nazanin-num overview-date-lines">
          ${getDynamicTodayBanner(lang)}
        </div>
      </div>

      <div class="dashboard-overview">
      ${
        showKpis
          ? `
      <!-- Ink Net Balance Hero -->
      <div class="hero-card">
        <div class="hero-top">
          <span>${tr("hero_balance_label", lang)}</span>
          <span class="hero-savings-badge nazanin-num">
            ${tr("kpi_savings_rate", lang)}: ${formatNumber(summary.savings_rate.toFixed(1), lang, 1)}%
          </span>
        </div>
        <div class="hero-balance-value">${money(summary.net_balance, lang)}</div>
        <div class="hero-balance-words">${masked ? "" : tomanToWords(summary.net_balance, lang)}</div>
        <div class="hero-stats-grid">
          <div class="hero-stat-box">
            <span class="hero-stat-label">↙ ${tr("kpi_income", lang)}</span>
            <span class="hero-stat-val inc">${money(summary.total_income, lang)}</span>
          </div>
          <div class="hero-stat-box">
            <span class="hero-stat-label">↗ ${tr("kpi_expense", lang)}</span>
            <span class="hero-stat-val exp">${money(summary.total_expense, lang)}</span>
          </div>
        </div>
      </div>`
          : ""
      }

      <div class="dashboard-actions">
      ${
        showQuick
          ? `
      <div class="home-quick-row">
        <button type="button" class="quick-action" id="btnQuickIncome">
          <span class="qicon">${window.AppIcons.svg("plus")}</span>
          <span><strong>${tr("quick_income", lang)}</strong><small>${tr("quick_income_sub", lang)}</small></span>
        </button>
        <button type="button" class="quick-action exp" id="btnQuickExpense">
          <span class="qicon">${window.AppIcons.svg("minus")}</span>
          <span><strong>${tr("quick_expense", lang)}</strong><small>${tr("quick_expense_sub", lang)}</small></span>
        </button>
      </div>`
          : ""
      }

      ${
        showSms
          ? `
      <button type="button" class="overview-sms-import-btn" id="btnOverviewSmsImport">
        <span aria-hidden="true">${window.AppIcons.svg("mail")}</span><span>${lang === "fa" ? "ثبت سریع تراکنش از پیامک" : "Import transaction from SMS"}</span><span aria-hidden="true">${lang === "fa" ? "←" : "→"}</span>
      </button>`
          : ""
      }

      ${
        showWeek
          ? `
      <button type="button" class="week-entry-btn" id="btnOpenWeeklyOverview">
        <span class="week-entry-icon" aria-hidden="true">${window.AppIcons.svg("receipt")}</span>
        <span class="week-entry-text">
          <strong>${tr("week_cta", lang)}</strong>
          <small class="nazanin-num">${weekRangeLabel(weekEntryStats, lang)} · ${formatNumber(weekEntryStats.count, lang)} ${tr("donut_tx_unit", lang)}</small>
        </span>
        <span class="week-entry-chevron" aria-hidden="true">${lang === "fa" ? "‹" : "›"}</span>
      </button>`
          : ""
      }

      </div>
      </div>

      ${showMotivation ? motivationCardHtml(lang) : ""}

      ${
        showBudget
          ? `
      <!-- Customizable Assigned Budget Goal Progress Card -->
      <div class="ios-card">
        <div class="card-header" style="flex-wrap:wrap;gap:8px;">
          <h3 class="card-title">${activeGoalTitle}</h3>
          <button class="link-btn" id="btnGoGoals">${tr("tab_goals", lang)} ${lang === "fa" ? "←" : "→"}</button>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${goalsPct}%"></div>
        </div>
        <div class="budget-meta">
          <span>${tr("budget_spent", lang)} <strong class="nazanin-num">${money(goalsSaved, lang)}</strong> / <strong class="nazanin-num">${money(goalsTarget, lang)}</strong> (${formatNumber(goalsPct, lang)}%)</span>
          <span>${tr("budget_remaining", lang)} <strong class="nazanin-num">${money(goalsRem, lang)}</strong></span>
        </div>
      </div>`
          : ""
      }

      <div class="dashboard-insights">
      ${
        showCharts
          ? `
      <!-- Category Donut Chart Card (tap for the full breakdown page) -->
      <div class="ios-card chart-card-tappable" id="btnOpenCategoryChart" role="button" tabindex="0" aria-label="${tr("chart_open_cta", lang)}">
        <div class="card-header">
          <h3 class="card-title">${tr("chart_cat_title", lang)}</h3>
          <span class="link-btn chart-card-cta">${tr("chart_open_cta", lang)}<span aria-hidden="true">${lang === "fa" ? " ‹" : " ›"}</span></span>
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
          <h3 class="card-title">${tr("recent_tx_title", lang)}</h3>
          <button class="link-btn" id="btnDashViewAll">${tr("view_all", lang)}</button>
        </div>
        <div class="tx-list">
          ${
            recent.length > 0
              ? recent.map((t) => buildTxCardHtml(t, lang, true)).join("")
              : `<div class="empty-state">
                  <div class="empty-icon" aria-hidden="true">${tutorialIconSvg("add")}</div>
                  <h3>${tr(isFirstRun ? "empty_first_tx_title" : "empty_tx", lang)}</h3>
                  <p>${tr(isFirstRun ? "empty_first_tx_body" : "empty_tx", lang)}</p>
                  ${isFirstRun ? `<div class="empty-actions"><button type="button" class="btn-primary btn-compact" id="btnEmptyAddTx">${tr("empty_first_tx_btn", lang)}</button><button type="button" class="btn-ghost" id="btnEmptyGuide">${tr("empty_first_tx_guide", lang)}</button></div>` : ""}
                </div>`
          }
        </div>
      </div>`
          : ""
      }
      </div>
    `;

    bindMotivationCard(container);
    const btnGoGoals = document.getElementById("btnGoGoals");
    if (btnGoGoals) {
      btnGoGoals.addEventListener("click", () => {
        switchTab("goals");
      });
    }

    const chartCard = document.getElementById("btnOpenCategoryChart");
    if (chartCard) {
      const openChart = (event) => {
        if (event && event.type === "keydown" && event.key !== "Enter" && event.key !== " ") return;
        if (event) event.preventDefault();
        openCategoryChart();
      };
      chartCard.addEventListener("click", openChart);
      chartCard.addEventListener("keydown", openChart);
    }

    const btnQuickIncome = document.getElementById("btnQuickIncome");
    if (btnQuickIncome) btnQuickIncome.addEventListener("click", () => openTransactionModal("income"));
    const btnQuickExpense = document.getElementById("btnQuickExpense");
    if (btnQuickExpense) btnQuickExpense.addEventListener("click", () => openTransactionModal("expense"));

    const btnOverviewSmsImport = document.getElementById("btnOverviewSmsImport");
    if (btnOverviewSmsImport) btnOverviewSmsImport.addEventListener("click", openSmsImportModal);

    const btnOpenWeeklyOverview = document.getElementById("btnOpenWeeklyOverview");
    if (btnOpenWeeklyOverview) btnOpenWeeklyOverview.addEventListener("click", openWeeklyOverview);

    document.getElementById("btnEmptyAddTx")?.addEventListener("click", () => openTransactionModal("expense"));
    document.getElementById("btnEmptyGuide")?.addEventListener("click", () => openTutorial(0));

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

    const sheet = document.getElementById("txModalSheet");
    openSheet();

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
                `<option value="${g.id}" ${curGoalId === g.id ? "selected" : ""}>${escapeHtml(g.icon || "🎯")} ${escapeHtml(g.title)}</option>`
            )
            .join("")}
        </select>
      </div>

      <div class="form-group" style="display:flex;flex-direction:column;gap:10px;margin-top:14px;">
        <div class="section-label" style="margin:0;">${tr("dash_group_actions", lang)}</div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="chkShowQuick" ${settings.dash_show_quick !== false ? "checked" : ""} />
          <span>${tr("dash_show_quick", lang)}</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="chkShowSms" ${settings.dash_show_sms !== false ? "checked" : ""} />
          <span>${tr("dash_show_sms", lang)}</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="chkShowWeek" ${settings.dash_show_week !== false ? "checked" : ""} />
          <span>${tr("dash_show_week", lang)}</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="chkShowMotivation" ${settings.dash_show_motivation !== false ? "checked" : ""} />
          <span>${tr("dash_show_motivation", lang)}</span>
        </label>
        <div class="section-label" style="margin:6px 0 0;">${tr("dash_group_cards", lang)}</div>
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

    document.getElementById("btnCloseModal").addEventListener("click", closeSheet);
    document.getElementById("btnCancelDashCust").addEventListener("click", closeSheet);

    document.getElementById("btnSaveDashCust").addEventListener("click", async () => {
      Store.updateSetting("dashboard_goal_id", document.getElementById("custGoalSelect").value || "all");
      Store.updateSetting("dash_show_kpis", document.getElementById("chkShowKpis").checked);
      Store.updateSetting("dash_show_budget", document.getElementById("chkShowBudget").checked);
      Store.updateSetting("dash_show_charts", document.getElementById("chkShowCharts").checked);
      Store.updateSetting("dash_show_recent", document.getElementById("chkShowRecent").checked);
      Store.updateSetting("dash_show_quick", document.getElementById("chkShowQuick").checked);
      Store.updateSetting("dash_show_sms", document.getElementById("chkShowSms").checked);
      Store.updateSetting("dash_show_week", document.getElementById("chkShowWeek").checked);
      Store.updateSetting("dash_show_motivation", document.getElementById("chkShowMotivation").checked);
      const saveButton = document.getElementById("btnSaveDashCust");
      setButtonLoading(saveButton, true);
      try { await Store.flush(); } catch (_) { setButtonLoading(saveButton, false); return; }
      closeSheet();
      showToast(tr("toast_saved", lang));
      renderCurrentTab();
    });
  }

  return {
    openDashboardCustomizeModal, renderDashboard,
  };
};
