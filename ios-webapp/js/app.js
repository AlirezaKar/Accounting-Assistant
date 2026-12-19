(() => {
  "use strict";
  const {
    tr,
    toEnglishDigits,
    getDynamicTodayBanner,
    formatToman,
    parseDateInput
  } = window.AppI18n;

  const Store = window.AppStore;

  // Build identity of this bundle: bump the version with every shipped change.
  // Settings → About shows it, so "am I running the new version?" is one glance,
  // and the updater compares what is running with what the server now serves.
  const APP_BUILD = Object.freeze({ version: "1.44", label: "v1.44", date: "2026-12-19" });

  // The document title the shell ships with. A page that names itself in the
  // heading (the converter names its pair) also retitles the browser tab, so
  // this is what the tab goes back to on every other page.
  const APP_DOC_TITLE = document.title;

  let currentTab = "dashboard";
  const DRAFT_TTL_OPTIONS = [0, 1, 5, 10, 15, 30, 60];
  const TAB_PARENTS = {
    cms: "more", converter: "more", cards: "more", reports: "more", backup: "more",
    settings: "more", terms: "more", guide: "more", feedback: "more", profile: "more",
    security: "settings", chart: "dashboard", week: "dashboard",
  };

  function cloneUndoSnapshot(value) {
    return value ? JSON.parse(JSON.stringify(value)) : null;
  }

  function getLang() {
    return Store.getSettings().language || "fa";
  }

  // Privacy mask: when on, amounts render as bullets. Display-only —
  // stored data, forms and exports are never affected.
  function getMasked() {
    return Store.getSettings().mask_amounts === true;
  }

  function money(amount, lang) {
    return getMasked() ? "••••••" : formatToman(amount, lang);
  }

  // Pages that live under the "More" dock item highlight it as active.
  function lockIconSvg() {
    return window.AppIcons.svg("lock");
  }

  function pageHeadHtml({ title, sub = "", backTo = null, actionHtml = "", lang, titleId = "" }) {
    return `
      <div class="page-head">
        <div class="page-title-wrap">
          <h2 class="page-title"${titleId ? ` id="${titleId}"` : ""}>${title}</h2>
          ${sub ? `<div class="page-sub">${sub}</div>` : ""}
        </div>
        ${backTo ? `<button type="button" class="icon-btn" data-go-tab="${backTo}" aria-label="${tr("btn_back", lang)}">${window.AppIcons.svg("back")}</button>` : ""}
        ${actionHtml}
      </div>`;
  }

  function bindGoTabs(scope) {
    scope.querySelectorAll("[data-go-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigateToTab(btn.getAttribute("data-go-tab"));
      });
    });
  }

  function editIconSvg() {
    return window.AppIcons.svg("edit");
  }

  function deleteIconSvg() {
    return window.AppIcons.svg("trash");
  }

  function showSmsSuccess() {
    const overlay = document.createElement("div");
    overlay.className = "sms-success-overlay";
    overlay.innerHTML = '<div class="sms-success-check"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34"/><path d="M23 41l12 12 23-27"/></svg></div>';
    document.body.appendChild(overlay);
    setTimeout(() => overlay.classList.add("visible"), 20);
    setTimeout(() => { overlay.classList.remove("visible"); setTimeout(() => overlay.remove(), 350); }, 1500);
  }

  function applyAppearance() {
    const settings = Store.getSettings();
    const lang = settings.language || "fa";
    const themeMode = getThemeMode();
    const resolvedTheme = getResolvedTheme();
    const paletteId = getUiPaletteId();
    const palette = getPaletteById(paletteId);
    const backgroundId = getUiBackgroundId();
    const background = resolveUiBackground(palette, resolvedTheme);
    const theme = isLightHex(background) ? "light" : "dark";
    const lightSurface = theme === "light";
    const variant = palette[theme];
    const customAccent = getCustomAccentColor();
    const accent = customAccent || variant.accent;
    const accentHover = customAccent ? mixHexColors(accent, lightSurface ? "#000000" : "#ffffff", 0.16) : variant.hover;
    const accentSoft = customAccent ? mixHexColors(accent, background, 0.84) : variant.soft;
    const hero = customAccent ? mixHexColors(accent, "#000000", lightSurface ? 0.45 : 0.35) : variant.hero;
    const inkTarget = lightSurface ? "#000000" : "#ffffff";
    const card = mixHexColors(background, "#ffffff", lightSurface ? 0.72 : 0.07);
    const elevated = mixHexColors(background, inkTarget, lightSurface ? 0.045 : 0.11);
    const border = mixHexColors(background, inkTarget, lightSurface ? 0.13 : 0.16);
    const textPrimary = mixHexColors(background, inkTarget, lightSurface ? 0.88 : 0.92);
    const textSecondary = mixHexColors(background, inkTarget, 0.68);
    const textMuted = mixHexColors(background, inkTarget, 0.56);
    const semantic = lightSurface
      ? { income: "#27765b", expense: "#a94f43", warning: "#885d10", blue: "#506a8a" }
      : { income: "#7bc6a1", expense: "#f09c90", warning: "#e5b16d", blue: "#a0b7dc" };
    const rootStyle = document.documentElement.style;
    const setVar = (name, value) => rootStyle.setProperty(name, value);
    setVar("--bg-page", mixHexColors(background, "#000000", 0.05));
    setVar("--bg-page-top", background);
    setVar("--bg-app", background);
    setVar("--bg-card", card);
    setVar("--bg-card-elevated", elevated);
    setVar("--bg-banner", elevated);
    setVar("--bg-input", card);
    setVar("--bg-glass", hexToRgba(card, 0.92));
    setVar("--border-color", border);
    setVar("--text-primary", textPrimary);
    setVar("--text-secondary", textSecondary);
    setVar("--text-muted", textMuted);
    setVar("--accent", accent);
    setVar("--accent-hover", accentHover);
    setVar("--accent-soft", accentSoft);
    setVar("--on-accent", contrastTextFor(accent));
    setVar("--focus-ring", hexToRgba(accent, lightSurface ? 0.42 : 0.52));
    setVar("--income", semantic.income);
    setVar("--income-soft", mixHexColors(semantic.income, background, 0.88));
    setVar("--expense", semantic.expense);
    setVar("--expense-soft", mixHexColors(semantic.expense, background, 0.88));
    setVar("--warning", semantic.warning);
    setVar("--warning-soft", mixHexColors(semantic.warning, background, 0.88));
    setVar("--blue", semantic.blue);
    setVar("--hero-bg", hero);
    setVar("--hero-text", "#ffffff");
    setVar("--hero-sub", "rgba(255, 255, 255, 0.74)");
    setVar("--hero-line", "rgba(255, 255, 255, 0.18)");
    setVar("--hero-inc", "#b5e8c7");
    setVar("--hero-exp", "#ffc0b5");
    setVar("--shadow-card", `0 8px 30px ${hexToRgba(textPrimary, lightSurface ? 0.07 : 0.2)}`);
    document.documentElement.style.colorScheme = theme;
    const fontChoice = settings.font_choice || "vazir_nazanin";
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-theme-mode", themeMode);
    document.documentElement.setAttribute("data-ui-palette", paletteId);
    document.documentElement.setAttribute("data-ui-background", backgroundId);
    document.body.setAttribute("data-font", fontChoice);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", background);
    }

    document.getElementById("appTitle").textContent = tr("app_title", lang);
    document.getElementById("appSubtitle").textContent = tr("app_subtitle", lang);
    const brandMark = document.getElementById("brandMark");
    if (brandMark) brandMark.textContent = lang === "fa" ? "ح" : "A";
    document.getElementById("btnGoToTop").setAttribute("aria-label", lang === "fa" ? "رفتن به بالای صفحه" : "Go to top");
    document.getElementById("btnLangToggle").textContent = lang === "fa" ? "EN" : "فارسی";
    const themeButton = document.getElementById("btnThemeToggle");
    themeButton.innerHTML = window.AppIcons.svg(theme === "dark" ? "sun" : "moon");
    themeButton.setAttribute("aria-label", themeButton.title);

    const btnMask = document.getElementById("btnMaskToggle");
    if (btnMask) {
      const masked = settings.mask_amounts === true;
      btnMask.innerHTML = window.AppIcons.svg(masked ? "eye-off" : "eye");
      btnMask.setAttribute("aria-pressed", String(masked));
      btnMask.title = tr("mask_amounts", lang);
      btnMask.setAttribute("aria-label", btnMask.title);
    }

    const btnLock = document.getElementById("btnLockNow");
    if (btnLock) {
      btnLock.style.display = settings.app_pin ? "grid" : "none";
    }

    const biometricCredential = getBiometricCredential();
    const lblLockTitle = document.getElementById("lblLockTitle");
    if (lblLockTitle) {
      lblLockTitle.textContent = tr("lock_screen_title", lang);
      document.getElementById("lblLockSub").textContent = tr(biometricCredential ? "lock_screen_biometric_sub" : "lock_screen_sub", lang);
      document.getElementById("btnUnlockSubmit").textContent = tr("btn_unlock", lang);
      syncRecoveryLabels(lang);
      const btnUnlockBiometric = document.getElementById("btnUnlockBiometric");
      if (btnUnlockBiometric) {
        btnUnlockBiometric.textContent = tr("biometric_unlock", lang);
        btnUnlockBiometric.style.display = settings.app_pin && biometricCredential ? "block" : "none";
      }
    }

    document.getElementById("lblTabDashboard").textContent = tr("tab_dashboard", lang);
    document.getElementById("lblTabTransactions").textContent = tr("tab_transactions", lang);
    document.getElementById("lblTabGoals").textContent = tr("tab_goals", lang);
    document.getElementById("lblTabMore").textContent = tr("tab_more", lang);
    const lblTabAdd = document.getElementById("lblTabAdd");
    if (lblTabAdd) lblTabAdd.textContent = tr("tab_add", lang);
    let activeDockTab = currentTab;
    while (TAB_PARENTS[activeDockTab]) activeDockTab = TAB_PARENTS[activeDockTab];
    document.querySelectorAll(".tab-item[data-tab]").forEach((btn) => {
      const isCurrent = btn.getAttribute("data-tab") === activeDockTab;
      btn.classList.toggle("active", isCurrent);
      if (isCurrent) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
  }

  function replaceAppHistory(tabName) {
    try {
      if (!window.history || typeof window.history.replaceState !== "function") return;
      const previous = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
      window.history.replaceState({ ...previous, accountingAssistantApp: true, tab: tabName, parent: null }, "", window.location.href);
    } catch (_) {}
  }

  function switchTab(tabName, options = {}) {
    // Any real navigation cancels a pending back fallback: that timer exists
    // only for a browser that hides popstate, and if the user is already
    // somewhere else it must not drag them out of the page they opened.
    if (backFallbackTimer) {
      clearTimeout(backFallbackTimer);
      backFallbackTimer = 0;
    }
    currentTab = tabName;
    if (!options.fromHistory && !options.keepHistory) replaceAppHistory(tabName);
    applyAppearance();
    renderCurrentTab();
    if (tabName !== "converter") document.title = APP_DOC_TITLE;
    const container = document.getElementById("iosContent");
    if (container) container.scrollTop = 0;
  }

  // Id of the pending "the browser never told us we went back" timer.
  let backFallbackTimer = 0;

  function goBackToParent() {
    const parent = TAB_PARENTS[currentTab];
    if (!parent) return;
    const state = window.history && window.history.state;
    if (state && state.accountingAssistantApp && state.tab === currentTab && state.parent === parent && window.history.length > 1) {
      const fromTab = currentTab;
      window.history.back();
      // Fall back if a browser exposes History but does not dispatch popstate.
      // The timer is remembered so that any later navigation clears it.
      if (backFallbackTimer) clearTimeout(backFallbackTimer);
      backFallbackTimer = setTimeout(() => {
        backFallbackTimer = 0;
        if (currentTab === fromTab) {
          replaceAppHistory(parent);
          switchTab(parent, { fromHistory: true });
        }
      }, 350);
      return;
    }
    replaceAppHistory(parent);
    switchTab(parent, { fromHistory: true });
  }

  function navigateToTab(tabName) {
    if (tabName === TAB_PARENTS[currentTab]) {
      goBackToParent();
      return;
    }
    if (currentTab === TAB_PARENTS[tabName]) {
      try {
        const previous = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
        window.history.pushState({ ...previous, accountingAssistantApp: true, tab: tabName, parent: currentTab }, "", window.location.href);
      } catch (_) {}
      switchTab(tabName, { keepHistory: true });
      return;
    }
    switchTab(tabName);
  }

  function initAppNavigation() {
    replaceAppHistory(currentTab);
    window.addEventListener("popstate", (event) => {
      const state = event.state;
      if (state && state.accountingAssistantApp && typeof state.tab === "string") {
        switchTab(state.tab, { fromHistory: true });
      } else if (TAB_PARENTS[currentTab]) {
        switchTab(TAB_PARENTS[currentTab], { fromHistory: true });
      }
    });
  }

  function installSwipeBack() {
    let start = null;
    document.addEventListener("touchstart", (event) => {
      start = null;
      if (!TAB_PARENTS[currentTab] || event.touches.length !== 1) return;
      if (document.getElementById("txModalBackdrop")?.classList.contains("open")) return;
      if (document.getElementById("lockOverlay")?.classList.contains("locked")) return;
      const target = event.target && typeof event.target.closest === "function" ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], .jalali-calendar')) return;
      const touch = event.touches[0];
      const width = window.innerWidth || document.documentElement.clientWidth || 0;
      const edge = Math.max(24, Math.min(40, width * 0.05));
      const side = touch.clientX <= edge ? "left" : touch.clientX >= width - edge ? "right" : "";
      if (!side) return;
      start = { x: touch.clientX, y: touch.clientY, side, at: Date.now() };
    }, { passive: true });

    document.addEventListener("touchend", (event) => {
      if (!start || !event.changedTouches.length) return;
      const initial = start;
      start = null;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - initial.x;
      const dy = touch.clientY - initial.y;
      const movedInward = initial.side === "left" ? dx >= 76 : dx <= -76;
      if (movedInward && Math.abs(dx) > Math.abs(dy) * 1.35 && Date.now() - initial.at < 1200) {
        const fromTab = currentTab;
        // Let Safari/Android's native history gesture win first, if it fires.
        setTimeout(() => {
          if (currentTab === fromTab) goBackToParent();
        }, 160);
      }
    }, { passive: true });
    document.addEventListener("touchcancel", () => { start = null; }, { passive: true });
  }

  function isCurrentTab(tab) {
    return currentTab === tab;
  }

  function showFilteredTransactions(filters) {
    setTransactionFilters(filters);
    switchTab("transactions");
  }

  function showSavedTransaction(id) {
    expandTransactionCard(id);
    showFilteredTransactions();
    const card = id && document.querySelector(`[data-tx-card="${id}"]`);
    card?.scrollIntoView?.({ block: "center" });
  }

  function renderCurrentTab() {
    const container = document.getElementById("iosContent");
    if (!container) return;

    container.dataset.page = currentTab;
    pageRenderers.get(currentTab)?.(container);
  }

  function formatIsoShort(iso, lang) {
    if (!iso) return "—";
    const parsed = parseDateInput(iso);
    return parsed.jalali_date || parsed.iso_date || iso;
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
  // Micro-transaction presets: saved one-tap amounts (label + amount + the
  // category they were created with). Only the micro form shows them.
  function getMicroPresets() {
    const list = Store.getSettings().micro_presets;
    if (!Array.isArray(list)) return [];
    // Older presets only carried a category; every other field is optional.
    const optional = ["category", "account", "merchant", "necessity", "tags", "notes"];
    return list
      .filter((p) => p && p.id && p.label && Number(p.amount_toman) > 0)
      .map((p) => {
        const preset = {
          id: String(p.id),
          label: String(p.label),
          amount_toman: Number(p.amount_toman)
        };
        optional.forEach((field) => {
          preset[field] = p[field] ? String(p[field]) : "";
        });
        return preset;
      });
  }

  function saveMicroPresets(list) {
    Store.updateSetting("micro_presets", list);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // --- Keeping an installed app up to date --------------------------------
  // The service worker is network-first, but an installed iOS web app can keep
  // showing the previous copy of the shell until the new worker takes over and
  // the page is loaded once more. So: check when the app becomes visible, every
  // few minutes, and whenever the user asks; skip waiting as soon as a new
  // worker is installed; and reload exactly once when it takes control (guarded,
  // and never on a first install where there was nothing to replace).
  const swState = { registration: null, reloading: false, bootHadController: false, timer: null };

  function reloadForUpdate(lang) {
    if (swState.reloading) return;
    swState.reloading = true;
    try { sessionStorage.setItem("aa_update_applied", APP_BUILD.label); } catch (_) {}
    showToast(tr("update_found", lang || getLang()));
    setTimeout(() => {
      try { window.location.reload(); } catch (_) { swState.reloading = false; }
    }, 600);
  }

  function watchServiceWorker(registration, lang) {
    const onControllerChange = () => {
      // The first controller on a fresh install is not an update.
      if (!swState.bootHadController) {
        swState.bootHadController = true;
        return;
      }
      reloadForUpdate(lang);
    };
    if ("serviceWorker" in navigator && navigator.serviceWorker.addEventListener) {
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    }
    registration.addEventListener?.("updatefound", () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          // A new version is ready: let it take over (the reload happens above).
          installing.postMessage("SKIP_WAITING");
        }
      });
    });
  }

  function registerAppServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    swState.bootHadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .register("./sw.js")
      .then((registration) => {
        swState.registration = registration;
        watchServiceWorker(registration, getLang());
        if (registration.waiting && swState.bootHadController) {
          // An update downloaded earlier, while this app was in the background.
          registration.waiting.postMessage("SKIP_WAITING");
        }
        // Coming back to the app is the moment an update is most useful.
        const recheck = () => {
          if (document.visibilityState === "visible") checkForAppUpdate(false);
        };
        document.addEventListener("visibilitychange", recheck);
        window.addEventListener("focus", recheck);
        if (!swState.timer) swState.timer = setInterval(recheck, 15 * 60 * 1000);
      })
      .catch(() => {});
  }

  // Returns true when a newer build is on its way (the page will reload itself).
  async function checkForAppUpdate(manual = false) {
    const lang = getLang();
    if (!("serviceWorker" in navigator) || !swState.registration) {
      if (manual) showToast(tr("update_unavailable", lang));
      return false;
    }
    if (manual) showToast(tr("update_checking", lang));
    try { await swState.registration.update(); } catch (_) {}
    const waiting = swState.registration.waiting;
    if (waiting) {
      waiting.postMessage("SKIP_WAITING");
      return true;
    }
    if (manual) {
      // Give a just-started install a moment to finish before saying "up to date".
      setTimeout(() => {
        const late = swState.registration && (swState.registration.waiting || swState.registration.installing);
        if (late) late.postMessage?.("SKIP_WAITING");
        else showToast(tr("update_latest", lang));
      }, 1200);
    }
    return false;
  }

  window.AppUpdate = { build: APP_BUILD, check: () => checkForAppUpdate(true) };
  // Surfaced when a reload was triggered by an update, so the user knows why.
  function announceAppliedUpdate() {
    let applied = "";
    try {
      applied = sessionStorage.getItem("aa_update_applied") || "";
      sessionStorage.removeItem("aa_update_applied");
    } catch (_) {}
    if (applied) showToast(`${tr("update_applied", getLang())} · ${applied}`);
  }

  function initApp() {
    initAppNavigation();
    installSwipeBack();
    lockDocumentScroll();
    initKeyboardViewport();
    installKeyboardFieldTracking();
    bindTutorialControls();
    bindMotivationWindow();
    bindMotivationBanner();
    bindQuickCreate();
    bindFeedbackAdminSignIn();
    bindProfileSheet();
    ensureDeviceIdentity();
    bindPinConfirmation();
    bindRecoveryWindow();
    // Every text field gets its one-tap × (also for sheets rendered later).
    watchFieldClearButtons();
    bindToastClose();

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
      if (currentTab === "settings") syncAppearanceControls(document.getElementById("iosContent"));
    });

    if (typeof window.matchMedia === "function") {
      const colorSchemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const onColorSchemeChange = () => {
        if (getThemeMode() === "system") {
          applyAppearance();
          if (currentTab === "settings") syncAppearanceControls(document.getElementById("iosContent"));
        }
      };
      if (typeof colorSchemeQuery.addEventListener === "function") colorSchemeQuery.addEventListener("change", onColorSchemeChange);
      else if (typeof colorSchemeQuery.addListener === "function") colorSchemeQuery.addListener(onColorSchemeChange);
    }

    const btnMaskToggle = document.getElementById("btnMaskToggle");
    if (btnMaskToggle) {
      btnMaskToggle.addEventListener("click", () => {
        Store.updateSetting("mask_amounts", !getMasked());
        applyAppearance();
        renderCurrentTab();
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

    bindSheet();

    const lockOverlay = document.getElementById("lockOverlay");
    const unlockInput = document.getElementById("unlockPinInput");
    const btnLockNow = document.getElementById("btnLockNow");
    const btnUnlockSubmit = document.getElementById("btnUnlockSubmit");
    const btnUnlockBiometric = document.getElementById("btnUnlockBiometric");
    const biometricStatus = document.getElementById("biometricStatus");

    function setBiometricStatus(message) {
      if (!biometricStatus) return;
      biometricStatus.textContent = message || "";
      biometricStatus.hidden = !message;
    }

    function finishUnlock() {
      lockOverlay?.classList.remove("locked");
      if (unlockInput) unlockInput.value = "";
      setBiometricStatus("");
      if (typeof closeRecoveryWindow === "function") closeRecoveryWindow();
    }

    function lockApp() {
      if (Store.getSettings().app_pin && lockOverlay) {
        unlockInput.value = "";
        // A passcode created before the six-digit limit may be longer, so the
        // lock field takes as many characters as that passcode needs.
        const savedPinLength = String(Store.getSettings().app_pin || "").length;
        unlockInput.maxLength = savedPinLength > 6 ? savedPinLength : 6;
        setBiometricStatus("");
        if (typeof closeRecoveryWindow === "function") closeRecoveryWindow();
        lockOverlay.classList.add("locked");
        const focusTarget = getBiometricCredential() ? btnUnlockBiometric : unlockInput;
        setTimeout(() => focusTarget?.focus(), 80);
      }
    }

    function tryUnlock() {
      const savedPin = Store.getSettings().app_pin;
      const entered = toEnglishDigits(unlockInput.value.trim());
      if (!savedPin || entered === savedPin) {
        finishUnlock();
      } else {
        alert(tr("err_pin_wrong", getLang()));
        unlockInput.value = "";
      }
    }

    async function tryBiometricUnlock() {
      const credential = getBiometricCredential();
      if (!credential || !window.AppBiometric) return;
      setBiometricStatus("");
      setButtonLoading(btnUnlockBiometric, true);
      try {
        const verified = await window.AppBiometric.authenticate(credential, window.location.hostname, window.location.origin);
        if (!verified) {
          setBiometricStatus(tr("biometric_unlock_failed", getLang()));
          return;
        }
        finishUnlock();
      } catch (_) {
        setBiometricStatus(tr("biometric_unlock_failed", getLang()));
      } finally {
        setButtonLoading(btnUnlockBiometric, false);
      }
    }

    if (btnLockNow) {
      btnLockNow.addEventListener("click", lockApp);
    }
    if (btnUnlockSubmit) {
      btnUnlockSubmit.addEventListener("click", tryUnlock);
    }
    if (btnUnlockBiometric) {
      btnUnlockBiometric.addEventListener("click", tryBiometricUnlock);
    }
    if (unlockInput) {
      unlockInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") tryUnlock();
      });
    }

    setRecoveryUnlockHandler(finishUnlock);

    if (Store.getSettings().app_pin) {
      lockApp();
    }

    registerAppServiceWorker();

    applyAppearance();
    Store.updateAndSyncAllData();
    renderCurrentTab();
    // If this load came from an update reload, say so once.
    announceAppliedUpdate();
    // First launch on this device: offer the short walkthrough (skippable).
    maybeShowFirstRunTutorial();
    maybeShowLaunchReminder();
    setInterval(() => {
      const el = document.getElementById("liveDynamicDateBanner");
      if (el) el.textContent = getDynamicTodayBanner(getLang());
    }, 20000);
  }

  function boot() {
    const content = document.getElementById("iosContent");
    const topButton = document.getElementById("btnGoToTop");
    const syncTopButton = () => {
      topButton.hidden = content.scrollTop <= 100;
    };
    content.addEventListener("scroll", syncTopButton, { passive: true });
    topButton.addEventListener("click", () => {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const options = { top: 0, behavior: reduceMotion ? "instant" : "smooth" };
      content.scrollTo(options);
    });
    syncTopButton();
    Store.ready.then(initApp).catch((error) => {
      const message = document.createElement("p");
      message.className = "app-error";
      message.setAttribute("role", "alert");
      message.textContent = "برنامه باز نشد. · Accounting Assistant could not open.";
      const retry = document.createElement("a");
      retry.href = "./";
      retry.textContent = "تلاش دوباره · Reload the app";
      message.append(document.createElement("br"), retry);
      console.error("Accounting Assistant startup failed:", error);
      content.replaceChildren(message);
    });
  }

  const features = window.AccountingFeatures;
  const { bindNoticeCloses, bindToastClose, clearGlyph, showToast, showUndoDelete } = features.notices({
    escapeHtml, getLang, renderCurrentTab,
  });
  const { bindSheet, closeSheet, openSheet } = features.sheet();
  const { buildDonutSvg, drawDonut } = features.donut({ escapeHtml, money });
  const { bindTxItemButtons, buildTxCardHtml, expandTransactionCard } = features.transactionCards({
    cloneUndoSnapshot, deleteIconSvg, editIconSvg, escapeHtml, getMasked, money,
    onEditTransaction: (id) => openTransactionModal("expense", id),
    renderCurrentTab, showToast, showUndoDelete,
  });
  const {
    CUSTOM_PALETTE_ID, UI_BACKGROUND_IDS, UI_PALETTE_OPTIONS, backgroundSwatchColors,
    colorStudioHtml, contrastTextFor, getAppliedAccentColor,
    getCustomAccentColor, getCustomBackgroundColor, getPaletteById, getResolvedTheme, getTheme,
    getThemeMode, getUiBackgroundId, getUiPaletteId, hexToHsl, hexToRgba, hslToHex,
    isCustomPalette, isLightHex, mixHexColors, normalizeHexColor, parseColorCode,
    registerAccentStudio, resolveUiBackground, scheduleColorWheel, syncAppearanceControls,
  } = features.appearance();

  const {
    amountEntryHtml, bindAmountEntry, formatAmountTyping, markFieldError,
    setButtonLoading, watchFieldClearButtons,
  } = features.formControls({
    bindNoticeCloses, clearGlyph, getLang,
  });

  const {
    renderConverter,
  } = features.converter({
    bindGoTabs, escapeHtml, formatAmountTyping, getLang, getMasked, isCurrentTab, pageHeadHtml,
    setButtonLoading, showToast,
  });

  const {
    bindPinConfirmation, bindRecoveryWindow, closeRecoveryWindow, getBiometricCredential,
    renderSecurity, setRecoveryUnlockHandler, syncRecoveryLabels,
  } = features.security({
    applyAppearance, bindGoTabs, escapeHtml, getLang, markFieldError, pageHeadHtml,
    setButtonLoading, showToast,
  });

  const {
    pad2, parseBankSms, todayIso,
  } = features.bankSms();

  const {
    openCategoryChart, renderCategoryChart, renderReports,
  } = features.categoryReport({
    bindGoTabs, drawDonut, escapeHtml, formatIsoShort, getLang, getMasked, money, navigateToTab,
    pageHeadHtml, showFilteredTransactions,
  });

  const {
    QUICK_CREATE_COLORS, bindQuickCreate, normalizeCustomIcon, openQuickCreate, renderCms,
  } = features.catalog({
    bindGoTabs, cloneUndoSnapshot, deleteIconSvg, editIconSvg, escapeHtml, formatAmountTyping,
    getLang, getMasked, getMicroPresets, markFieldError, normalizeHexColor, pageHeadHtml,
    saveMicroPresets, setButtonLoading, showToast, showUndoDelete,
  });

  const {
    bindProfileBox, bindProfileSheet, profileBoxHtml, renderProfileSettings,
  } = features.profiles({
    applyAppearance, bindGoTabs, escapeHtml, getLang, getThemeMode, navigateToTab,
    normalizeCustomIcon, pageHeadHtml, renderCurrentTab, showToast, switchTab,
  });

  const { moreRowHtml, renderMore, renderTerms } = features.more({
    bindGoTabs, bindProfileBox, escapeHtml, getLang, lockIconSvg, pageHeadHtml, profileBoxHtml,
  });

  const {
    bindFeedbackAdminSignIn, ensureDeviceIdentity, readDeviceIdentity, renderFeedback,
  } = features.support({
    APP_BUILD, bindGoTabs, escapeHtml, formatIsoShort, getLang, isCurrentTab, lockIconSvg,
    pageHeadHtml, renderCurrentTab, showToast,
  });

  const {
    findDuplicateTransaction, findSavedTag, normalizeTagKey, tagLabel,
  } = features.transactionLabels();

  const { transactionFormHtml } = features.transactionForm({ amountEntryHtml, escapeHtml, getMicroPresets });

  const {
    clearTxDraft, getDraftTtlMinutes, openTransactionModal,
  } = features.transactionEditor({
    DRAFT_TTL_OPTIONS, QUICK_CREATE_COLORS, bindAmountEntry, closeSheet,
    escapeHtml, findDuplicateTransaction, findSavedTag, formatAmountTyping, getLang,
    getMicroPresets, markFieldError, money, normalizeTagKey, openQuickCreate, openSheet,
    saveMicroPresets, setButtonLoading, showSavedTransaction, showToast, tagLabel, transactionFormHtml,
  });

  const transactionCalendar = features.transactionCalendar({ escapeHtml, money, openTransactionModal });
  const {
    renderTransactions, setTransactionFilters,
  } = features.transactionList({
    bindTxItemButtons, buildTxCardHtml, escapeHtml, getLang, money, openTransactionModal,
    pageHeadHtml, renderCurrentTab, showToast, transactionCalendar,
  });

  const {
    renderBackup,
  } = features.backup({
    bindGoTabs, closeSheet, downloadBlob, getLang, openSheet, pageHeadHtml, showToast,
  });

  const {
    renderCards,
  } = features.bankCards({
    bindGoTabs, cloneUndoSnapshot, closeSheet, escapeHtml, formatAmountTyping, getLang,
    getMasked, markFieldError, openSheet, pageHeadHtml, renderCurrentTab, setButtonLoading,
    showToast, showUndoDelete,
  });

  const {
    renderGoals,
  } = features.goals({
    amountEntryHtml, bindAmountEntry, cloneUndoSnapshot, closeSheet, deleteIconSvg, editIconSvg,
    escapeHtml, getLang, markFieldError, money, normalizeCustomIcon, openSheet, pageHeadHtml,
    renderCurrentTab, setButtonLoading, showToast, showUndoDelete,
  });

  const {
    bindMotivationBanner, bindMotivationCard, bindMotivationSettings, bindMotivationWindow,
    maybeShowMotivationReminder, motivationCardHtml, motivationSettingsSectionHtml,
  } = features.motivation({
    escapeHtml, getLang, isCurrentTab, openTransactionModal, renderCurrentTab, showToast,
    switchTab,
  });

  const {
    bindTutorialControls, maybeShowFirstRunTutorial, maybeShowLaunchReminder, openTutorial,
    renderGuide, tutorialIconSvg,
  } = features.onboarding({
    bindGoTabs, getLang, maybeShowMotivationReminder, pageHeadHtml, replaceAppHistory, switchTab,
  });

  const {
    getWeekStats, openWeeklyOverview, renderWeeklyOverview, weekRangeLabel,
  } = features.weeklyReview({
    bindGoTabs, bindTxItemButtons, buildTxCardHtml, drawDonut, escapeHtml, getLang, money,
    navigateToTab, openTransactionModal, pad2, pageHeadHtml, todayIso, tutorialIconSvg,
  });

  const {
    openSmsImportModal,
  } = features.smsImport({
    closeSheet, getLang, openSheet, openTransactionModal, parseBankSms, renderCurrentTab,
    showSmsSuccess, showToast, switchTab,
  });

  const {
    openDashboardCustomizeModal, renderDashboard,
  } = features.dashboard({
    bindMotivationCard, bindTxItemButtons, buildDonutSvg, buildTxCardHtml, closeSheet,
    escapeHtml, getLang, getMasked, getWeekStats, money, motivationCardHtml, openCategoryChart,
    openSheet, openSmsImportModal, openTransactionModal, openTutorial, openWeeklyOverview,
    renderCurrentTab, setButtonLoading, showToast, switchTab, tutorialIconSvg, weekRangeLabel,
  });

  const {
    renderSettings,
  } = features.settings({
    APP_BUILD, CUSTOM_PALETTE_ID, DRAFT_TTL_OPTIONS, UI_BACKGROUND_IDS, UI_PALETTE_OPTIONS,
    applyAppearance, backgroundSwatchColors, bindGoTabs, bindMotivationSettings,
    checkForAppUpdate, clearTxDraft, colorStudioHtml, getAppliedAccentColor,
    getCustomAccentColor, getCustomBackgroundColor, getDraftTtlMinutes, getLang, getMasked,
    getPaletteById, getResolvedTheme, getThemeMode, getUiBackgroundId, getUiPaletteId, hexToHsl,
    hslToHex, isCustomPalette, isLightHex, moreRowHtml, motivationSettingsSectionHtml,
    normalizeHexColor, openDashboardCustomizeModal, pageHeadHtml, parseColorCode,
    registerAccentStudio, resolveUiBackground, scheduleColorWheel, setButtonLoading, showToast, syncAppearanceControls,
  });

  const {
    initKeyboardViewport, installKeyboardFieldTracking, lockDocumentScroll,
  } = features.platformLayout();

  window.AppDevice = { ensure: ensureDeviceIdentity, read: readDeviceIdentity };

  const pageRenderers = new Map([
    ["dashboard", renderDashboard],
    ["chart", renderCategoryChart],
    ["week", renderWeeklyOverview],
    ["transactions", renderTransactions],
    ["goals", renderGoals],
    ["more", renderMore],
    ["cms", renderCms],
    ["converter", renderConverter],
    ["cards", renderCards],
    ["reports", renderReports],
    ["backup", renderBackup],
    ["settings", renderSettings],
    ["security", renderSecurity],
    ["terms", renderTerms],
    ["guide", renderGuide],
    ["feedback", renderFeedback],
    ["profile", renderProfileSettings],
  ]);

  window.addEventListener("storage-error", () => alert(tr("storage_error", getLang())));
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, {once:true});
  } else { boot(); }
})();
