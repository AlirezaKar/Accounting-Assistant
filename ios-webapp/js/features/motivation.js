"use strict";

(window.AccountingFeatures ??= {}).motivation = function ({
  escapeHtml, getLang, isCurrentTab, openTransactionModal, renderCurrentTab, showToast,
  switchTab,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, tr,
  } = window.AppI18n;

  // --- Personalisation: the questions, the card and the reminder ------------
  // The copy and the rules live in js/motivation.js (pure: no DOM, no storage);
  // this block only paints them. Every answer is stored in one setting,
  // `settings.motivation`, so a backup carries the whole personality with it.
  // A stale cache could serve app.js without motivation.js. Personalisation then
  // degrades to "not answered yet" instead of taking the whole app down.
  const Motivation = window.AppMotivation || {
    QUESTIONS: [],
    BADGES: [],
    normalizeAnswers: () => ({ style: "", progress: "", cadence: "", accountability: "" }),
    isComplete: () => false,
    answeredCount: () => 0,
    summaryRows: () => [],
    questionById: () => null,
    optionById: () => null,
    buildMotivation: () => null,
    reminderPlan: () => ({ due: false, reason: "unanswered" })
  };

  // Icons for the option rows, in the walkthrough's line style so the two
  // windows read as one family.
  const BADGE_ICONS = { first_entry: "edit", ten_entries: "receipt", fifty_entries: "archive", first_goal: "target", goal_half: "trend", goal_done: "medal", steady_week: "calendar", saver: "chart" };

  const MOTIVATION_ICONS = {
    chart: "chart", spark: "spark", handshake: "users", medal: "medal", pen: "edit", flag: "flag",
    trend: "trend", clock: "clock", sun: "sun", calendar: "calendar", moon: "moon", bell: "bell",
    target: "target", users: "users"
  };

  function motivationIconSvg(name) {
    return window.uiIcon(MOTIVATION_ICONS[name] || "spark");
  }

  // `{token}` substitution for the two or three numbers a line needs.
  function motivationFill(text, values) {
    let out = String(text || "");
    Object.keys(values || {}).forEach((key) => {
      out = out.split(`{${key}}`).join(String(values[key]));
    });
    return out;
  }

  // Today as yyyy-mm-dd, in the device's own timezone.
  function isoDay(date) {
    const d = date ? new Date(date) : new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function motivationStored() {
    return Store.getSettings().motivation || {};
  }

  function motivationAnswers() {
    return Motivation.normalizeAnswers(motivationStored());
  }

  function motivationIsComplete() {
    return Motivation.isComplete(motivationAnswers());
  }

  function saveMotivationAnswers(answers, done) {
    const clean = Motivation.normalizeAnswers(answers);
    const previous = motivationStored();
    Store.updateSetting(
      "motivation",
      Object.assign({}, clean, { completedAt: done ? previous.completedAt || new Date().toISOString() : "" })
    );
  }

  function motivationOverlayEl() {
    return document.getElementById("motivationOverlay");
  }

  // The numbers the card and the reminder both read — one place, so the two can
  // never tell different stories on the same day.
  function motivationInput() {
    const summary = Store.getSummary();
    const txs = Store.listTransactions();
    let goal = null;
    if (summary.selected_goal && Number(summary.active_goal_target) > 0) {
      goal = {
        title: summary.selected_goal.title || "",
        saved: Number(summary.active_goal_saved) || 0,
        target: Number(summary.active_goal_target) || 0
      };
    } else {
      // The dashboard may be set to "all goals"; the card still needs a real
      // target to point at, so it takes the first goal that has one.
      const fallback = (Store.listGoals() || []).find((g) => Number(g.target_toman) > 0);
      if (fallback) {
        goal = {
          title: fallback.title || "",
          saved: (fallback.entries || []).reduce((acc, e) => acc + (Number(e.amount_toman) || 0), 0),
          target: Number(fallback.target_toman) || 0
        };
      }
    }
    return { summary, txs, txCount: txs.length, goal, now: new Date() };
  }

  function goalRatio(input) {
    const goal = input && input.goal;
    if (!goal || !(goal.target > 0)) return null;
    return Math.max(0, Math.min(1, goal.saved / goal.target));
  }

  // --- the dashboard card --------------------------------------------------
  function motivationTrackerHtml(card, input, lang) {
    const tracker = card.tracker;
    if (!tracker) return "";
    if (tracker.kind === "progress") {
      const ratio = goalRatio(input);
      if (ratio === null) return "";
      const pct = Math.round(ratio * 100);
      const stops = tracker.milestones
        .map((m) => `<span class="motivation-stop${ratio >= m ? " hit" : ""}" style="--at:${Math.round(m * 100)}%"></span>`)
        .join("");
      const note =
        tracker.next === null
          ? tr("motivation_milestone_reached", lang)
          : motivationFill(tr("motivation_next_milestone", lang), { pct: formatNumber(Math.round(tracker.next * 100), lang) });
      return `
        <div class="motivation-rail" role="img" aria-label="${escapeHtml(note)}">
          <span class="motivation-rail-fill" style="width:${pct}%"></span>
          ${stops}
        </div>
        <div class="motivation-rail-note nazanin-num">${escapeHtml(note)}</div>`;
    }
    if (tracker.kind === "commitment") {
      const tone = tracker.tier === "strong" ? "up" : tracker.tier === "steady" ? "flat" : "down";
      return `
        <div class="motivation-chips">
          <span class="motivation-chip ${tone}">${escapeHtml(tr(`motivation_tier_${tracker.tier}`, lang))}</span>
          <span class="motivation-chip">${motivationFill(tr("motivation_active_days", lang), {
            n: formatNumber(tracker.activeDays, lang),
            total: formatNumber(tracker.days, lang)
          })}</span>
        </div>`;
    }
    if (tracker.kind === "badges") {
      const badges = tracker.unlocked.length
        ? tracker.unlocked
            .map(
              (b) =>
                `<span class="motivation-badge">${window.uiIcon(BADGE_ICONS[b.id] || "medal")}${escapeHtml(tr(b.labelKey, lang))}</span>`
            )
            .join("")
        : `<span class="motivation-chip">${escapeHtml(tr("motivation_empty_rewards_h", lang))}</span>`;
      return `<div class="motivation-badges">${badges}</div>`;
    }
    // "quick" keeps the card to its smallest shape: no rail, no chips.
    return "";
  }

  function motivationCardHtml(lang) {
    if (!Motivation || !motivationIsComplete()) return "";
    const input = motivationInput();
    const card = Motivation.buildMotivation(motivationAnswers(), input);
    if (!card) return "";
    const isPercent = card.metricLabelKey === "motivation_metric_goal_pct" || card.metricLabelKey === "motivation_metric_consistency";
    const metricNumber = isPercent
      ? Math.round(Number(card.metricValue) * (card.metricLabelKey === "motivation_metric_goal_pct" ? 100 : 1))
      : Number(card.metricValue) || 0;
    const metric =
      card.metricValue === "" || card.metricValue === undefined || card.metricValue === null
        ? ""
        : `<div class="motivation-metric">
            <span class="motivation-metric-value nazanin-num">${formatNumber(metricNumber, lang)}${isPercent ? (lang === "fa" ? "٪" : "%") : ""}</span>
            <span class="motivation-metric-label">${escapeHtml(tr(card.metricLabelKey, lang))}</span>
          </div>`;
    const quietLine =
      card.quiet && card.quiet > 0
        ? `<span class="motivation-quiet">${motivationFill(tr("motivation_quiet_days", lang), { n: formatNumber(card.quiet, lang) })}</span>`
        : "";
    return `
      <section class="ios-card motivation-card style-${card.style}" aria-label="${escapeHtml(tr("motivation_card_title", lang))}">
        <div class="motivation-head">
          <span class="motivation-card-title">${escapeHtml(tr("motivation_card_title", lang))}</span>
          <button type="button" class="link-btn" id="btnMotivationEdit">${escapeHtml(tr("motivation_cta_edit", lang))}</button>
        </div>
        <h3 class="motivation-headline">${escapeHtml(tr(card.headlineKey, lang))}</h3>
        ${metric}
        ${motivationTrackerHtml(card, input, lang)}
        <p class="motivation-detail">${escapeHtml(tr(card.detailKey, lang))}</p>
        <div class="motivation-foot">
          ${quietLine}
          ${
            card.style === "simplicity"
              ? `<button type="button" class="btn-primary motivation-quick-add" id="btnMotivationQuickAdd">${escapeHtml(tr("tab_add", lang))}</button>`
              : ""
          }
          ${
            card.style === "progress" && !input.goal
              ? `<button type="button" class="link-btn" id="btnMotivationGoals">${escapeHtml(tr("motivation_see_goals", lang))}</button>`
              : ""
          }
        </div>
      </section>`;
  }

  // The card is painted by the dashboard; binding lives here so re-rendering
  // the page never leaves dead buttons behind.
  function bindMotivationCard(container) {
    const edit = container.querySelector("#btnMotivationEdit");
    if (edit) edit.addEventListener("click", () => openMotivationWindow("edit"));
    const quickAdd = container.querySelector("#btnMotivationQuickAdd");
    if (quickAdd) quickAdd.addEventListener("click", () => openTransactionModal("expense"));
    const goals = container.querySelector("#btnMotivationGoals");
    if (goals) goals.addEventListener("click", () => switchTab("goals"));
  }

  // --- the questions window ------------------------------------------------
  // One question per screen (the walkthrough's shape), then a summary that lists
  // every answer as its own numbered row. A row opens that one question, so an
  // amendment never means walking the whole flow again.
  let motivationDraft = { style: "", progress: "", cadence: "", accountability: "" };
  let motivationStep = 0; // 0..total-1 = a question, total = the summary
  let motivationEditingRow = false;
  let motivationReturnFocus = null;

  function motivationTotalSteps() {
    return Motivation.QUESTIONS.length;
  }

  function openMotivationWindow(mode) {
    const overlay = motivationOverlayEl();
    if (!overlay) return;
    motivationDraft = Motivation.normalizeAnswers(motivationAnswers());
    // "edit" opens on the summary (an answer already exists); "first" opens on
    // question 1. Both end in the same summary before anything is saved.
    const complete = Motivation.isComplete(motivationDraft);
    motivationStep = complete && mode === "edit" ? motivationTotalSteps() : 0;
    motivationEditingRow = false;
    motivationReturnFocus = document.activeElement;
    overlay.hidden = false;
    overlay.classList.add("open");
    document.body.classList.add("motivation-open");
    renderMotivationStep();
    setTimeout(() => overlay.querySelector("#btnMotivationNext")?.focus(), 60);
  }

  function closeMotivationWindow() {
    const overlay = motivationOverlayEl();
    if (!overlay) return;
    overlay.hidden = true;
    overlay.classList.remove("open");
    document.body.classList.remove("motivation-open");
    motivationEditingRow = false;
    if (motivationReturnFocus && typeof motivationReturnFocus.focus === "function" && document.contains(motivationReturnFocus)) {
      motivationReturnFocus.focus();
    }
    motivationReturnFocus = null;
  }

  function motivationOptionRowHtml(question, option, lang) {
    const picked = motivationDraft[question.id] === option.id;
    const label = tr(option.labelKey, lang);
    const desc = option.descKey ? tr(option.descKey, lang) : "";
    if (option.comingSoon) {
      // Dead on purpose: it says the feature is coming, and it never takes a
      // tap, so nothing that does not work can ever be stored as an answer.
      return `<div class="motivation-option is-soon" aria-disabled="true" role="presentation">
        <span class="motivation-option-icon" aria-hidden="true">${motivationIconSvg(option.icon)}</span>
        <span class="motivation-option-text"><strong>${escapeHtml(label)}</strong><small>${escapeHtml(desc)}</small></span>
        <span class="motivation-soon-badge">${escapeHtml(tr("motivation_coming_soon", lang))}</span>
      </div>`;
    }
    return `<button type="button" class="motivation-option${picked ? " active" : ""}" role="radio" aria-checked="${picked}" data-motivation-option="${option.id}" data-motivation-question="${question.id}">
      <span class="motivation-option-icon" aria-hidden="true">${motivationIconSvg(option.icon)}</span>
      <span class="motivation-option-text"><strong>${escapeHtml(label)}</strong><small>${escapeHtml(desc)}</small></span>
      <span class="option-check" aria-hidden="true">✓</span>
    </button>`;
  }

  function motivationSummaryRowHtml(row, lang) {
    const label = row.answered ? tr(row.labelKey, lang) : tr("motivation_pick_one", lang);
    return `<button type="button" class="motivation-summary-row${row.answered ? "" : " is-empty"}" data-motivation-row="${row.index}" data-motivation-question="${row.questionId}">
      <span class="motivation-summary-index nazanin-num">${formatNumber(row.index, lang)}</span>
      <span class="motivation-summary-text">
        <small>${escapeHtml(tr(row.questionKey, lang))}</small>
        <strong>${escapeHtml(label)}</strong>
      </span>
      <span class="motivation-summary-edit">${escapeHtml(tr("motivation_edit_row", lang))}</span>
    </button>`;
  }

  function renderMotivationStep() {
    const lang = getLang();
    const overlay = motivationOverlayEl();
    if (!overlay) return;
    const total = motivationTotalSteps();
    const rows = Motivation.summaryRows(motivationDraft);
    const answered = Motivation.answeredCount(motivationDraft);
    const onSummary = motivationStep >= total;
    const question = onSummary ? null : Motivation.QUESTIONS[Math.max(0, Math.min(motivationStep, total - 1))];

    document.getElementById("motivationCount").textContent = onSummary
      ? motivationFill(tr("motivation_answered_count", lang), { done: formatNumber(answered, lang), total: formatNumber(total, lang) })
      : motivationFill(tr("motivation_step", lang), { n: formatNumber(motivationStep + 1, lang), total: formatNumber(total, lang) });

    const close = document.getElementById("btnMotivationClose");
    close.textContent = tr("motivation_close", lang);
    close.setAttribute("aria-label", tr("motivation_close", lang));

    const body = document.getElementById("motivationBody");
    const dots = document.getElementById("motivationDots");
    if (onSummary) {
      document.getElementById("motivationIcon").innerHTML = motivationIconSvg("medal");
      document.getElementById("motivationTitle").textContent = tr("motivation_summary_title", lang);
      document.getElementById("motivationSub").textContent = tr("motivation_summary_body", lang);
      body.innerHTML = `<div class="motivation-summary">${rows.map((row) => motivationSummaryRowHtml(row, lang)).join("")}</div>`;
      dots.innerHTML = rows.map((row) => `<span class="tutorial-dot${row.answered ? " done" : ""}"></span>`).join("");
    } else {
      document.getElementById("motivationIcon").innerHTML = motivationIconSvg(
        (Motivation.optionById(question.id, motivationDraft[question.id]) || {}).icon || "spark"
      );
      document.getElementById("motivationTitle").textContent = tr(question.titleKey, lang);
      document.getElementById("motivationSub").textContent = tr(question.bodyKey, lang);
      body.innerHTML = `<div class="motivation-options" role="radiogroup" aria-label="${escapeHtml(tr(question.titleKey, lang))}">
        ${question.options.map((option) => motivationOptionRowHtml(question, option, lang)).join("")}
      </div>`;
      dots.innerHTML = Motivation.QUESTIONS.map(
        (q, i) => `<span class="tutorial-dot${i === motivationStep ? " active" : ""}${motivationDraft[q.id] ? " done" : ""}"></span>`
      ).join("");
    }
    dots.setAttribute("aria-valuemax", String(total));
    dots.setAttribute("aria-valuenow", String(onSummary ? answered : motivationStep + 1));

    const back = document.getElementById("btnMotivationBack");
    back.textContent = tr("motivation_back", lang);
    // Back exists on every screen that can actually go back: a summary opened
    // for editing returns to the questions, and a row edit returns to the list.
    back.hidden = motivationEditingRow ? false : motivationStep === 0 && !onSummary;
    back.disabled = back.hidden;

    const next = document.getElementById("btnMotivationNext");
    if (onSummary) {
      next.textContent = tr("motivation_submit", lang);
      next.disabled = answered < total;
    } else {
      next.textContent = motivationEditingRow
        ? tr("motivation_next", lang)
        : motivationStep === total - 1
          ? tr("motivation_finish", lang)
          : tr("motivation_next", lang);
      next.disabled = !motivationDraft[question.id];
    }
    next.hidden = false;
    body.classList.toggle("is-summary", onSummary);
  }

  function motivationPick(questionId, optionId) {
    const option = Motivation.optionById(questionId, optionId);
    if (!option || option.comingSoon) return; // dead rows never store an answer
    motivationDraft[questionId] = optionId;
    renderMotivationStep();
  }

  function motivationNext() {
    const total = motivationTotalSteps();
    if (motivationStep >= total) {
      finalizeMotivation();
      return;
    }
    // A row opened from the summary returns to the summary after its answer.
    if (motivationEditingRow) {
      motivationEditingRow = false;
      motivationStep = total;
    } else {
      motivationStep = Math.min(total, motivationStep + 1);
    }
    renderMotivationStep();
  }

  function motivationBack() {
    const total = motivationTotalSteps();
    if (motivationEditingRow) {
      motivationEditingRow = false;
      motivationStep = total;
    } else {
      motivationStep = Math.max(0, motivationStep - 1);
    }
    renderMotivationStep();
  }

  function openMotivationQuestion(index) {
    motivationEditingRow = true;
    motivationStep = Math.max(0, Math.min(motivationTotalSteps() - 1, index));
    renderMotivationStep();
  }

  // Finalising is the only thing that writes. Until then the answers live in
  // `motivationDraft`, so closing the window halfway changes nothing.
  function finalizeMotivation() {
    if (!Motivation.isComplete(motivationDraft)) return;
    saveMotivationAnswers(motivationDraft, true);
    closeMotivationWindow();
    showToast(tr("motivation_saved", getLang()));
    askNotificationPermissionOnce();
    if (isCurrentTab("settings") || isCurrentTab("dashboard")) renderCurrentTab();
  }

  function bindMotivationWindow() {
    const overlay = motivationOverlayEl();
    if (!overlay) return;
    document.getElementById("btnMotivationClose")?.addEventListener("click", () => closeMotivationWindow());
    document.getElementById("btnMotivationNext")?.addEventListener("click", motivationNext);
    document.getElementById("btnMotivationBack")?.addEventListener("click", motivationBack);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeMotivationWindow();
        return;
      }
      const option = event.target.closest ? event.target.closest("[data-motivation-option]") : null;
      if (option) {
        motivationPick(option.getAttribute("data-motivation-question"), option.getAttribute("data-motivation-option"));
        return;
      }
      const row = event.target.closest ? event.target.closest("[data-motivation-row]") : null;
      if (row) openMotivationQuestion(Number(row.getAttribute("data-motivation-row")) - 1);
    });
    document.addEventListener("keydown", (event) => {
      if (overlay.hidden) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeMotivationWindow();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        motivationNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        motivationBack();
      }
    });
  }

  // --- notifications ------------------------------------------------------
  // Real system notifications when the browser allows them, and the in-app
  // banner either way: a denied permission must never silence a reminder.
  function notificationSupported() {
    return typeof window.Notification === "function";
  }

  function notificationState() {
    if (!notificationSupported()) return "unsupported";
    return window.Notification.permission; // "default" | "granted" | "denied"
  }

  // Asked once, at the one moment the answer is meaningful: right after the
  // user chose a cadence and pressed Finish.
  function askNotificationPermissionOnce() {
    const state = notificationState();
    if (state === "granted" || state === "denied" || state === "unsupported") {
      Store.updateSetting("notifications_permission", state);
      return Promise.resolve(state);
    }
    if (Store.getSettings().notifications_permission === "asked") return Promise.resolve("default");
    Store.updateSetting("notifications_permission", "asked");
    try {
      return Promise.resolve(window.Notification.requestPermission()).then((result) => {
        Store.updateSetting("notifications_permission", result || "default");
        if (isCurrentTab("settings")) renderCurrentTab();
        return result;
      });
    } catch (_) {
      Store.updateSetting("notifications_permission", "unsupported");
      return Promise.resolve("unsupported");
    }
  }

  function motivationReminderState() {
    const answers = motivationAnswers();
    if (!Motivation.isComplete(answers)) return { due: false, reason: "unanswered" };
    const input = motivationInput();
    return Motivation.reminderPlan(answers, {
      txs: input.txs,
      goal: input.goal,
      txCount: input.txCount,
      now: input.now,
      lastNotifiedAt: Store.getSettings().motivation_last_notice || ""
    });
  }

  // A nudge is shown at most once per cadence window: the day it is shown is
  // written down first, so a reload cannot double it.
  function maybeShowMotivationReminder(options = {}) {
    const plan = motivationReminderState();
    if (!plan.due) return false;
    const lang = getLang();
    const title = tr(plan.titleKey, lang);
    const body = motivationFill(tr(plan.bodyKey, lang), {
      days: formatNumber(plan.values.days, lang),
      pct: formatNumber(plan.values.pct, lang),
      count: formatNumber(plan.values.count, lang),
      window: formatNumber(plan.values.window, lang)
    });
    Store.updateSetting("motivation_last_notice", isoDay());
    showMotivationBanner(title, body);
    if (notificationState() === "granted" && !options.bannerOnly) {
      try {
        new window.Notification(title, { body, tag: "motivation-reminder", renotify: false, icon: "icons/icon-192.png" });
      } catch (_) {
        // Some browsers only allow this from a service worker; the banner above
        // already carried the message, so nothing is lost.
      }
    }
    return true;
  }

  function showMotivationBanner(title, body) {
    const banner = document.getElementById("motivationBanner");
    if (!banner) return;
    const titleEl = document.getElementById("motivationBannerTitle");
    const bodyEl = document.getElementById("motivationBannerBody");
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.textContent = body;
    banner.hidden = false;
    requestAnimationFrame(() => banner.classList.add("show"));
    clearTimeout(banner._timer);
    banner._timer = setTimeout(() => hideMotivationBanner(), 12000);
  }

  function hideMotivationBanner() {
    const banner = document.getElementById("motivationBanner");
    if (!banner) return;
    clearTimeout(banner._timer);
    banner.classList.remove("show");
    banner.hidden = true;
  }

  // Coming back to the app is a launch too: the cadence rule decides whether
  // anything is said, so this can never turn into a nag on every scroll.
  function bindMotivationBanner() {
    const banner = document.getElementById("motivationBanner");
    if (!banner) return;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") maybeShowMotivationReminder();
    });
    document.getElementById("btnDismissMotivationBanner")?.addEventListener("click", (event) => {
      event.stopPropagation();
      hideMotivationBanner();
    });
    document.getElementById("btnOpenMotivationBanner")?.addEventListener("click", () => {
      hideMotivationBanner();
      if (!isCurrentTab("dashboard")) switchTab("dashboard");
    });
  }

  // --- Settings -> Personalisation ---------------------------------------
  function motivationSettingsSectionHtml(lang) {
    const answers = motivationAnswers();
    const complete = Motivation.isComplete(answers);
    const done = Motivation.answeredCount(answers);
    const total = Motivation.QUESTIONS.length;
    const styleRow = complete ? Motivation.summaryRows(answers)[0] : null;
    const permission = notificationState();
    const permissionLine =
      permission === "unsupported"
        ? ""
        : permission === "granted"
          ? tr("reminder_notifications_on", lang)
          : permission === "denied"
            ? tr("reminder_notifications_denied", lang)
            : "";
    return `
      <section class="ios-card settings-card" aria-label="${escapeHtml(tr("personalization_title", lang))}">
        <div class="section-label">${escapeHtml(tr("personalization_title", lang))}</div>
        <div class="setting-row">
          <span class="setting-icon" aria-hidden="true">${motivationIconSvg(complete && styleRow ? styleRow.icon || "spark" : "spark")}</span>
          <span class="setting-info">
            <strong>${escapeHtml(complete && styleRow ? tr(styleRow.labelKey, lang) : tr("motivation_unanswered_title", lang))}</strong>
            <small>${escapeHtml(
              complete
                ? motivationFill(tr("motivation_answered_count", lang), { done: formatNumber(done, lang), total: formatNumber(total, lang) })
                : tr("motivation_unanswered_body", lang)
            )}</small>
          </span>
          <button type="button" class="btn-secondary btn-compact" id="btnOpenMotivation">${escapeHtml(
            tr(complete ? "motivation_cta_edit" : "motivation_cta_start", lang)
          )}</button>
        </div>
        ${
          permissionLine
            ? `<p class="motivation-permission-note${permission === "denied" ? " is-denied" : ""}">${escapeHtml(permissionLine)}</p>`
            : ""
        }
        ${
          complete
            ? `<div class="setting-block motivation-reset-block">
          <div class="setting-block-head"><strong>${escapeHtml(tr("motivation_reset_title", lang))}</strong><small>${escapeHtml(tr("motivation_reset_sub", lang))}</small></div>
          <button type="button" class="btn-ghost btn-compact motivation-reset-btn" id="btnResetMotivation">${escapeHtml(tr("motivation_reset_btn", lang))}</button>
        </div>`
            : ""
        }
      </section>`;
  }

  // Turning the feature off means forgetting the four answers and the last
  // reminder: the card disappears from Home, reminders stop, and the settings
  // row falls back to "not answered yet" — nothing else is touched.
  function resetMotivation() {
    const lang = getLang();
    if (!window.confirm(tr("motivation_feature_reset_confirm", lang))) return;
    Store.updateSetting("motivation", { style: "", progress: "", cadence: "", accountability: "", completedAt: "" });
    Store.updateSetting("motivation_last_notice", "");
    motivationDraft = { style: "", progress: "", cadence: "", accountability: "" };
    motivationStep = 0;
    motivationEditingRow = false;
    hideMotivationBanner();
    renderCurrentTab();
    showToast(tr("motivation_reset_toast", lang));
  }

  function bindMotivationSettings(container) {
    const open = container.querySelector("#btnOpenMotivation");
    if (open) open.addEventListener("click", () => openMotivationWindow(motivationIsComplete() ? "edit" : "first"));
    const reset = container.querySelector("#btnResetMotivation");
    if (reset) reset.addEventListener("click", resetMotivation);
  }

  return {
    bindMotivationBanner, bindMotivationCard, bindMotivationSettings, bindMotivationWindow,
    maybeShowMotivationReminder, motivationCardHtml, motivationSettingsSectionHtml,
  };
};
