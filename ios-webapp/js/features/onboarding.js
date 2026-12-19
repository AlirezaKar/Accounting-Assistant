"use strict";

(window.AccountingFeatures ??= {}).onboarding = function ({
  bindGoTabs, getLang, maybeShowMotivationReminder, pageHeadHtml, replaceAppHistory, switchTab,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, tr,
  } = window.AppI18n;

  // --- First-run walkthrough (replayable from More -> Getting started) ---
  // Each step is pure copy + an emoji, so the tour stays language-aware and
  // works with no extra assets. The last step points users back to More.
  // Emoji icon names keep the walkthrough aligned with the app's emoji system.
  const TUTORIAL_ICONS = { welcome: "👋", add: "➕", list: "🧾", target: "🎯", grid: "🧭", gear: "⚙️", check: "✅" };

  const TUTORIAL_STEPS = [
    { icon: "welcome", title: "tut_welcome_title", body: "tut_welcome_body" },
    { icon: "add", title: "tut_add_title", body: "tut_add_body" },
    { icon: "list", title: "tut_tx_title", body: "tut_tx_body" },
    { icon: "target", title: "tut_goals_title", body: "tut_goals_body" },
    { icon: "grid", title: "tut_more_title", body: "tut_more_body" },
    { icon: "gear", title: "tut_theme_title", body: "tut_theme_body" },
    { icon: "check", title: "tut_end_title", body: "tut_end_body" }
  ];

  function tutorialIconSvg(name) {
    return `<span class="emoji-ui-icon" aria-hidden="true">${TUTORIAL_ICONS[name] || "✅"}</span>`;
  }

  let tutorialStepIndex = 0;
  let tutorialReturnFocus = null;

  function tutorialOverlayEl() {
    return document.getElementById("tutorialOverlay");
  }

  function renderTutorialStep() {
    const lang = getLang();
    const overlay = tutorialOverlayEl();
    if (!overlay) return;
    const total = TUTORIAL_STEPS.length;
    const index = Math.max(0, Math.min(tutorialStepIndex, total - 1));
    const step = TUTORIAL_STEPS[index];
    const isLast = index === total - 1;

    document.getElementById("tutorialIcon").innerHTML = tutorialIconSvg(step.icon);
    document.getElementById("tutorialTitle").textContent = tr(step.title, lang);
    document.getElementById("tutorialBody").textContent = tr(step.body, lang);
    document.getElementById("tutorialCount").textContent = `${tr("tutorial_step", lang)} ${formatNumber(index + 1, lang)} ${tr("tutorial_of", lang)} ${formatNumber(total, lang)}`;

    const dots = document.getElementById("tutorialDots");
    dots.innerHTML = TUTORIAL_STEPS.map((_, i) => `<span class="tutorial-dot${i === index ? " active" : ""}${i < index ? " done" : ""}"></span>`).join("");
    dots.setAttribute("aria-valuemax", String(total));
    dots.setAttribute("aria-valuenow", String(index + 1));
    dots.setAttribute("aria-label", tr("tutorial_progress", lang));

    const back = document.getElementById("btnTutorialBack");
    back.textContent = tr("tutorial_back", lang);
    back.disabled = index === 0;
    back.hidden = index === 0;

    const next = document.getElementById("btnTutorialNext");
    next.textContent = isLast ? tr("tutorial_done", lang) : tr("tutorial_next", lang);
    document.getElementById("btnTutorialSkip").textContent = isLast ? tr("tutorial_close", lang) : tr("tutorial_skip", lang);
  }

  // Marks the walkthrough as seen; new installs only see it automatically once.
  function finishTutorial(options = {}) {
    const overlay = tutorialOverlayEl();
    if (overlay) {
      overlay.hidden = true;
      overlay.classList.remove("open");
    }
    document.body.classList.remove("tutorial-open");
    if (Store.getSettings().onboarding_done !== true) {
      Store.updateSetting("onboarding_done", true);
    }
    if (tutorialReturnFocus && typeof tutorialReturnFocus.focus === "function" && document.contains(tutorialReturnFocus)) {
      tutorialReturnFocus.focus();
    }
    tutorialReturnFocus = null;
    if (options.goToGuide) {
      replaceAppHistory("guide");
      switchTab("guide", { fromHistory: true });
    }
  }

  function openTutorial(startIndex = 0) {
    const overlay = tutorialOverlayEl();
    if (!overlay) return;
    tutorialStepIndex = Math.max(0, Math.min(startIndex, TUTORIAL_STEPS.length - 1));
    tutorialReturnFocus = document.activeElement;
    overlay.hidden = false;
    overlay.classList.add("open");
    document.body.classList.add("tutorial-open");
    renderTutorialStep();
    setTimeout(() => document.getElementById("btnTutorialNext")?.focus(), 60);
  }

  function tutorialNext() {
    if (tutorialStepIndex >= TUTORIAL_STEPS.length - 1) {
      finishTutorial();
      return;
    }
    tutorialStepIndex += 1;
    renderTutorialStep();
  }

  function tutorialPrev() {
    if (tutorialStepIndex <= 0) return;
    tutorialStepIndex -= 1;
    renderTutorialStep();
  }

  function bindTutorialControls() {
    document.getElementById("btnTutorialSkip")?.addEventListener("click", () => finishTutorial());
    document.getElementById("btnTutorialNext")?.addEventListener("click", tutorialNext);
    document.getElementById("btnTutorialBack")?.addEventListener("click", tutorialPrev);
    // Tapping the dimmed area behind the card closes (and completes) the tour.
    tutorialOverlayEl()?.addEventListener("click", (event) => {
      if (event.target === tutorialOverlayEl()) finishTutorial();
    });
    document.addEventListener("keydown", (event) => {
      const overlay = tutorialOverlayEl();
      if (!overlay || overlay.hidden) return;
      if (event.key === "Escape") { event.preventDefault(); finishTutorial(); }
      else if (event.key === "ArrowRight") { event.preventDefault(); tutorialNext(); }
      else if (event.key === "ArrowLeft") { event.preventDefault(); tutorialPrev(); }
    });
  }

  function maybeShowFirstRunTutorial() {
    if (Store.getSettings().onboarding_done === true) return;
    if (document.getElementById("lockOverlay")?.classList.contains("locked")) return;
    openTutorial(0);
  }

  // A due reminder waits for the walkthrough: one overlay at a time.
  function maybeShowLaunchReminder() {
    if (document.getElementById("lockOverlay")?.classList.contains("locked")) return;
    const overlay = tutorialOverlayEl();
    if (overlay && !overlay.hidden) return;
    maybeShowMotivationReminder();
  }

  // --- More -> Getting started ---
  function renderGuide(container) {
    const lang = getLang();
    const topics = TUTORIAL_STEPS.filter((step) => step.title !== "tut_end_title")
      .map(
        (step, index) => `
        <li class="guide-topic">
          <span class="guide-topic-icon" aria-hidden="true">${tutorialIconSvg(step.icon)}</span>
          <span class="guide-topic-body">
            <strong>${formatNumber(index + 1, lang)}. ${tr(step.title, lang)}</strong>
            <small>${tr(step.body, lang)}</small>
          </span>
        </li>`
      )
      .join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("guide_title", lang), sub: tr("guide_sub", lang), backTo: "more", lang })}
      <section class="ios-card guide-card">
        <p class="card-desc">${tr("guide_intro", lang)}</p>
        <button type="button" class="btn-primary" id="btnStartTutorial">${tr(Store.getSettings().onboarding_done === true ? "guide_replay" : "guide_start", lang)}</button>
      </section>
      <section class="ios-card settings-card">
        <div class="section-label">${tr("guide_topics_title", lang)}</div>
        <ol class="guide-topics">${topics}</ol>
      </section>
      <section class="ios-card settings-card">
        <div class="section-label">${tr("guide_sample_title", lang)}</div>
        <p class="card-desc">${tr("guide_sample_desc", lang)}</p>
        <button type="button" class="btn-secondary" id="btnGuideSample">${tr("guide_sample_btn", lang)}</button>
      </section>
    `;

    bindGoTabs(container);
    document.getElementById("btnStartTutorial").addEventListener("click", () => openTutorial(0));
    document.getElementById("btnGuideSample").addEventListener("click", () => {
      replaceAppHistory("backup");
      switchTab("backup", { fromHistory: true });
    });
  }

  return {
    bindTutorialControls, maybeShowFirstRunTutorial, maybeShowLaunchReminder, openTutorial,
    renderGuide, tutorialIconSvg,
  };
};
