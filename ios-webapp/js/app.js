/**
 * Main UI Controller for the iOS / iPhone Personal Accounting Assistant Web App.
 * Includes:
 * - Spacious scrollable pages optimized for phone & desktop resolutions
 * - Click-on-Title expandable transaction details + consistent pencil / trash action icons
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
    toPersianDigits,
    formatToman,
    tomanToWords,
    getCategoryMeta,
    getAccountMeta,
    getNecessityMeta,
    parseDateInput,
    jalaliToGregorian,
    gregorianToJalali,
    JALALI_MONTHS_FA
  } = window.AppI18n;

  const Store = window.AppStore;

  // Build identity of this bundle: bump the version with every shipped change.
  // Settings → About shows it, so "am I running the new version?" is one glance,
  // and the updater compares what is running with what the server now serves.
  const APP_BUILD = Object.freeze({ version: "1.38", label: "v1.38", date: "2026-11-01" });

  // The document title the shell ships with. A page that names itself in the
  // heading (the converter names its pair) also retitles the browser tab, so
  // this is what the tab goes back to on every other page.
  const APP_DOC_TITLE = document.title;

  let currentTab = "dashboard";
  let expandedTxIds = new Set();
  let txFilters = {
    tx_type: "all",
    category: "all",
    account: "all",
    search: ""
  };
  // The converter's pair, kept across visits: an amount and the two units it is
  // read in. Toman ("IRT") is a unit like any other here, so the target can be
  // Toman or another currency without a second code path.
  let converterState = {
    amount: 1,
    from: "USD",
    to: "IRT"
  };
  // The pure exchange maths (units, rate between two codes, swap) lives in
  // js/currency-converter.js so it can be unit-tested without a DOM.
  const AppCurrency = window.AppCurrency;
  let modalState = {
    editingId: null,
    tx_type: "expense",
    // True only while the "draft restored" notice belongs on screen: it is set
    // when the sheet opens with a stored draft and dropped as soon as the user
    // touches the form, so it can never flicker back mid-edit.
    draftBanner: false
  };

  const DRAFT_TTL_OPTIONS = [0, 1, 5, 10, 15, 30, 60];
  const MORE_SUBPAGES = new Set(["cms", "converter", "cards", "reports", "backup", "settings", "security", "terms", "guide", "feedback", "profile"]);

  // Personalization palettes: one primary accent per palette. Semantic
  // income/expense/warning colors stay separate so meaning does not change
  // when a user picks a blue/violet/etc. accent.
  const UI_PALETTES = {
    classic: {
      light: { accent: "#27765b", hover: "#1f6249", soft: "#dcefe4", hero: "#172b27", bg: "#f7f6f2" },
      dark: { accent: "#7bc6a1", hover: "#93d4b6", soft: "#203c30", hero: "#22362d", bg: "#101715" }
    },
    ocean: {
      light: { accent: "#29628c", hover: "#214f73", soft: "#e5eff6", hero: "#122a3d", bg: "#f4f7f9" },
      dark: { accent: "#8ec5ea", hover: "#aad4f2", soft: "#19334a", hero: "#18374f", bg: "#0d151d" }
    },
    violet: {
      light: { accent: "#6050b7", hover: "#4e4198", soft: "#ece8fb", hero: "#241d4d", bg: "#f7f5fc" },
      dark: { accent: "#b7a8ff", hover: "#c9beff", soft: "#332a5e", hero: "#2e2560", bg: "#131020" }
    },
    sunset: {
      light: { accent: "#ac4f30", hover: "#8f4128", soft: "#fae9df", hero: "#3a1e14", bg: "#fbf5ef" },
      dark: { accent: "#f0a184", hover: "#f7b59d", soft: "#4a2c20", hero: "#4a281b", bg: "#1a120d" }
    },
    amber: {
      light: { accent: "#885d10", hover: "#6f4c0d", soft: "#f5eacd", hero: "#342305", bg: "#faf6ea" },
      dark: { accent: "#e8bd63", hover: "#f2cd80", soft: "#453211", hero: "#3d2c0e", bg: "#171207" }
    },
    rose: {
      light: { accent: "#a2415e", hover: "#87364f", soft: "#f9e7ed", hero: "#381522", bg: "#fbf5f7" },
      dark: { accent: "#f0a6bb", hover: "#f7bfd0", soft: "#4a2433", hero: "#492130", bg: "#190e13" }
    },
    slate: {
      light: { accent: "#4b6472", hover: "#3d5361", soft: "#dfe7eb", hero: "#1a2a33", bg: "#f4f6f7" },
      dark: { accent: "#a9c2cf", hover: "#c0d5df", soft: "#263a44", hero: "#233844", bg: "#0f1518" }
    }
  };
  const UI_PALETTE_IDS = Object.keys(UI_PALETTES);
  // "custom" is not a fixed palette: it derives every accent shade from the
  // color code the user picks in the color wheel / hex field.
  const CUSTOM_PALETTE_ID = "custom";
  const UI_PALETTE_OPTIONS = [...UI_PALETTE_IDS, CUSTOM_PALETTE_ID];
  // Refresh hooks for the color-wheel studios currently mounted on screen.
  const colorStudioSync = {};
  const COLOR_PRESETS = [
    "#27765b", "#0f766e", "#29628c", "#0284c7", "#6050b7", "#7c3aed",
    "#a2415e", "#be123c", "#ac4f30", "#ca8a04", "#4b6472", "#172b27"
  ];
  const UI_BACKGROUNDS = {
    paper: { light: "#faf8f3", dark: "#171410" },
    mist: { light: "#eef3f6", dark: "#0e151b" },
    sand: { light: "#f6efe3", dark: "#1a140d" },
    graphite: { light: "#f0f0f0", dark: "#111111" }
  };
  const UI_BACKGROUND_IDS = ["auto", ...Object.keys(UI_BACKGROUNDS), "custom"];

  function normalizeHexColor(value, fallback = "") {
    const raw = String(value || "").trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
    if (/^#[0-9a-f]{3}$/.test(raw)) return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
    return fallback;
  }

  function hexToRgb(hex) {
    const normalized = normalizeHexColor(hex, "#000000");
    return {
      r: parseInt(normalized.slice(1, 3), 16),
      g: parseInt(normalized.slice(3, 5), 16),
      b: parseInt(normalized.slice(5, 7), 16)
    };
  }

  function rgbToHex({ r, g, b }) {
    const channel = (value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0");
    return `#${channel(r)}${channel(g)}${channel(b)}`;
  }

  function mixHexColors(first, second, secondAmount) {
    const a = hexToRgb(first);
    const b = hexToRgb(second);
    const amount = Math.max(0, Math.min(1, Number(secondAmount) || 0));
    return rgbToHex({
      r: a.r + (b.r - a.r) * amount,
      g: a.g + (b.g - a.g) * amount,
      b: a.b + (b.b - a.b) * amount
    });
  }

  function relativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const linear = (value) => {
      const channel = value / 255;
      return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  }

  function isLightHex(hex) {
    // 0.179 relative luminance is the point where black and white text
    // have equal WCAG contrast; above it, dark text is more readable.
    return relativeLuminance(hex) > 0.179;
  }

  function contrastTextFor(hex) {
    return isLightHex(hex) ? "#17201c" : "#ffffff";
  }

  function hexToRgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, Number(alpha) || 0))})`;
  }

  // --- HSL helpers powering the circular color picker ---
  function hexToHsl(hex) {
    const { r, g, b } = hexToRgb(hex);
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const light = (max + min) / 2;
    const delta = max - min;
    let hue = 0;
    let sat = 0;
    if (delta !== 0) {
      sat = delta / (1 - Math.abs(2 * light - 1));
      if (max === rn) hue = ((gn - bn) / delta) % 6;
      else if (max === gn) hue = (bn - rn) / delta + 2;
      else hue = (rn - gn) / delta + 4;
      hue *= 60;
      if (hue < 0) hue += 360;
    }
    return { h: hue, s: Math.max(0, Math.min(1, sat)), l: Math.max(0, Math.min(1, light)) };
  }

  function hslToRgb(hue, sat, light) {
    const h = ((hue % 360) + 360) % 360;
    const s = Math.max(0, Math.min(1, Number(sat) || 0));
    const l = Math.max(0, Math.min(1, Number(light) || 0));
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let rgb;
    if (h < 60) rgb = [c, x, 0];
    else if (h < 120) rgb = [x, c, 0];
    else if (h < 180) rgb = [0, c, x];
    else if (h < 240) rgb = [0, x, c];
    else if (h < 300) rgb = [x, 0, c];
    else rgb = [c, 0, x];
    return {
      r: Math.round((rgb[0] + m) * 255),
      g: Math.round((rgb[1] + m) * 255),
      b: Math.round((rgb[2] + m) * 255)
    };
  }

  function hslToHex(hue, sat, light) {
    return rgbToHex(hslToRgb(hue, sat, light));
  }

  // Accepts "#abc", "abc", "#aabbcc", "aabbcc" and "rgb(12, 34, 56)" so users
  // can paste whichever color code they have at hand. Empty string = invalid.
  function parseColorCode(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (!raw) return "";
    const withHash = raw.startsWith("#") ? raw : `#${raw}`;
    const direct = normalizeHexColor(withHash, "");
    if (direct) return direct;
    const rgbMatch = raw.match(/^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/);
    if (rgbMatch) {
      const channels = rgbMatch.slice(1, 4).map((n) => Number(n));
      if (channels.every((n) => n >= 0 && n <= 255)) return rgbToHex({ r: channels[0], g: channels[1], b: channels[2] });
    }
    return "";
  }

  function getThemeMode() {
    const mode = Store.getSettings().theme;
    return ["light", "dark", "system"].includes(mode) ? mode : "light";
  }

  function getResolvedTheme() {
    const mode = getThemeMode();
    if (mode !== "system") return mode;
    try {
      return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch (_) {
      return "light";
    }
  }

  function getUiPaletteId() {
    const id = Store.getSettings().ui_palette;
    if (id === CUSTOM_PALETTE_ID) return CUSTOM_PALETTE_ID;
    return UI_PALETTES[id] ? id : "classic";
  }

  function isCustomPalette() {
    return getUiPaletteId() === CUSTOM_PALETTE_ID;
  }

  // The custom palette borrows the classic palette's hero/background defaults
  // and replaces only the accent family with colors derived from the picker.
  function getPaletteById(id) {
    return UI_PALETTES[id] || UI_PALETTES.classic;
  }

  function getCustomAccentColor() {
    return normalizeHexColor(Store.getSettings().ui_accent_color, "");
  }

  function getUiBackgroundId() {
    const id = Store.getSettings().ui_background;
    return UI_BACKGROUND_IDS.includes(id) ? id : "auto";
  }

  function getCustomBackgroundColor() {
    return normalizeHexColor(Store.getSettings().ui_background_color, "");
  }

  function getBiometricCredential() {
    const credential = Store.getSettings().app_biometric;
    if (!credential || typeof credential !== "object" || credential.version !== 1 || !credential.id || !credential.publicKey) return null;
    return credential;
  }

  function resolveUiBackground(palette, mode) {
    const backgroundId = getUiBackgroundId();
    if (backgroundId === "custom") return getCustomBackgroundColor() || palette[mode].bg;
    if (backgroundId !== "auto" && UI_BACKGROUNDS[backgroundId]) return UI_BACKGROUNDS[backgroundId][mode];
    // The custom palette tints its surfaces with the picked color so the whole
    // app — not just the buttons — reflects the chosen color code.
    if (isCustomPalette()) {
      const accent = getCustomAccentColor();
      if (accent) {
        return mode === "light"
          ? mixHexColors(accent, "#ffffff", 0.93)
          : mixHexColors(accent, "#0b100e", 0.9);
      }
    }
    return palette[mode].bg;
  }

  // A background tile used to preview only the page colour, and every light
  // option (#f7f6f2, #faf8f3, #eef3f6, #f6efe3, #f0f0f0) is a near-white, so
  // the tiles were indistinguishable circles. Each tile now previews the page
  // colour, the card surface derived from it and the current accent, and prints
  // the colour code — so the differences are visible at a glance.
  function backgroundSwatchColors(id, mode, palette) {
    const background = id === "auto"
      ? palette[mode].bg
      : id === "custom"
        ? getCustomBackgroundColor() || resolveUiBackground(palette, mode)
        : (UI_BACKGROUNDS[id] || {})[mode] || palette[mode].bg;
    const surfaceIsLight = isLightHex(background);
    return {
      bg: background,
      card: mixHexColors(background, "#ffffff", surfaceIsLight ? 0.72 : 0.07),
      line: getCustomAccentColor() || palette[surfaceIsLight ? "light" : "dark"].accent
    };
  }

  function getAppliedAccentColor() {
    const palette = getPaletteById(getUiPaletteId());
    const background = resolveUiBackground(palette, getResolvedTheme());
    const surfaceTheme = isLightHex(background) ? "light" : "dark";
    return getCustomAccentColor() || palette[surfaceTheme].accent;
  }
  let txDraft = null;
  let suppressTxDraftCapture = false;
  let pendingUndoDelete = null;
  let undoDeleteTimer = null;
  let undoExitTimer = null;

  function getDraftTtlMinutes() {
    const value = Number(Store.getSettings().draft_ttl_minutes);
    return DRAFT_TTL_OPTIONS.includes(value) ? value : 5;
  }

  function readTxFormData() {
    const amountEl = document.getElementById("fAmount");
    const titleEl = document.getElementById("fTitle");
    if (!amountEl || !titleEl || !document.getElementById("btnSubmitTx")) return null;
    const rawAmount = toEnglishDigits(amountEl.value).replace(/,/g, "").trim();
    const amount = parseFloat(rawAmount);
    return {
      tx_type: modalState.tx_type,
      title: titleEl.value,
      amount_toman: !isNaN(amount) && amount > 0 ? amount : 0,
      category: document.getElementById("fCategory")?.value || "",
      account: document.getElementById("fAccount")?.value || "",
      merchant: document.getElementById("fMerchant")?.value || "",
      date: document.getElementById("fDate")?.value || "",
      necessity: document.getElementById("fNecessity")?.value || "essential",
      tags: document.getElementById("fTags")?.value || "",
      notes: document.getElementById("fNotes")?.value || ""
    };
  }

  function hasTxDraftContent(data) {
    return Boolean(
      data &&
      (Number(data.amount_toman) > 0 ||
        [data.title, data.merchant, data.tags, data.notes].some((value) => String(value || "").trim()))
    );
  }

  function storeTxDraft(data) {
    if (!data || modalState.editingId) return null;
    if (getDraftTtlMinutes() === 0 || !hasTxDraftContent(data)) {
      txDraft = null;
      return null;
    }
    txDraft = { savedAt: Date.now(), data: { ...data, tx_type: modalState.tx_type } };
    return txDraft;
  }

  function captureTxDraftFromForm() {
    if (suppressTxDraftCapture || modalState.editingId) return null;
    const data = readTxFormData();
    return data ? storeTxDraft(data) : null;
  }

  function getValidTxDraft() {
    if (!txDraft) return null;
    const ttlMs = getDraftTtlMinutes() * 60000;
    if (ttlMs <= 0 || Date.now() - txDraft.savedAt >= ttlMs) {
      txDraft = null;
      return null;
    }
    return txDraft;
  }

  function clearTxDraft() {
    txDraft = null;
  }

  function cloneUndoSnapshot(value) {
    return value ? JSON.parse(JSON.stringify(value)) : null;
  }

  function getLang() {
    return Store.getSettings().language || "fa";
  }

  function getTheme() {
    return getResolvedTheme();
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
  const DOCK_PARENT = {
    week: "dashboard",
    chart: "dashboard",
    cms: "more",
    converter: "more",
    cards: "more",
    reports: "more",
    backup: "more",
    settings: "more",
    security: "more",
    terms: "more"
  };

  function lockIconSvg() {
    return '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 1 1 6 0v3H9zm3 3a1.8 1.8 0 0 1 1 3.3V19h-2v-2.7A1.8 1.8 0 0 1 12 13z"/></svg>';
  }

  function pageHeadHtml({ title, sub = "", backTo = null, actionHtml = "", lang, titleId = "" }) {
    return `
      <div class="page-head">
        <div class="page-title-wrap">
          <h2 class="page-title"${titleId ? ` id="${titleId}"` : ""}>${title}</h2>
          ${sub ? `<div class="page-sub">${sub}</div>` : ""}
        </div>
        ${backTo ? `<button type="button" class="icon-btn" data-go-tab="${backTo}" aria-label="${tr("btn_back", lang)}">${lang === "fa" ? "›" : "‹"}</button>` : ""}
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

  // --- Notices: the toast and the inline warnings both get a ✕ -------------
  // A message that only fades away on its own is a message the user cannot get
  // rid of: on a phone it sits over the exact row they are trying to read, and
  // it lingers with error text after they already fixed the field. So every
  // notice carries the same close (×) glyph the text fields use, and pressing
  // it takes the notice off screen immediately.
  function noticeCloseHtml(label) {
    return `<button type="button" class="notice-close" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${clearGlyph()}</button>`;
  }

  // One module-level listener for every inline warning on the page, so a notice
  // that some other renderer dropped in is closable without wiring it up there.
  function closeNotice(node) {
    if (!node) return;
    node.classList.add("is-closing");
    // Hide immediately for the reader; the fade is only cosmetic, and a re-render
    // later will not resurrect it because the notice stays hidden.
    const finish = () => {
      node.hidden = true;
      node.classList.remove("is-closing");
    };
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) finish();
    else setTimeout(finish, 140);
  }

  function bindNoticeCloses(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll("[data-notice]").forEach((node) => {
      if (node.dataset.noticeReady === "1") return;
      node.dataset.noticeReady = "1";
      // A notice that has text to show gets its own ✕ button when it was not
      // built with one (the markup of older renderers).
      if (!node.querySelector(".notice-close") && node.classList.contains("notice-inline")) {
        node.insertAdjacentHTML("beforeend", noticeCloseHtml(tr("btn_close", getLang())));
      }
      node.addEventListener("click", (event) => {
        const close = event.target && event.target.closest ? event.target.closest(".notice-close") : null;
        if (!close) return;
        event.preventDefault();
        event.stopPropagation();
        closeNotice(node);
      });
      node.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeNotice(node);
      });
    });
  }

  function showToast(msg) {
    const el = document.getElementById("iosToast");
    if (!el) return;
    const text = document.getElementById("iosToastText");
    if (text) text.textContent = msg;
    else el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("show"), 4200);
  }

  function hideToast() {
    const el = document.getElementById("iosToast");
    if (!el) return;
    clearTimeout(el._timer);
    el.classList.remove("show");
  }

  function hideUndoDelete() {
    if (undoDeleteTimer) clearTimeout(undoDeleteTimer);
    undoDeleteTimer = null;
    pendingUndoDelete = null;
    const banner = document.getElementById("undoBanner");
    const undoBtn = document.getElementById("btnUndoDelete");
    if (undoBtn) undoBtn.onclick = null;
    if (!banner || banner.hidden) return;
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      banner.classList.remove("show", "leaving");
      banner.hidden = true;
      return;
    }
    // Glide up and out of the phone, then take it out of the layout.
    banner.classList.remove("show");
    banner.classList.add("leaving");
    clearTimeout(undoExitTimer);
    undoExitTimer = setTimeout(() => {
      banner.classList.remove("leaving");
      banner.hidden = true;
    }, 520);
  }

  function showUndoDelete(restore, lang) {
    const banner = document.getElementById("undoBanner");
    const text = document.getElementById("undoBannerText");
    const undoBtn = document.getElementById("btnUndoDelete");
    const closeBtn = document.getElementById("btnDismissUndo");
    const bar = document.getElementById("undoProgressBar");
    if (!banner || !text || !undoBtn || !closeBtn || !bar) {
      showToast(tr("toast_deleted", lang));
      return;
    }
    if (undoDeleteTimer) clearTimeout(undoDeleteTimer);
    pendingUndoDelete = { restore };
    text.textContent = tr("toast_deleted", lang);
    undoBtn.textContent = tr("btn_undo", lang);
    closeBtn.setAttribute("aria-label", tr("btn_close", lang));
    clearTimeout(undoExitTimer);
    banner.hidden = false;
    banner.classList.remove("show", "leaving");
    bar.style.transition = "none";
    bar.style.width = "100%";
    void banner.offsetWidth;
    banner.classList.add("show");
    bar.style.transition = "width 3000ms linear";
    bar.style.width = "0%";
    undoBtn.onclick = async () => {
      const pending = pendingUndoDelete;
      hideUndoDelete();
      if (!pending || typeof pending.restore !== "function") return;
      pending.restore();
      try { await Store.flush(); } catch (_) {}
      showToast(tr("toast_restored", lang));
      renderCurrentTab();
    };
    closeBtn.onclick = hideUndoDelete;
    undoDeleteTimer = setTimeout(hideUndoDelete, 3000);
  }

  function setButtonLoading(button, loading) {
    if (!button) return;
    button.disabled = Boolean(loading);
    button.classList.toggle("is-loading", Boolean(loading));
    if (loading) button.setAttribute("aria-busy", "true");
    else button.removeAttribute("aria-busy");
  }

  function markFieldError(element) {
    if (!element) return;
    element.setAttribute("aria-invalid", "true");
    const clear = () => element.removeAttribute("aria-invalid");
    element.addEventListener("input", clear, { once: true });
    element.addEventListener("change", clear, { once: true });
  }

  function editIconSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19.8 7.7l-3.5-3.5L4 16.5zM21 6.5a1 1 0 0 0 0-1.4l-2.1-2.1a1 1 0 0 0-1.4 0l-1.7 1.7 3.5 3.5L21 6.5z"/></svg>';
  }

  function deleteIconSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8l1 2h4v2H3V5h4l1-2zm-2 6h12l-1 12H7L6 9zm3 2v8h2v-8H9zm4 0v8h2v-8h-2z"/></svg>';
  }

  function showSmsSuccess() {
    const overlay = document.createElement("div");
    overlay.className = "sms-success-overlay";
    overlay.innerHTML = '<div class="sms-success-check"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34"/><path d="M23 41l12 12 23-27"/></svg></div>';
    document.body.appendChild(overlay);
    setTimeout(() => overlay.classList.add("visible"), 20);
    setTimeout(() => { overlay.classList.remove("visible"); setTimeout(() => overlay.remove(), 350); }, 1500);
  }

  function formatCardNumber(value) {
    return String(value || "").replace(/\D/g, "").replace(/(.{4})/g, "$1-").replace(/-$/, "");
  }

  // Live thousand separators (1,234,567) while typing an amount.
  // Reformats the field in place — normalizing Persian/Arabic digits —
  // while keeping the caret after the same digit it was after.
  function formatAmountTyping(input) {
    if (!input) return;
    const raw = toEnglishDigits(input.value);
    const caret = input.selectionStart;
    const keptBefore = caret === null || caret === undefined
      ? null
      : (raw.slice(0, caret).match(/[\d.]/g) || []).length;
    const cleaned = raw.replace(/[^\d.]/g, "");
    const dot = cleaned.indexOf(".");
    let intPart = dot === -1 ? cleaned : cleaned.slice(0, dot);
    const fracPart = dot === -1 ? null : cleaned.slice(dot + 1).replace(/\./g, "");
    intPart = intPart.replace(/^0+(?=\d)/, "");
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const formatted = fracPart === null ? grouped : `${grouped}.${fracPart}`;
    if (input.value === formatted) return;
    input.value = formatted;
    if (keptBefore !== null && document.activeElement === input) {
      let pos = formatted.length;
      if (keptBefore === 0) {
        pos = 0;
      } else {
        let seen = 0;
        for (let i = 0; i < formatted.length; i++) {
          if (/[\d.]/.test(formatted[i])) {
            seen++;
            if (seen >= keptBefore) { pos = i + 1; break; }
          }
        }
      }
      try { input.setSelectionRange(pos, pos); } catch (_) {}
    }
  }

  // --- One-tap clear (×) for every text field -------------------------------
  // Each text field is wrapped in a `.clearable-field` span that hosts a small
  // round × button. The button is positioned with logical (inline-start/end)
  // properties, and the wrapper copies the field's own `dir`, so the × always
  // sits at the end of the text: on the left in a Persian (RTL) field, on the
  // right in an English (LTR) field, and on the right for values that are
  // explicitly LTR (card number, IBAN, colour code) even inside the RTL layout.
  const CLEARABLE_FIELDS = "input.ios-input, textarea.ios-textarea";
  const CLEAR_SKIP_TYPES = ["password", "hidden", "checkbox", "radio", "file", "range", "color", "submit", "reset", "button", "image"];

  function clearGlyph() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5"/><path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6"/></svg>';
  }

  function installFieldClearButtons(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const fields = Array.from(scope.querySelectorAll(CLEARABLE_FIELDS)).filter(
      (field) => field && !field.closest(".clearable-field")
    );
    fields.forEach((field) => {
      if (field.dataset.clearReady === "1") return;
      if (field.hasAttribute("data-no-clear")) return;
      if (field.disabled || field.readOnly) return;
      const type = String(field.getAttribute("type") || "text").toLowerCase();
      if (CLEAR_SKIP_TYPES.includes(type)) return;
      const parent = field.parentNode;
      if (!parent) return;

      const isMultiline = field.tagName === "TEXTAREA";
      const wrap = document.createElement("span");
      wrap.className = `clearable-field${isMultiline ? " is-multiline" : ""}`;
      // The × sits at the end of the text, so the wrapper follows the field's own
      // writing direction: dir="ltr" (card numbers, IBAN, hex colours) puts it on
      // the right even in the Persian RTL layout, everything else inherits.
      let fieldDir = String(field.getAttribute("dir") || "").toLowerCase();
      if (fieldDir !== "ltr" && fieldDir !== "rtl") {
        try {
          const computedDir = window.getComputedStyle(field).direction;
          if (computedDir === "ltr" || computedDir === "rtl") fieldDir = computedDir;
        } catch (_) {}
      }
      if (fieldDir === "ltr" || fieldDir === "rtl") wrap.setAttribute("dir", fieldDir);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "field-clear-btn";
      btn.tabIndex = -1;
      btn.setAttribute("aria-label", tr("field_clear", getLang()));
      btn.title = tr("field_clear", getLang());
      btn.innerHTML = clearGlyph();

      // Moving a field in the DOM blurs it, so remember the caret and put it
      // back: a sheet that focuses a field on open must keep that focus.
      const focused = document.activeElement === field;
      const caretStart = focused ? field.selectionStart : null;
      const caretEnd = focused ? field.selectionEnd : null;
      parent.insertBefore(wrap, field);
      wrap.appendChild(field);
      wrap.appendChild(btn);
      field.dataset.clearReady = "1";
      if (focused) {
        try { field.focus({ preventScroll: true }); } catch (_) { try { field.focus(); } catch (_) {} }
        if (caretStart !== null && caretEnd !== null) {
          try { field.setSelectionRange(caretStart, caretEnd); } catch (_) {}
        }
      }

      const sync = () => {
        const filled = String(field.value || "").length > 0;
        wrap.classList.toggle("is-filled", filled);
        btn.tabIndex = filled ? 0 : -1;
      };
      field.addEventListener("input", sync);
      field.addEventListener("change", sync);

      // Pressing the × must not take the caret (or the iOS keyboard) away from
      // the field. The press itself is swallowed and clears the box, so it works
      // even where a click would be suppressed; the click handler covers
      // keyboard activation and browsers without pointer events. Whichever runs
      // second finds an empty box and does nothing.
      const clearField = () => {
        if (field.value === "") return;
        field.value = "";
        // The same events a real edit fires, so the words preview, the draft and
        // any validation clear along with the text.
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
        sync();
        try { field.focus({ preventScroll: true }); } catch (_) { try { field.focus(); } catch (_) {} }
      };
      btn.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        clearField();
      });
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        clearField();
      });

      sync();
    });
  }

  // Panels and sheets are re-rendered as HTML strings, so new fields are picked
  // up as they appear instead of every renderer having to remember to call this.
  function watchFieldClearButtons() {
    installFieldClearButtons(document);
    bindNoticeCloses(document);
    if (typeof MutationObserver !== "function") return;
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      const run = () => {
        queued = false;
        installFieldClearButtons(document);
        bindNoticeCloses(document);
      };
      // A zero-delay timer coalesces every mutation of one render into a single
      // scan, and is cancelled cleanly when the page is torn down.
      setTimeout(run, 0);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // --- Shared amount entry --------------------------------------------------
  // Every form that asks for a Toman amount (transaction, goal, goal entry) is
  // built from these pieces, so the additive shortcuts, the zero multipliers
  // and the words preview stay exactly the same everywhere.
  const AMOUNT_ADDERS = {
    standard: [
      { value: 1000, labelKey: "add_k" },
      { value: 1000000, labelKey: "add_m" },
      { value: 100000, text: "+100k" },
      { value: 500000, text: "+500k" },
      { value: 1000000, text: "+1M" }
    ],
    micro: [
      { value: 5000, labelKey: "micro_add_5k" },
      { value: 10000, labelKey: "micro_add_10k" },
      { value: 20000, labelKey: "micro_add_20k" },
      { value: 50000, labelKey: "micro_add_50k" }
    ]
  };

  const AMOUNT_MULTIPLIERS = [
    { factor: 1000, labelKey: "amount_x1000", hintKey: "amount_x1000_hint" },
    { factor: 1000000, labelKey: "amount_x1000000", hintKey: "amount_x1000000_hint" }
  ];

  function amountEntryHtml(opts) {
    const lang = opts.lang || getLang();
    const adders = AMOUNT_ADDERS[opts.adders === "micro" ? "micro" : "standard"];
    const numeric = Number(opts.value);
    const hasValue = opts.value !== "" && opts.value !== null && opts.value !== undefined && !isNaN(numeric) && numeric > 0;
    return `
      <div class="form-group amount-field">
        <div class="amount-entry">
          <label class="form-label" for="${opts.id}">${tr(opts.labelKey || "lbl_amount", lang)}</label>
          <input
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            enterkeyhint="done"
            aria-describedby="${opts.wordsId}"
            class="ios-input nazanin-num"
            id="${opts.id}"
            placeholder="${tr("ph_amount", lang)}"
            value="${hasValue ? numeric.toLocaleString("en-US") : ""}"
          />
          <div class="words-preview" id="${opts.wordsId}">${hasValue ? tomanToWords(numeric, lang) : ""}</div>
        </div>
        <div class="chip-row">
          ${adders
            .map(
              (adder) =>
                `<button type="button" class="chip-btn" data-amount-add="${opts.id}" data-amount-value="${adder.value}">${
                  adder.labelKey ? tr(adder.labelKey, lang) : adder.text
                }</button>`
            )
            .join("\n          ")}
        </div>
        <div class="chip-row chip-row-zeros" aria-label="${tr("amount_zeros_aria", lang)}">
          ${AMOUNT_MULTIPLIERS.map(
            (mul) =>
              `<button type="button" class="chip-btn" data-amount-multiply="${opts.id}" data-amount-factor="${mul.factor}" title="${tr(mul.hintKey, lang)}">${tr(mul.labelKey, lang)}</button>`
          ).join("\n          ")}
        </div>
      </div>`;
  }

  // Wires one amount box: typing reformats with thousand separators and updates
  // the words, the additive chips add to whatever is already there, and the
  // multiplier chips append three or six zeros.
  function bindAmountEntry(sheet, opts) {
    const lang = opts.lang || getLang();
    const input = document.getElementById(opts.id);
    if (!input) return null;
    const wordsEl = opts.wordsId ? document.getElementById(opts.wordsId) : null;
    const readAmount = () => {
      const value = parseFloat(toEnglishDigits(input.value).replace(/,/g, "").trim());
      return !isNaN(value) && value > 0 ? value : 0;
    };
    const paintWords = () => {
      const value = readAmount();
      if (wordsEl) wordsEl.textContent = value > 0 ? tomanToWords(value, lang) : "";
    };
    const applyAmount = (next, refocus) => {
      const rounded = Math.max(0, Math.round(next));
      input.value = rounded > 0 ? rounded.toLocaleString("en-US") : "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      paintWords();
      if (refocus) {
        try { input.focus(); } catch (_) {}
      }
    };

    input.addEventListener("input", () => {
      formatAmountTyping(input);
      paintWords();
    });

    const scope = sheet && sheet.querySelectorAll ? sheet : document;
    scope.querySelectorAll(`[data-amount-add="${opts.id}"]`).forEach((btn) => {
      btn.addEventListener("click", () => {
        applyAmount(readAmount() + Number(btn.getAttribute("data-amount-value")), false);
      });
    });
    scope.querySelectorAll(`[data-amount-multiply="${opts.id}"]`).forEach((btn) => {
      btn.addEventListener("click", () => {
        applyAmount(readAmount() * Number(btn.getAttribute("data-amount-factor")), true);
      });
    });

    paintWords();
    return { input, wordsEl, readAmount, applyAmount, paintWords };
  }

  // --- Bank SMS templates ---------------------------------------------------
  // Every bank phrases its messages differently, so parsing is a list of
  // templates. Each one recognises a shape and pulls the same handful of facts
  // out of it: direction, amount, account, balance and date/time. A new bank is
  // one more entry in SMS_TEMPLATES - no other code has to change.
  const SMS_MONEY = "([0-9][0-9,]*)";
  const SMS_TYPE_RE = /(برداشت|واریز|وایز)/;

  function pad2(value) {
    return String(Math.max(0, Number(value) || 0)).padStart(2, "0");
  }

  function smsNumber(value) {
    return Number(String(value || "").replace(/[,\s]/g, "")) || 0;
  }

  // Unifies the letters and separators banks mix up (Arabic yeh/kaf, Persian
  // digits, Arabic thousands separators, ZWNJ).
  function normalizeSmsText(raw) {
    return toEnglishDigits(String(raw || ""))
      .replace(/[٬،]/g, ",")
      .replace(/[يى]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[ۀة]/g, "ه")
      .replace(/[\u200c\u200e\u200f\u200b]/g, " ")
      .replace(/\r/g, "")
      .replace(/[ \t]+/g, " ")
      .trim();
  }

  function jalaliIso(jy, jm, jd) {
    if (!(jy >= 1300 && jy <= 1550 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= 31)) return "";
    const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
    return `${gy}-${pad2(gm)}-${pad2(gd)}`;
  }

  function gregorianIso(gy, gm, gd) {
    if (!(gy >= 1900 && gy <= 2200 && gm >= 1 && gm <= 12 && gd >= 1 && gd <= 31)) return "";
    return `${gy}-${pad2(gm)}-${pad2(gd)}`;
  }

  function todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function currentJalaliYear() {
    const now = new Date();
    const [jy] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return jy;
  }

  // Bank dates are ambiguous (05/07/22 could be Jalali year-first, Jalali
  // year-last, or Gregorian), so every reading becomes a candidate and the
  // latest one that is not in the future wins - that is what a pasted message
  // almost always means.
  function pickSmsIso(candidates) {
    const today = todayIso();
    const valid = [...new Set(candidates.filter(Boolean))].sort();
    if (!valid.length) return "";
    const past = valid.filter((iso) => iso <= today);
    return past.length ? past[past.length - 1] : valid[valid.length - 1];
  }

  // Pulls a date and a time out of the message, whatever shape the bank uses.
  function parseSmsDate(text) {
    const timeMatch = text.match(/(?:^|[^0-9])([0-9]{1,2}):([0-9]{2})(?:[^0-9]|$)/);
    const time = timeMatch ? `${pad2(timeMatch[1])}:${timeMatch[2]}` : "";
    const found = { iso_date: "", time };

    // Full date with a four-digit year: 1405.07.25, 1405/07/25 or 2026-10-17.
    const full = text.match(/([0-9]{4})[./-]([0-9]{1,2})[./-]([0-9]{1,2})/);
    if (full) {
      const year = Number(full[1]);
      const iso =
        year >= 1300 && year <= 1550
          ? jalaliIso(year, Number(full[2]), Number(full[3]))
          : gregorianIso(year, Number(full[2]), Number(full[3]));
      if (iso) return { iso_date: iso, time };
    }

    // Three short numbers: 05/07/22 - try both orientations in both calendars.
    const short = text.match(/(?:^|[^0-9])([0-9]{1,2})[./-]([0-9]{1,2})[./-]([0-9]{2})(?![0-9])/);
    if (short) {
      const [a, b, c] = [Number(short[1]), Number(short[2]), Number(short[3])];
      const iso = pickSmsIso([
        jalaliIso(1400 + a, b, c),
        jalaliIso(1400 + c, b, a),
        gregorianIso(2000 + a, b, c),
        gregorianIso(2000 + c, b, a)
      ]);
      if (iso) return { iso_date: iso, time };
    }

    // Compact month/day with no year: 1104-14:40.
    const compact = text.match(/(?:^|[^0-9])([0-9]{2})([0-9]{2})[-\s]+[0-9]{1,2}:[0-9]{2}(?![0-9])/);
    if (compact) {
      const [a, b] = [Number(compact[1]), Number(compact[2])];
      const year = currentJalaliYear();
      const iso = pickSmsIso([
        jalaliIso(year, a, b),
        jalaliIso(year - 1, a, b),
        jalaliIso(year, b, a),
        jalaliIso(year - 1, b, a)
      ]);
      if (iso) return { iso_date: iso, time };
    }

    return found;
  }

  // Direction of the money movement for the templates that spell it out.
  function smsKind(text) {
    if (/(برداشت|پرید|کسر شد|بدهکار)/.test(text)) return "expense";
    if (/(واریز|افزایش|بستانکار)/.test(text)) return "income";
    return "";
  }

  // Amount of the transaction (never the balance line).
  function smsFirstMoney(text, lines) {
    const usable = lines.filter((line) => !/(موجودی|مانده)/.test(line));
    // 1. It normally follows the direction word: "برداشت:1,460,000-".
    for (const line of usable) {
      const match = line.match(/(?:برداشت|واریز|وایز)[：:\s.]*([0-9][0-9,]*)/);
      if (match) return smsNumber(match[1]);
    }
    // 2. Otherwise the first amount that names a currency.
    for (const line of usable) {
      const match = line.match(SMS_MONEY);
      if (match && /ریال|تومان|﷼/.test(line)) return smsNumber(match[1]);
    }
    // 3. Otherwise the first number that is not the account row.
    for (const line of usable) {
      if (/^حساب/.test(line)) continue;
      const match = line.match(SMS_MONEY);
      if (match) return smsNumber(match[1]);
    }
    return 0;
  }

  function smsBalance(text, lines) {
    const line = lines.find((item) => /(موجودی|مانده)/.test(item));
    const match = line ? line.match(SMS_MONEY) : null;
    return match ? smsNumber(match[1]) : 0;
  }

  // Amount that follows a keyword such as "برداشت" or "حساب" on the same line.
  function smsValueAfter(text, keywords, pattern = SMS_MONEY) {
    const line = String(text || "")
      .split("\n")
      .map((item) => item.trim())
      .find((item) => keywords.test(item));
    if (!line) return "";
    const match = line.match(new RegExp(`(?:${keywords.source})[：:\\s.]*${pattern}`));
    return match ? match[match.length - 1] : "";
  }

  const SMS_TEMPLATES = [
    {
      // "بلو" (Bloom): a greeting line names the account holder, the amount sits
      // inside a sentence and the balance is a separate line.
      id: "bloom",
      labelFa: "بلو",
      detect: (text) => /(^|\n)\s*بلو\s*($|\n)/.test(text) || /از حساب شما/.test(text),
      parse: (text, lines) => {
        // "علی عزیز، ...": the word before عزیز on the same line is the account
        // holder - unless the bank used a generic salutation.
        const holderLine = lines.find((line) => /عزیز/.test(line)) || "";
        const holder = holderLine.match(/([\u0600-\u06FF][\u0600-\u06FF\s]{0,30}?)\s*عزیز/);
        const generic = /^(مشتری|کاربر|همکار|کاربر گرامی|مشتری گرامی)$/;
        const holderName = holder ? holder[1].trim() : "";
        return {
          kind: smsKind(text),
          amount_rial: smsFirstMoney(text, lines),
          balance_rial: smsBalance(text, lines),
          account_number: "",
          account_name: generic.test(holderName) ? "" : holderName,
          bank_name: "بلو"
        };
      }
    },
    {
      // "بانک ملی ایران": amount carries a trailing minus, dates arrive as
      // month+day with the time (1104-14:40).
      id: "melli",
      labelFa: "بانک ملی ایران",
      detect: (text) => /بانک ملی/.test(text),
      parse: (text, lines) => ({
        kind: smsKind(text),
        amount_rial: smsFirstMoney(text, lines),
        balance_rial: smsBalance(text, lines),
        account_number: String(smsValueAfter(text, /حساب/, "([0-9]{4,})")).trim(),
        account_name: "",
        bank_name: "بانک ملی ایران"
      })
    },
    {
      // Account number only - no bank name, no holder. The card keeps a blank
      // bank so the user can fill in the real bank later.
      id: "numbered",
      labelFa: "",
      detect: (text, lines) =>
        lines.some((line) => /^حساب[：:\s]*[0-9]{4,}/.test(line)) &&
        lines.some((line) => /^(برداشت|واریز)[：:\s]*[0-9]/.test(line)) &&
        /(مانده|موجودی)/.test(text),
      parse: (text, lines) => ({
        kind: smsKind(text),
        amount_rial: smsFirstMoney(text, lines),
        balance_rial: smsBalance(text, lines),
        account_number: String(smsValueAfter(text, /حساب/, "([0-9]{4,})")).trim(),
        account_name: "",
        bank_name: ""
      })
    },
    {
      // The original five-line shape kept as the fallback for other banks.
      id: "generic",
      labelFa: "",
      detect: () => true,
      parse: (text, lines) => {
        if (lines.length < 4) return null;
        const first = lines[1] || "";
        const money = first.match(/(واریز\s*به|وایز\s*به|واریز|برداشت\s*از|برداشت)[：:\s]*([0-9,]+)/i);
        const account = first.match(/(?:واریز\s*به|وایز\s*به|واریز|برداشت\s*از|برداشت)[：:\s]*([0-9]+)/i);
        const amountLine = lines.find((line) => /مبلغ/.test(line));
        const amountMatch = (amountLine || lines[2] || "").match(SMS_MONEY);
        const balanceMatch = (lines.find((line) => /(موجودی|مانده)/.test(line)) || lines[4] || "").match(SMS_MONEY);
        if (!money || !account || !amountMatch || !balanceMatch) return null;
        return {
          kind: /واریز|وایز/i.test(money[1]) ? "income" : "expense",
          amount_rial: smsNumber(amountMatch[1]),
          balance_rial: smsNumber(balanceMatch[1]),
          account_number: account[1],
          account_name: "",
          bank_name: ""
        };
      }
    }
  ];

  function parseBankSms(raw) {
    const text = normalizeSmsText(raw);
    const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) throw new Error("sms_invalid");
    const template = SMS_TEMPLATES.find((item) => item.detect(text, lines));
    const parts = template ? template.parse(text, lines) : null;
    if (!parts) throw new Error("sms_invalid");
    const date = parseSmsDate(text);
    const amount = Number(parts.amount_rial) || 0;
    const kind = parts.kind || smsKind(text);
    if (!amount || !date.iso_date || !kind) throw new Error("sms_invalid");
    return {
      template: template.id,
      kind: kind === "income" ? "income" : "expense",
      account_number: String(parts.account_number || "").trim(),
      account_name: String(parts.account_name || "").trim(),
      bank_name: String(parts.bank_name || "").trim(),
      amount_rial: amount,
      amount_toman: Math.round(amount / 10),
      iso_date: date.iso_date,
      time: date.time || "",
      balance_rial: Number(parts.balance_rial) || 0
    };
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
    const textSecondary = mixHexColors(background, inkTarget, lightSurface ? 0.68 : 0.68);
    const textMuted = mixHexColors(background, inkTarget, lightSurface ? 0.56 : 0.56);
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
    setVar("--device-frame", textPrimary);
    setVar("--shadow-card", `0 8px 30px ${hexToRgba(textPrimary, lightSurface ? 0.07 : 0.2)}`);
    document.documentElement.style.colorScheme = theme;
    const fontChoice = settings.font_choice || "vazir_nazanin";
    const isFrame = settings.iphone_frame !== false;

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

    if (isFrame) {
      document.body.classList.add("iphone-frame-mode");
    } else {
      document.body.classList.remove("iphone-frame-mode");
    }

    document.getElementById("appTitle").textContent = tr("app_title", lang);
    document.getElementById("appSubtitle").textContent = tr("app_subtitle", lang);
    const brandMark = document.getElementById("brandMark");
    if (brandMark) brandMark.textContent = lang === "fa" ? "ح" : "A";
    document.getElementById("btnLangToggle").textContent = lang === "fa" ? "EN" : "فارسی";
    document.getElementById("btnThemeToggle").textContent = theme === "dark" ? "☀" : "☾";

    const btnMask = document.getElementById("btnMaskToggle");
    if (btnMask) {
      const masked = settings.mask_amounts === true;
      btnMask.textContent = masked ? "⊙" : "◉";
      btnMask.setAttribute("aria-pressed", String(masked));
      btnMask.title = tr("mask_amounts", lang);
    }

    const btnFrame = document.getElementById("btnFrameToggle");
    if (btnFrame) {
      btnFrame.textContent = isFrame
        ? tr("frame_toggle_full", lang)
        : tr("frame_toggle_iphone", lang);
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
    const activeDockTab = DOCK_PARENT[currentTab] || currentTab;
    document.querySelectorAll(".tab-item[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === activeDockTab);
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

  // Pages that are nested one level deeper than a dock tab: Security sits under
  // Settings, the category breakdown under Home.
  const TAB_PARENTS = { security: "settings", chart: "dashboard", week: "dashboard" };

  function isSubPage(tabName) {
    return MORE_SUBPAGES.has(tabName) || Boolean(TAB_PARENTS[tabName]);
  }

  function parentTabFor(tabName) {
    return TAB_PARENTS[tabName] || "more";
  }

  // Id of the pending "the browser never told us we went back" timer.
  let backFallbackTimer = 0;

  function goBackToMore() {
    if (!isSubPage(currentTab)) return;
    const parent = parentTabFor(currentTab);
    const state = window.history && window.history.state;
    if (state && state.accountingAssistantApp && state.tab === currentTab && state.parent === "more" && window.history.length > 1) {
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
    if (tabName === "more" && MORE_SUBPAGES.has(currentTab)) {
      goBackToMore();
      return;
    }
    if (currentTab === "more" && MORE_SUBPAGES.has(tabName)) {
      try {
        const previous = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
        window.history.pushState({ ...previous, accountingAssistantApp: true, tab: tabName, parent: "more" }, "", window.location.href);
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
      } else if (isSubPage(currentTab)) {
        switchTab(parentTabFor(currentTab), { fromHistory: true });
      }
    });
  }

  function installSwipeBack() {
    let start = null;
    document.addEventListener("touchstart", (event) => {
      start = null;
      if (!isSubPage(currentTab) || event.touches.length !== 1) return;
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
          if (currentTab === fromTab) goBackToMore();
        }, 160);
      }
    }, { passive: true });
    document.addEventListener("touchcancel", () => { start = null; }, { passive: true });
  }

  function renderCurrentTab() {
    const container = document.getElementById("iosContent");
    if (!container) return;

    if (currentTab === "dashboard") {
      renderDashboard(container);
    } else if (currentTab === "chart") {
      renderCategoryChart(container);
    } else if (currentTab === "week") {
      renderWeeklyOverview(container);
    } else if (currentTab === "transactions") {
      renderTransactions(container);
    } else if (currentTab === "goals") {
      renderGoals(container);
    } else if (currentTab === "more") {
      renderMore(container);
    } else if (currentTab === "cms") {
      renderCms(container);
    } else if (currentTab === "converter") {
      renderConverter(container);
    } else if (currentTab === "cards") {
      renderCards(container);
    } else if (currentTab === "reports") {
      renderReports(container);
    } else if (currentTab === "backup") {
      renderBackup(container);
    } else if (currentTab === "settings") {
      renderSettings(container);
    } else if (currentTab === "security") {
      renderSecurity(container);
    } else if (currentTab === "terms") {
      renderTerms(container);
    } else if (currentTab === "guide") {
      renderGuide(container);
    } else if (currentTab === "feedback") {
      renderFeedback(container);
    } else if (currentTab === "profile") {
      renderProfileSettings(container);
    }
  }

  // --- SVG Donut Helper ---
  // drawDonut() renders one ring; callers decide what the slices mean. Slices
  // carry data-donut-index so the detail page can light them up on hover/tap.
  const DONUT_GEOMETRY = { size: 240, center: 120, radius: 92, thickness: 30 };

  function drawDonut(entries, options = {}) {
    const { center = DONUT_GEOMETRY.center, radius = DONUT_GEOMETRY.radius, thickness = DONUT_GEOMETRY.thickness, sliceClass = "" } = options;
    const circumference = 2 * Math.PI * radius;
    const total = entries.reduce((acc, entry) => acc + (Number(entry.value) || 0), 0);
    if (total <= 0) return "";
    let offset = 0;
    return entries
      .map((entry, index) => {
        const value = Number(entry.value) || 0;
        if (value <= 0) return "";
        const dash = (value / total) * circumference;
        // A hairline gap keeps neighbouring slices readable at small sizes.
        const gap = entries.length > 1 ? Math.min(1.5, dash * 0.08) : 0;
        const circle = `<circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="${entry.color}" stroke-width="${thickness}" stroke-dasharray="${Math.max(dash - gap, 0.5)} ${circumference}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${center} ${center})" ${sliceClass ? `class="${sliceClass}"` : ""} data-donut-index="${index}"><title>${escapeHtml(entry.label)}</title></circle>`;
        offset += dash;
        return circle;
      })
      .join("");
  }

  function buildDonutSvg(byCategory, lang, options = {}) {
    const entries = Object.entries(byCategory)
      .map(([catId, value]) => {
        const meta = getCategoryMeta(catId);
        return { id: catId, value: Number(value) || 0, color: meta.color, icon: meta.icon, label: meta[lang] || meta.fa };
      })
      .sort((a, b) => b.value - a.value);
    const total = entries.reduce((acc, entry) => acc + entry.value, 0);
    if (total <= 0) {
      return `<div style="color:var(--text-secondary);font-size:13px;padding:12px 0;">${tr("empty_tx", lang)}</div>`;
    }
    // The compact home card keeps the short legend; the detail page passes
    // `full` to list every category with its share, amount and transaction count.
    const legendCount = options.full ? entries.length : 6;
    const counts = options.counts || {};
    const withCounts = Boolean(options.counts);
    const legendRows = entries
      .slice(0, legendCount)
      .map((entry) => {
        const pct = (entry.value / total) * 100;
        const count = counts[entry.id] || 0;
        return `
          <div class="legend-item">
            <span class="legend-name">
              <span class="legend-dot" style="background:${entry.color}"></span>
              <span>${entry.icon} ${escapeHtml(entry.label)}</span>
            </span>
            <strong class="nazanin-num">${formatNumber(pct, lang, 1)}%</strong>
            ${
              withCounts
                ? `<span class="legend-meta nazanin-num">${money(entry.value, lang)} · ${formatNumber(count, lang)} ${tr("donut_tx_unit", lang)}</span>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    return `
      <div class="donut-container">
        <div class="donut-svg-wrap">
          <svg viewBox="0 0 120 120" width="125" height="125" role="img" aria-label="${tr("chart_cat_title", lang)}">
            ${drawDonut(entries, { center: 60, radius: 44, thickness: 18 })}
          </svg>
        </div>
        <div class="donut-legend${withCounts ? " donut-legend-detailed" : ""}">
          ${legendRows}
          ${
            entries.length > legendCount
              ? `<div class="legend-more nazanin-num">${tr("chart_more_cats", lang).replace("{n}", formatNumber(entries.length - legendCount, lang))}</div>`
              : ""
          }
        </div>
      </div>
    `;
  }

  // --- Transaction Item Card HTML (Click Title to Expand + Compact Icon Buttons) ---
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
              ${cat.icon}
            </div>
            <button type="button" class="tx-title-btn" data-toggle-tx="${tx.id}" title="${tr("click_title_hint", lang)}">
              <span class="tx-title-text">${escapeHtml(tx.title)}</span>
              <span class="tx-expand-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
            </button>
            <button type="button" class="tx-drag-handle" aria-label="${lang === "fa" ? "جابجایی کارت" : "Reorder card"}" title="${lang === "fa" ? "برای جابه‌جایی، دستگیر را بکشید" : "Drag the handle to reorder"}" ${manual ? "" : "disabled"}>⠿</button>
          </div>

          <div class="tx-meta-row">
            <div class="tx-amount ${isInc ? "income" : isMicro ? "micro" : "expense"}">
              ${sign}${money(tx.amount_toman, lang)}
            </div>
            <div class="tx-sub">
              ${isMicro ? `<span class="tx-type-badge micro">⚡ ${tr("type_micro", lang)}</span> ` : ""}${cat[lang]} ${tx.merchant ? `• ${escapeHtml(tx.merchant)}` : ""}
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
              <span class="tx-detail-val">${cat.icon} ${cat[lang]}</span>
            </div>
            <div class="tx-detail-row">
              <span class="tx-detail-lbl">${tr("lbl_account", lang)}</span>
              <span class="tx-detail-val">${acc.icon} ${escapeHtml(acc[lang])}</span>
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
          const snapshot = cloneUndoSnapshot(Store.getTransaction(id));
          Store.deleteTransaction(id);
          expandedTxIds.delete(id);
          renderCurrentTab();
          showUndoDelete(() => { if (snapshot) Store.saveTransaction(snapshot); }, lang);
        }
      });
    });
  }

  // --- 1. Home (Dashboard) View ---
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
      ? `${selectedGoal.icon || "◎"} ${escapeHtml(selectedGoal.title)}`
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

      ${
        showQuick
          ? `
      <div class="home-quick-row">
        <button type="button" class="quick-action" id="btnQuickIncome">
          <span class="qicon">＋</span>
          <span><strong>${tr("quick_income", lang)}</strong><small>${tr("quick_income_sub", lang)}</small></span>
        </button>
        <button type="button" class="quick-action exp" id="btnQuickExpense">
          <span class="qicon">−</span>
          <span><strong>${tr("quick_expense", lang)}</strong><small>${tr("quick_expense_sub", lang)}</small></span>
        </button>
      </div>`
          : ""
      }

      ${
        showSms
          ? `
      <button type="button" class="overview-sms-import-btn" id="btnOverviewSmsImport">
        <span aria-hidden="true">✉</span><span>${lang === "fa" ? "ثبت سریع تراکنش از پیامک" : "Import transaction from SMS"}</span><span aria-hidden="true">${lang === "fa" ? "←" : "→"}</span>
      </button>`
          : ""
      }

      ${
        showWeek
          ? `
      <button type="button" class="week-entry-btn" id="btnOpenWeeklyOverview">
        <span class="week-entry-icon" aria-hidden="true">▤</span>
        <span class="week-entry-text">
          <strong>${tr("week_cta", lang)}</strong>
          <small class="nazanin-num">${weekRangeLabel(weekEntryStats, lang)} · ${formatNumber(weekEntryStats.count, lang)} ${tr("donut_tx_unit", lang)}</small>
        </span>
        <span class="week-entry-chevron" aria-hidden="true">${lang === "fa" ? "‹" : "›"}</span>
      </button>`
          : ""
      }

      <!-- The quick-entry buttons sit directly under the balance box; the
           motivation card follows them so the two actions are the first thing
           under the overview instead of being pushed down by the card. -->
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

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelDashCust").addEventListener("click", closeTransactionModal);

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
      closeTransactionModal();
      showToast(tr("toast_saved", lang));
      renderCurrentTab();
    });
  }

  // --- Category breakdown page (opened from the home donut) ----------------
  // The home card stays a glanceable ring; this page expands it into every
  // category with its share, amount, transaction count and per-category
  // averages, plus the general numbers for the same scope.
  const CHART_SCOPES = {
    expense: ["expense", "micro"],
    income: ["income"]
  };
  let chartScope = "expense";

  function getCategoryBreakdown(scope) {
    const types = CHART_SCOPES[scope] || CHART_SCOPES.expense;
    const rows = new Map();
    const byNecessity = {};
    const byAccount = {};
    const byMerchant = {};
    const months = new Set();
    let total = 0;
    let count = 0;
    let biggest = null;
    let minIso = "";
    let maxIso = "";

    for (const tx of Store.listTransactions()) {
      if (types.indexOf(tx.tx_type) < 0) continue;
      const amount = Number(tx.amount_toman) || 0;
      const catId = tx.category || "uncategorized";
      const row = rows.get(catId) || { id: catId, total: 0, count: 0, biggest: null };
      row.total += amount;
      row.count += 1;
      if (!row.biggest || amount > Number(row.biggest.amount_toman || 0)) row.biggest = tx;
      rows.set(catId, row);

      total += amount;
      count += 1;
      if (!biggest || amount > Number(biggest.amount_toman || 0)) biggest = tx;

      const nec = tx.necessity || "unset";
      byNecessity[nec] = (byNecessity[nec] || 0) + amount;
      const account = tx.account || "main_card";
      byAccount[account] = (byAccount[account] || 0) + amount;
      const merchant = String(tx.merchant || "").trim();
      if (merchant) byMerchant[merchant] = (byMerchant[merchant] || 0) + amount;

      const iso = tx.iso_date || "";
      if (iso) {
        if (!minIso || iso < minIso) minIso = iso;
        if (!maxIso || iso > maxIso) maxIso = iso;
        months.add(iso.slice(0, 7));
      }
    }

    const list = [...rows.values()].sort((a, b) => b.total - a.total);
    const topEntry = (map, formatter) => {
      const best = Object.entries(map).sort((a, b) => b[1] - a[1])[0];
      return best ? { value: best[0], amount: best[1], label: formatter ? formatter(best[0]) : best[0] } : null;
    };

    return {
      scope,
      list,
      total,
      count,
      avg: count ? total / count : 0,
      biggest,
      minIso,
      maxIso,
      monthCount: months.size,
      byNecessity,
      topAccount: topEntry(byAccount, (id) => getAccountMeta(id)),
      topMerchant: topEntry(byMerchant),
      busiest: [...list].sort((a, b) => b.count - a.count || b.total - a.total)[0] || null
    };
  }

  function formatIsoShort(iso, lang) {
    if (!iso) return "—";
    const parsed = parseDateInput(iso);
    return parsed.jalali_date || parsed.iso_date || iso;
  }

  function renderCategoryChart(container) {
    const lang = getLang();
    const data = getCategoryBreakdown(chartScope);
    const isIncome = chartScope === "income";
    const entries = data.list.map((row) => {
      const meta = getCategoryMeta(row.id);
      return { id: row.id, value: row.total, color: meta.color, icon: meta.icon, label: meta[lang] || meta.fa };
    });

    const share = (value) => (data.total > 0 ? (value / data.total) * 100 : 0);
    const pctText = (value) => `${formatNumber(share(value).toFixed(1), lang, 1)}%`;
    const topCat = data.list[0];
    const topCatMeta = topCat ? getCategoryMeta(topCat.id) : null;

    const statTile = (key, value, sub, accent) => `
      <div class="chart-stat">
        <span class="chart-stat-label">${key}</span>
        <strong class="chart-stat-value nazanin-num"${accent ? ` style="color:${accent}"` : ""}>${value}</strong>
        ${sub ? `<span class="chart-stat-sub">${sub}</span>` : ""}
      </div>`;

    const catRows = data.list
      .map((row, index) => {
        const meta = getCategoryMeta(row.id);
        const rowAvg = row.count ? row.total / row.count : 0;
        const biggestTitle = row.biggest ? row.biggest.title : "";
        return `
          <div class="chart-cat-row" data-chart-row="${index}" style="--cat-color:${meta.color}">
            <div class="chart-cat-top">
              <span class="chart-cat-icon" aria-hidden="true">${meta.icon || "•"}</span>
              <span class="chart-cat-name">${escapeHtml(meta[lang] || meta.fa)}</span>
              <span class="chart-cat-count nazanin-num">${formatNumber(row.count, lang)} ${tr("donut_tx_unit", lang)}</span>
              <span class="chart-cat-share nazanin-num">${pctText(row.total)}</span>
            </div>
            <div class="chart-cat-bar" aria-hidden="true"><span style="width:${Math.max(share(row.total), 1.5)}%"></span></div>
            <div class="chart-cat-meta">
              <span><small>${tr("chart_col_amount", lang)}</small><strong class="nazanin-num">${money(row.total, lang)}</strong></span>
              <span><small>${tr("chart_col_avg", lang)}</small><strong class="nazanin-num">${money(rowAvg, lang)}</strong></span>
              <span class="chart-cat-biggest"><small>${tr("chart_col_biggest", lang)}</small><strong>${escapeHtml(biggestTitle || "—")}</strong><small class="nazanin-num">${row.biggest ? money(row.biggest.amount_toman, lang) : ""}</small></span>
            </div>
            <button type="button" class="chart-cat-open" data-chart-open="${escapeHtml(row.id)}">${tr("chart_view_txs", lang)}<span aria-hidden="true">${lang === "fa" ? " ‹" : " ›"}</span></button>
          </div>`;
      })
      .join("");

    // Any bucket that actually has money is listed, including "not set".
    const necessityRows = [...new Set(["essential", "optional", "savings", ...Object.keys(data.byNecessity)])]
      .filter((id) => (data.byNecessity[id] || 0) > 0 || id !== "savings")
      .map((id) => {
        const meta = getNecessityMeta(id);
        const amount = data.byNecessity[id] || 0;
        return `
          <div class="chart-detail-row">
            <span class="chart-detail-label"><span class="legend-dot" style="background:${meta.color}"></span>${escapeHtml(meta[lang] || meta.fa)}</span>
            <span class="chart-detail-value nazanin-num">${money(amount, lang)} <small>${pctText(amount)}</small></span>
          </div>`;
      })
      .join("");

    const generalRows = [
      data.count ? [tr("chart_range", lang), `${formatIsoShort(data.minIso, lang)} — ${formatIsoShort(data.maxIso, lang)}`] : null,
      data.monthCount ? [tr("chart_months", lang), `${formatNumber(data.monthCount, lang)} ${tr("chart_month_unit", lang)}`] : null,
      data.monthCount ? [tr("chart_monthly_avg", lang), money(data.total / data.monthCount, lang)] : null,
      data.topAccount ? [tr("chart_top_account", lang), `${getAccountMeta(data.topAccount.value).icon || ""} ${escapeHtml(getAccountMeta(data.topAccount.value)[lang] || getAccountMeta(data.topAccount.value).fa || data.topAccount.value)}`] : null,
      data.topMerchant ? [tr("chart_top_merchant", lang), escapeHtml(data.topMerchant.value)] : null,
      data.biggest ? [tr("chart_biggest_tx", lang), `${escapeHtml(data.biggest.title)} · ${money(data.biggest.amount_toman, lang)}`] : null,
      data.busiest ? [tr("chart_busiest", lang), `${getCategoryMeta(data.busiest.id)[lang] || getCategoryMeta(data.busiest.id).fa} · ${formatNumber(data.busiest.count, lang)} ${tr("donut_tx_unit", lang)}`] : null
    ].filter(Boolean);

    const scopeButtons = ["expense", "income"]
      .map(
        (id) => `<button type="button" class="segmented-btn ${chartScope === id ? "active" : ""}" data-chart-scope="${id}" aria-pressed="${chartScope === id}">${tr(id === "income" ? "chart_scope_income" : "chart_scope_expense", lang)}</button>`
      )
      .join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("chart_page_title", lang), sub: tr("chart_page_sub", lang), backTo: "dashboard", lang })}

      <div class="segmented chart-scope-switch" role="group" aria-label="${tr("chart_page_title", lang)}">${scopeButtons}</div>

      ${
        data.count === 0
          ? `<div class="ios-card empty-state"><div class="empty-icon" aria-hidden="true">◍</div><h3>${tr("chart_empty_title", lang)}</h3><p>${tr("chart_empty_body", lang)}</p></div>`
          : `
      <div class="ios-card chart-ring-card">
        <div class="chart-ring-head">
          <div>
            <span class="chart-ring-label">${tr(isIncome ? "chart_total_income" : "chart_total_expense", lang)}</span>
            <strong class="chart-ring-total nazanin-num">${money(data.total, lang)}</strong>
          </div>
          <span class="chart-ring-count nazanin-num">${formatNumber(data.count, lang)} ${tr("donut_tx_unit", lang)}</span>
        </div>
        <div class="chart-ring-wrap">
          <svg viewBox="0 0 240 240" class="chart-ring" role="img" aria-label="${tr("chart_page_title", lang)}">
            ${drawDonut(entries, { center: 120, radius: 92, thickness: 30, sliceClass: "donut-slice" })}
          </svg>
          <div class="chart-ring-center">
            <small>${tr("chart_ring_center_label", lang)}</small>
            <strong class="nazanin-num">${topCat ? pctText(topCat.total) : "—"}</strong>
            <span>${topCatMeta ? `${topCatMeta.icon || ""} ${escapeHtml(topCatMeta[lang] || topCatMeta.fa)}` : tr("empty_tx", lang)}</span>
          </div>
        </div>
        <p class="chart-ring-hint">${tr("chart_ring_hint", lang)}</p>
        <div class="chart-stat-grid">
          ${statTile(tr("chart_kpi_txs", lang), formatNumber(data.count, lang), tr("chart_kpi_txs_sub", lang))}
          ${statTile(tr("chart_kpi_categories", lang), formatNumber(data.list.length, lang), tr("chart_kpi_categories_sub", lang))}
          ${statTile(tr("chart_kpi_avg", lang), money(data.avg, lang), tr("chart_kpi_avg_sub", lang))}
          ${statTile(tr("chart_kpi_biggest", lang), topCatMeta ? escapeHtml(topCatMeta[lang] || topCatMeta.fa) : "—", topCat ? `${money(topCat.total, lang)} · ${pctText(topCat.total)}` : "", topCatMeta ? topCatMeta.color : "")}
        </div>
      </div>

      <div class="ios-card">
        <div class="card-header"><h3 class="card-title">${tr("chart_cat_list_title", lang)}</h3><span class="card-sub-pill nazanin-num">${formatNumber(data.list.length, lang)}</span></div>
        <div class="chart-cat-list">${catRows}</div>
      </div>

      <div class="ios-card">
        <div class="card-header"><h3 class="card-title">${tr("chart_general_title", lang)}</h3></div>
        <div class="chart-detail-list">${generalRows.map(([key, value]) => `<div class="chart-detail-row"><span class="chart-detail-label">${key}</span><span class="chart-detail-value nazanin-num">${value}</span></div>`).join("")}</div>
      </div>

      <div class="ios-card">
        <div class="card-header"><h3 class="card-title">${tr("analytics_by_nec", lang)}</h3></div>
        <div class="chart-detail-list">${necessityRows}</div>
      </div>`
      }
    `;

    bindGoTabs(container);

    container.querySelectorAll("[data-chart-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        chartScope = btn.getAttribute("data-chart-scope");
        renderCategoryChart(container);
        container.scrollTop = 0;
      });
    });

    // Hovering/tapping a slice or a row lights both up, so the ring stays usable
    // even when the slices are thin.
    const slices = [...container.querySelectorAll(".donut-slice")];
    const rows = [...container.querySelectorAll("[data-chart-row]")];
    const highlight = (index) => {
      slices.forEach((slice, i) => slice.classList.toggle("is-active", i === index));
      rows.forEach((row, i) => row.classList.toggle("is-active", i === index));
    };
    slices.forEach((slice, index) => {
      slice.addEventListener("mouseenter", () => highlight(index));
      slice.addEventListener("click", () => highlight(index));
      slice.addEventListener("mouseleave", () => highlight(-1));
    });
    rows.forEach((row, index) => {
      row.addEventListener("mouseenter", () => highlight(index));
      row.addEventListener("mouseleave", () => highlight(-1));
      row.addEventListener("click", () => highlight(index));
    });

    // Each row can jump straight to that category's transactions.
    container.querySelectorAll("[data-chart-open]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        txFilters = {
          tx_type: chartScope === "income" ? "income" : "expense",
          category: btn.getAttribute("data-chart-open"),
          account: "all",
          search: ""
        };
        switchTab("transactions");
      });
    });
  }

  // Opens the breakdown page (pushed on top of Home so back returns there).
  function openCategoryChart() {
    try {
      const previous = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
      window.history.pushState({ ...previous, accountingAssistantApp: true, tab: "chart", parent: "dashboard" }, "", window.location.href);
    } catch (_) {}
    switchTab("chart", { keepHistory: true });
  }

  // --- Weekly overview page (opened from Home) -----------------------------
  // One page for a single week: every transaction of that week, the money moved
  // into goals, income vs. expense charts, a tutorial-style review, a plain
  // rule-based plan for next week, and an evaluation of the week before. No
  // AI is involved - every sentence is derived from the numbers on the page.
  const WEEK_DAYS = {
    fa: ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"],
    en: ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]
  };
  // Column labels under the daily bars (one letter/three letters per day).
  const WEEK_DAY_SHORT = {
    fa: ["ش", "ی", "د", "س", "چ", "پ", "ج"],
    en: ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]
  };
  let weekOffset = 0;

  function isoAddDays(iso, days) {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y || !m || !d) return iso;
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + Number(days || 0));
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  // Weeks run Saturday → Friday. Offsets are relative to the current week:
  // 0 = this week, -1 = last week.
  function weekRange(offset = 0) {
    const today = todayIso();
    const [y, m, d] = today.split("-").map(Number);
    const sinceSaturday = (new Date(y, m - 1, d).getDay() + 1) % 7;
    const start = isoAddDays(today, -sinceSaturday + Number(offset || 0) * 7);
    return { start, end: isoAddDays(start, 6) };
  }

  function weekDayIndex(iso) {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y || !m || !d) return 0;
    return (new Date(y, m - 1, d).getDay() + 1) % 7;
  }

  function weekCatLabel(catId, lang) {
    const meta = getCategoryMeta(catId);
    return meta[lang] || meta.fa;
  }

  function getWeekStats(offset = 0) {
    const { start, end } = weekRange(offset);
    const inRange = (iso) => Boolean(iso) && iso >= start && iso <= end;
    const txs = Store.listTransactions().filter((tx) => inRange(tx.iso_date));
    const byCategory = {};
    const byIncomeCategory = {};
    const byNecessity = {};
    const days = WEEK_DAYS.fa.map(() => ({ income: 0, expense: 0, count: 0 }));
    let income = 0;
    let expense = 0;
    let microCount = 0;
    let biggest = null;

    for (const tx of txs) {
      const amount = Number(tx.amount_toman) || 0;
      const dayIndex = weekDayIndex(tx.iso_date);
      days[dayIndex].count += 1;
      if (tx.tx_type === "income") {
        income += amount;
        days[dayIndex].income += amount;
        const cat = tx.category || "uncategorized";
        byIncomeCategory[cat] = (byIncomeCategory[cat] || 0) + amount;
      } else {
        expense += amount;
        days[dayIndex].expense += amount;
        if (tx.tx_type === "micro") microCount += 1;
        const cat = tx.category || "uncategorized";
        byCategory[cat] = (byCategory[cat] || 0) + amount;
        const nec = tx.necessity || "unset";
        byNecessity[nec] = (byNecessity[nec] || 0) + amount;
        if (!biggest || amount > biggest.amount) biggest = { amount, title: tx.title };
      }
    }

    // Money moved into goals during this week (goal entries carry their own date).
    const goalRows = [];
    let goalTotal = 0;
    for (const goal of Store.listGoals()) {
      const allEntries = Array.isArray(goal.entries) ? goal.entries : [];
      const entries = allEntries.filter((entry) => inRange(entry.iso_date));
      if (!entries.length) continue;
      const amount = entries.reduce((acc, entry) => acc + (Number(entry.amount_toman) || 0), 0);
      const saved = allEntries.reduce((acc, entry) => acc + (Number(entry.amount_toman) || 0), 0);
      goalTotal += amount;
      goalRows.push({
        id: goal.id,
        title: goal.title,
        icon: goal.icon || "◎",
        color: goal.color || "#27765b",
        amount,
        count: entries.length,
        saved,
        target: Number(goal.target_toman) || 0
      });
    }
    goalRows.sort((a, b) => b.amount - a.amount);

    const sortedCats = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
    const busiestDay = days.reduce((best, day, index) => (day.expense > days[best].expense ? index : best), 0);
    const inflowDays = days.filter((day) => day.count > 0).length;
    return {
      offset,
      start,
      end,
      txs,
      count: txs.length,
      income,
      expense,
      net: income - expense,
      savingsRate: income > 0 ? ((income - expense) / income) * 100 : 0,
      byCategory,
      byIncomeCategory,
      byNecessity,
      sortedCats,
      days,
      microCount,
      biggest,
      goalRows,
      goalTotal,
      totalFlow: income + expense,
      busiestDay,
      calmDays: days.filter((day) => day.expense === 0).length,
      activeDays: inflowDays
    };
  }

  function weekRangeLabel(stats, lang) {
    if (lang === "fa") return `${formatDateDisplay(stats.start, "", "fa")} تا ${formatDateDisplay(stats.end, "", "fa")}`;
    return `${stats.start} – ${stats.end}`;
  }

  // Placeholder-aware translator for the sentences below.
  function weekFill(key, vars, lang) {
    let out = tr(key, lang);
    Object.keys(vars || {}).forEach((name) => {
      out = out.split(`{${name}}`).join(vars[name]);
    });
    return out;
  }

  // The review reads like the onboarding walkthrough: an icon badge, a short
  // title and a plain sentence about what the numbers say.
  function weekReviewSteps(stats, lang) {
    const steps = [];
    if (!stats.count) return steps;
    steps.push({
      icon: "list",
      title: tr("week_step_summary_title", lang),
      body: weekFill("week_step_summary_body", {
        n: formatNumber(stats.count, lang),
        income: money(stats.income, lang),
        expense: money(stats.expense, lang),
        net: money(stats.net, lang)
      }, lang)
    });
    if (stats.sortedCats.length) {
      const [catId, amount] = stats.sortedCats[0];
      const share = stats.expense > 0 ? (amount / stats.expense) * 100 : 0;
      steps.push({
        icon: "grid",
        title: tr("week_step_spend_title", lang),
        body: weekFill("week_step_spend_body", {
          cat: escapeHtml(weekCatLabel(catId, lang)),
          amount: money(amount, lang),
          pct: `${formatNumber(share.toFixed(0), lang)}%`,
          biggest: escapeHtml(stats.biggest ? stats.biggest.title || tr("tx_untitled", lang) : "—")
        }, lang)
      });
    }
    steps.push({
      icon: "welcome",
      title: tr("week_step_habits_title", lang),
      body: weekFill("week_step_habits_body", {
        day: WEEK_DAYS[lang][stats.busiestDay],
        amount: money(stats.days[stats.busiestDay].expense, lang),
        calm: formatNumber(stats.calmDays, lang),
        micro: formatNumber(stats.microCount, lang),
        n: formatNumber(stats.count, lang)
      }, lang)
    });
    steps.push({
      icon: "target",
      title: tr("week_step_goals_title", lang),
      body: stats.goalTotal > 0
        ? weekFill("week_step_goals_body", { amount: money(stats.goalTotal, lang), count: formatNumber(stats.goalRows.reduce((acc, row) => acc + row.count, 0), lang) }, lang)
        : tr("week_step_goals_none", lang)
    });
    return steps;
  }

  // Plain rules, no model: each recommendation is a sentence the numbers justify.
  function weekRecommendations(stats, lang) {
    const out = [];
    if (!stats.count) {
      out.push(tr("week_rec_start", lang));
      return out;
    }
    // A cap that actually constrains: 85% of income, but never far above what
    // this week really cost, so the advice stays concrete.
    const plannedSpend = stats.income > 0
      ? Math.min(Math.round(stats.income * 0.85), Math.round(stats.expense * 1.1) || Math.round(stats.income * 0.85))
      : Math.round(stats.expense * 0.9);
    if (stats.income === 0) {
      out.push(weekFill("week_rec_no_income", { cap: money(Math.round(stats.expense * 0.9), lang) }, lang));
    } else if (stats.expense > stats.income) {
      out.push(weekFill("week_rec_overspend", { over: money(stats.expense - stats.income, lang), cap: money(plannedSpend, lang) }, lang));
    } else if (stats.savingsRate >= 15) {
      out.push(weekFill("week_rec_good", { amount: money(Math.round(stats.income * 0.1), lang) }, lang));
    } else {
      out.push(weekFill("week_rec_trim", { amount: money(Math.round(stats.expense * 0.9), lang) }, lang));
    }
    if (stats.sortedCats.length && stats.expense > 0) {
      const [catId, amount] = stats.sortedCats[0];
      const share = (amount / stats.expense) * 100;
      if (share >= 25) {
        out.push(weekFill("week_rec_cut_top", {
          cat: escapeHtml(weekCatLabel(catId, lang)),
          cap: money(Math.round(amount * 0.85), lang),
          pct: `${formatNumber(share.toFixed(0), lang)}%`
        }, lang));
      }
    }
    if (stats.goalTotal === 0 && stats.income > 0) {
      out.push(weekFill("week_rec_goal", { amount: money(Math.round(stats.income * 0.1), lang) }, lang));
    }
    if (stats.microCount >= 4) {
      out.push(weekFill("week_rec_micro", {
        n: formatNumber(stats.microCount, lang),
        amount: money(Math.round((stats.expense / Math.max(stats.count, 1)) * 2), lang)
      }, lang));
    }
    out.push(weekFill("week_rec_daily_cap", { amount: money(Math.round(plannedSpend / 7), lang), total: money(plannedSpend, lang) }, lang));
    return out.slice(0, 4);
  }

  function weekPrevInsight(stats, prev, lang) {
    if (!prev || (prev.count === 0 && prev.goalTotal === 0)) return null;
    let body = "";
    let pct = 0;
    if (prev.expense > 0 && stats.expense > 0) {
      const diff = ((stats.expense - prev.expense) / prev.expense) * 100;
      pct = Math.abs(diff);
      const pctText = `${formatNumber(pct.toFixed(0), lang)}%`;
      if (diff > 5) body = weekFill("week_prev_more", { expense: money(prev.expense, lang), pct: pctText }, lang);
      else if (diff < -5) body = weekFill("week_prev_less", { expense: money(prev.expense, lang), pct: pctText }, lang);
      else body = weekFill("week_prev_same", { expense: money(prev.expense, lang) }, lang);
    } else if (stats.expense > 0) {
      body = weekFill("week_prev_no_spend", { expense: money(stats.expense, lang) }, lang);
    } else {
      body = weekFill("week_prev_same", { expense: money(prev.expense, lang) }, lang);
    }
    const verdictKey = stats.savingsRate >= 15 ? "week_prev_verdict_good" : stats.savingsRate >= 0 ? "week_prev_verdict_ok" : "week_prev_verdict_attention";
    return { body, verdict: tr(verdictKey, lang), tone: stats.savingsRate >= 15 ? "good" : stats.savingsRate >= 0 ? "ok" : "attention", prev };
  }

  function renderWeeklyOverview(container) {
    const lang = getLang();
    const stats = getWeekStats(weekOffset);
    const prev = getWeekStats(weekOffset - 1);
    const prevInsight = weekPrevInsight(stats, prev, lang);
    const days = WEEK_DAYS[lang];
    const rangeLabel = weekRangeLabel(stats, lang);
    const isCurrentWeek = weekOffset === 0;
    const weekTitle = isCurrentWeek ? tr("week_current_label", lang) : weekRangeLabel(stats, lang);

    const maxDay = Math.max(1, ...stats.days.map((day) => Math.max(day.income, day.expense)));
    const barHeight = (value) => (value <= 0 ? 0 : Math.max((value / maxDay) * 100, 4));
    const shareOf = (value, total) => (total > 0 ? (value / total) * 100 : 0);

    const dayBars = stats.days
      .map((day, index) => `
        <div class="week-bar-col" title="${escapeHtml(weekFill("week_chart_day_tip", { day: days[index], expense: money(day.expense, lang), income: money(day.income, lang) }, lang))}">
          <div class="week-bar-pair">
            <span class="week-bar inc" style="height:${barHeight(day.income)}%"></span>
            <span class="week-bar exp" style="height:${barHeight(day.expense)}%"></span>
          </div>
          <span class="week-bar-day">${WEEK_DAY_SHORT[lang][index]}</span>
        </div>`)
      .join("");

    const catEntries = stats.sortedCats.map(([catId, value]) => {
      const meta = getCategoryMeta(catId);
      return { id: catId, value, color: meta.color, icon: meta.icon, label: meta[lang] || meta.fa };
    });
    const catLegend = catEntries
      .map((entry) => `
        <div class="week-cat-row">
          <span class="week-cat-name"><span class="legend-dot" style="background:${entry.color}"></span>${entry.icon || ""} ${escapeHtml(entry.label)}</span>
          <span class="week-cat-amount nazanin-num">${money(entry.value, lang)}<small>${formatNumber(shareOf(entry.value, stats.expense), lang, 0)}%</small></span>
        </div>`)
      .join("");

    // Bar chart of the spending categories: same numbers as the ring, read as
    // lengths instead of angles.
    const catBars = catEntries
      .map((entry) => `
        <div class="week-cat-row week-cat-row-bar">
          <span class="week-cat-name"><span class="legend-dot" style="background:${entry.color}"></span>${entry.icon || ""} ${escapeHtml(entry.label)}</span>
          <span class="week-cat-bar" aria-hidden="true"><small style="width:${Math.max(shareOf(entry.value, stats.expense), 2)}%;background:${entry.color}"></small></span>
          <span class="week-cat-amount nazanin-num">${money(entry.value, lang)}</span>
        </div>`)
      .join("");

    // Daily balance, drawn as bars around a zero line: up for a surplus, down
    // for a deficit.
    const maxNet = Math.max(1, ...stats.days.map((day) => Math.abs(day.income - day.expense)));
    const netBars = stats.days
      .map((day, index) => {
        const net = day.income - day.expense;
        const size = net === 0 ? 0 : Math.max((Math.abs(net) / maxNet) * 50, 3);
        return `
          <div class="week-bar-col" title="${escapeHtml(days[index])} · ${money(net, lang)}">
            <div class="week-net-track">
              ${net === 0 ? "" : `<span class="week-net-bar ${net > 0 ? "pos" : "neg"}" style="height:${size}%"></span>`}
            </div>
            <span class="week-bar-day">${WEEK_DAY_SHORT[lang][index]}</span>
          </div>`;
      })
      .join("");

    const incomeRows = Object.entries(stats.byIncomeCategory)
      .sort((a, b) => b[1] - a[1])
      .map(([catId, value]) => {
        const meta = getCategoryMeta(catId);
        return `
          <div class="week-cat-row">
            <span class="week-cat-name">${escapeHtml(meta[lang] || meta.fa)}</span>
            <span class="week-cat-bar" aria-hidden="true"><small style="width:${Math.max(shareOf(value, stats.income), 2)}%"></small></span>
            <span class="week-cat-amount nazanin-num">${money(value, lang)}</span>
          </div>`;
      })
      .join("");

    const goalRows = stats.goalRows
      .map((row) => {
        const pct = row.target > 0 ? Math.min(Math.round((row.saved / row.target) * 100), 100) : 0;
        return `
          <div class="week-goal-row">
            <div class="week-goal-top">
              <span class="week-goal-name"><span class="week-goal-icon" style="background:${row.color}22;color:${row.color}">${row.icon}</span>${escapeHtml(row.title)}</span>
              <strong class="nazanin-num" style="color:var(--income)">+${money(row.amount, lang)}</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <span class="week-goal-meta nazanin-num">${weekFill("week_goals_row_meta", { saved: money(row.saved, lang), target: money(row.target, lang), pct: `${formatNumber(pct, lang)}%` }, lang)}</span>
          </div>`;
      })
      .join("");

    // Every transaction of the week, grouped by day, same cards as the list page.
    const grouped = new Map();
    stats.txs.forEach((tx) => {
      const key = tx.iso_date || "";
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(tx);
    });
    const txGroups = [...grouped.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([iso, items]) => `
        <div class="day-label"><span>${formatDateDisplay(iso, "", lang)}</span><span class="nazanin-num">${formatNumber(items.length, lang)}</span></div>
        <div class="ios-card tx-group-card"><div class="tx-list">${items.map((tx) => buildTxCardHtml(tx, lang, true)).join("")}</div></div>`)
      .join("");

    const reviewSteps = weekReviewSteps(stats, lang);
    const recommendations = weekRecommendations(stats, lang);

    const reviewHtml = reviewSteps.length
      ? `<div class="week-review-list">${reviewSteps
          .map((step) => `
            <div class="week-step">
              <span class="week-step-badge">${tutorialIconSvg(step.icon)}</span>
              <div class="week-step-text"><strong>${escapeHtml(step.title)}</strong><p>${step.body}</p></div>
            </div>`)
          .join("")}</div>`
      : `<p class="week-muted">${tr("week_review_empty", lang)}</p>`;

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("week_page_title", lang), sub: rangeLabel, backTo: "dashboard", lang })}

      <div class="week-nav" role="group" aria-label="${tr("week_page_title", lang)}">
        <button type="button" class="week-nav-btn" data-week-nav="-1" aria-label="${tr("week_nav_prev", lang)}">${lang === "fa" ? "›" : "‹"} ${tr("week_nav_prev", lang)}</button>
        <span class="week-nav-label nazanin-num">${weekTitle}</span>
        <button type="button" class="week-nav-btn" data-week-nav="1" aria-label="${tr("week_nav_next", lang)}" ${isCurrentWeek ? "disabled" : ""}>${tr("week_nav_next", lang)} ${lang === "fa" ? "‹" : "›"}</button>
      </div>

      ${
        stats.count === 0
          ? `<div class="ios-card empty-state">
              <div class="empty-icon" aria-hidden="true">▤</div>
              <h3>${tr("week_empty_title", lang)}</h3>
              <p>${tr("week_empty_body", lang)}</p>
              <div class="empty-actions"><button type="button" class="btn-primary btn-compact" id="btnWeekAddTx">${tr("week_empty_btn", lang)}</button></div>
            </div>`
          : `
      <div class="ios-card week-hero">
        <div class="week-hero-top">
          <div>
            <span class="week-hero-label">${tr("week_net", lang)}</span>
            <strong class="week-hero-net nazanin-num" style="color:${stats.net >= 0 ? "var(--income)" : "var(--expense)"}">${money(stats.net, lang)}</strong>
          </div>
          <span class="card-sub-pill nazanin-num">${formatNumber(stats.count, lang)} ${tr("donut_tx_unit", lang)}</span>
        </div>
        <div class="week-flow-bar" aria-hidden="true">
          <span class="week-flow-inc" style="width:${Math.max(shareOf(stats.income, stats.totalFlow), stats.income > 0 ? 2 : 0)}%"></span>
          <span class="week-flow-exp" style="width:${Math.max(shareOf(stats.expense, stats.totalFlow), stats.expense > 0 ? 2 : 0)}%"></span>
        </div>
        <div class="week-kpi-grid">
          <div class="week-kpi"><span>${tr("kpi_income", lang)}</span><strong class="nazanin-num" style="color:var(--income)">${money(stats.income, lang)}</strong></div>
          <div class="week-kpi"><span>${tr("kpi_expense", lang)}</span><strong class="nazanin-num" style="color:var(--expense)">${money(stats.expense, lang)}</strong></div>
          <div class="week-kpi"><span>${tr("week_goals_total", lang)}</span><strong class="nazanin-num" style="color:var(--accent)">${money(stats.goalTotal, lang)}</strong></div>
          <div class="week-kpi"><span>${tr("kpi_savings_rate", lang)}</span><strong class="nazanin-num">${formatNumber(stats.savingsRate.toFixed(1), lang, 1)}%</strong></div>
        </div>
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_chart_title", lang)}</h3>
          <span class="week-legend-inline"><span class="legend-dot" style="background:var(--income)"></span>${tr("week_legend_income", lang)}<span class="legend-dot" style="background:var(--expense)"></span>${tr("week_legend_expense", lang)}</span>
        </div>
        <div class="week-bars" role="img" aria-label="${tr("week_chart_title", lang)}">${dayBars}</div>
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_net_chart_title", lang)}</h3>
          <span class="week-legend-inline"><span class="legend-dot" style="background:var(--income)"></span>${tr("week_net_pos", lang)}<span class="legend-dot" style="background:var(--expense)"></span>${tr("week_net_neg", lang)}</span>
        </div>
        <div class="week-bars week-bars-net" role="img" aria-label="${tr("week_net_chart_title", lang)}">${netBars}</div>
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_expense_split", lang)}</h3>
          <span class="card-sub-pill nazanin-num">${money(stats.expense, lang)}</span>
        </div>
        ${
          catEntries.length
            ? `<div class="week-donut-row">
                <div class="week-donut-col">
                  <div class="week-donut">
                    <svg viewBox="0 0 240 240" role="img" aria-label="${tr("week_expense_split", lang)}">${drawDonut(catEntries, { center: 120, radius: 92, thickness: 30, sliceClass: "donut-slice" })}</svg>
                  </div>
                  <p class="week-donut-caption">
                    <small>${tr("week_biggest_slice", lang)}</small>
                    <strong class="nazanin-num">${formatNumber(shareOf(catEntries[0].value, stats.expense), lang, 0)}%</strong>
                    <span>${catEntries[0].icon || ""} ${escapeHtml(catEntries[0].label)}</span>
                  </p>
                </div>
                <div class="week-cat-legend">${catLegend}</div>
              </div>`
            : `<p class="week-muted">${tr("week_no_expense", lang)}</p>`
        }
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_cat_chart_title", lang)}</h3>
          <span class="card-sub-pill nazanin-num">${money(stats.expense, lang)}</span>
        </div>
        ${catBars ? `<div class="week-cat-legend week-cat-bars">${catBars}</div>` : `<p class="week-muted">${tr("week_no_expense", lang)}</p>`}
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_income_split", lang)}</h3>
          <span class="card-sub-pill nazanin-num">${money(stats.income, lang)}</span>
        </div>
        ${incomeRows ? `<div class="week-cat-legend">${incomeRows}</div>` : `<p class="week-muted">${tr("week_no_income", lang)}</p>`}
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_goals_title", lang)}</h3>
          <span class="card-sub-pill nazanin-num">${money(stats.goalTotal, lang)}</span>
        </div>
        ${
          goalRows
            ? `<div class="week-goal-list">${goalRows}</div>`
            : `<p class="week-muted">${tr("week_goals_none", lang)}<br />${tr("week_goals_none_hint", lang)}</p>`
        }
      </div>

      <div class="card-header week-section-head">
        <h3 class="card-title">${tr("week_tx_title", lang)}</h3>
        <span class="card-sub-pill nazanin-num">${formatNumber(stats.count, lang)}</span>
      </div>
      ${txGroups}`
      }

      ${
        prevInsight
          ? `<div class="ios-card week-prev-card">
              <div class="card-header"><h3 class="card-title">${tr("week_prev_title", lang)}</h3><span class="week-verdict week-verdict-${prevInsight.tone}">${escapeHtml(prevInsight.verdict)}</span></div>
              <div class="week-kpi-grid">
                <div class="week-kpi"><span>${tr("kpi_income", lang)}</span><strong class="nazanin-num" style="color:var(--income)">${money(prev.income, lang)}</strong></div>
                <div class="week-kpi"><span>${tr("kpi_expense", lang)}</span><strong class="nazanin-num" style="color:var(--expense)">${money(prev.expense, lang)}</strong></div>
                <div class="week-kpi"><span>${tr("week_net", lang)}</span><strong class="nazanin-num">${money(prev.net, lang)}</strong></div>
              </div>
              <p class="week-prev-body">${prevInsight.body}</p>
            </div>`
          : `<div class="ios-card week-prev-card"><div class="card-header"><h3 class="card-title">${tr("week_prev_title", lang)}</h3></div><p class="week-muted">${tr("week_prev_empty", lang)}</p></div>`
      }

      <div class="ios-card week-review-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_review_title", lang)}</h3>
          <span class="week-review-hint">${tr("week_review_sub", lang)}</span>
        </div>
        ${reviewHtml}
      </div>

      <div class="ios-card week-rec-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_rec_title", lang)}</h3>
          <span class="week-review-hint">${tr("week_rec_sub", lang)}</span>
        </div>
        <ul class="week-rec-list">
          ${recommendations.map((item) => `<li>${item}</li>`).join("")}
        </ul>
      </div>
    `;

    bindGoTabs(container);
    bindTxItemButtons(container, lang);

    container.querySelectorAll("[data-week-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const step = Number(btn.getAttribute("data-week-nav")) || 0;
        weekOffset = Math.min(0, weekOffset + step);
        renderWeeklyOverview(container);
        container.scrollTop = 0;
      });
    });
    const btnWeekAddTx = document.getElementById("btnWeekAddTx");
    if (btnWeekAddTx) btnWeekAddTx.addEventListener("click", () => openTransactionModal("expense"));
  }

  function openWeeklyOverview() {
    weekOffset = 0;
    try {
      const previous = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
      window.history.pushState({ ...previous, accountingAssistantApp: true, tab: "week", parent: "dashboard" }, "", window.location.href);
    } catch (_) {}
    switchTab("week", { keepHistory: true });
  }

  // --- CMS (Categories & Custom Data Manager) View ---
  // Each tab is one model. Instead of a form permanently parked on the page,
  // the tab shows a single "new item" button (plus the list of saved items);
  // the button opens the same field-aware window the transaction form uses.
  let cmsGroupFilter = "expense_category";

  const CMS_GROUP_TYPES = [
    "expense_category",
    "income_category",
    "micro_category",
    "micro_preset",
    "account",
    "necessity",
    "merchant",
    "tag",
    "quick_title"
  ];

  // Micro presets are saved in settings rather than as CMS rows, so the CMS tab
  // adapts their records to (and from) a row-shaped item.
  function presetToCmsItem(preset) {
    return {
      id: preset.id,
      group_type: "micro_preset",
      code: preset.id,
      name_fa: preset.label,
      name_en: preset.label,
      icon: "▷",
      color: "#10B981",
      amount_toman: preset.amount_toman,
      category: preset.category || "",
      account: preset.account || "",
      necessity: preset.necessity || "",
      merchant: preset.merchant || "",
      tags: preset.tags || "",
      notes: preset.notes || ""
    };
  }

  function cmsGroupItems(groupType) {
    if (groupType === "micro_preset") return getMicroPresets().map(presetToCmsItem);
    return Store.listCmsItems(groupType);
  }

  function getCmsGroupLabel(gtype, lang) {
    const map = {
      expense_category: "cms_group_expense_cat",
      income_category: "cms_group_income_cat",
      micro_category: "cms_group_micro_cat",
      account: "cms_group_account",
      necessity: "cms_group_necessity",
      merchant: "cms_group_merchant",
      tag: "cms_group_tag",
      quick_title: "cms_group_quick_title",
      micro_preset: "cms_group_micro_preset"
    };
    return tr(map[gtype] || gtype, lang);
  }

  // Short model summary shown under each saved row (accounts carry the most).
  function cmsItemDetail(item, lang) {
    if (item.group_type === "micro_preset") {
      const parts = [`${formatNumber(Number(item.amount_toman) || 0, lang)} ${lang === "fa" ? "تومان" : "Toman"}`];
      const category = CATEGORIES.find((c) => c.id === item.category);
      const account = ACCOUNTS.find((a) => a.id === item.account);
      if (category) parts.push(category[lang] || category.fa);
      if (account) parts.push(account[lang] || account.fa);
      if (item.merchant) parts.push(item.merchant);
      return parts.join(" · ");
    }
    if (item.group_type !== "account") return "";
    const parts = [];
    if (item.bank_name) parts.push(item.bank_name);
    const digits = item.card_number || item.account_number || "";
    if (digits) parts.push(`•••• ${String(digits).slice(-4)}`);
    if (item.iban) parts.push(`IR•••• ${String(item.iban).slice(-4)}`);
    if (item.balance_rial !== undefined && item.balance_rial !== "") {
      parts.push(`${getMasked() ? "••••••" : formatNumber(Number(item.balance_rial) || 0, lang)} ${lang === "fa" ? "ریال" : "Rial"}`);
    }
    return parts.join(" · ");
  }

  function renderCms(container) {
    const lang = getLang();
    const curGroup = cmsGroupFilter;
    const isPresetGroup = curGroup === "micro_preset";
    const filtered = cmsGroupItems(curGroup);

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("cms_title", lang), sub: tr("more_cms_sub", lang), backTo: "more", lang })}
      <div class="cms-subnav" role="tablist" aria-label="${tr("cms_title", lang)}">
        ${CMS_GROUP_TYPES.map((g) => `<button type="button" role="tab" aria-selected="${g === curGroup}" class="chip-btn ${g === curGroup ? "active" : ""}" data-cms-page="${g}">${getCmsGroupLabel(g, lang)}</button>`).join("")}
      </div>
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${getCmsGroupLabel(curGroup, lang)}</h3>
          ${isPresetGroup ? "" : `<button class="icon-pill-btn" id="btnResetCmsDefaults">${tr("cms_btn_reset_defaults", lang)}</button>`}
        </div>
        <p class="card-desc">${tr(isPresetGroup ? "cms_presets_sub" : "cms_subtitle", lang)}</p>
        <button type="button" class="btn-primary" id="btnAddCmsItem">＋ ${tr("cms_btn_new_item", lang)}</button>
      </div>

      <div class="ios-card">
        <div class="section-label">${getCmsGroupLabel(curGroup, lang)}</div>
        ${
          filtered.length
            ? `<div class="fx-grid">${filtered
                .map((item) => {
                  const detail = cmsItemDetail(item, lang);
                  const subline = detail
                    ? `<div class="fx-rate-sub" style="color:${item.color || "var(--text-secondary)"}">${escapeHtml(detail)}</div>`
                    : "";
                  return `
              <div class="fx-row-card">
                <div class="fx-left">
                  <span class="fx-flag" style="font-size:20px;">${item.icon || "—"}</span>
                  <div>
                    <div class="fx-name">${escapeHtml(item.name_fa)} ${
                      item.name_en && item.name_en !== item.name_fa
                        ? `<small style="color:var(--text-secondary)">(${escapeHtml(item.name_en)})</small>`
                        : ""
                    }</div>
                    ${subline}
                  </div>
                </div>
                <div class="tx-icon-actions">
                  <button type="button" class="icon-action-btn" data-edit-cms="${item.id}" title="${tr("btn_edit", lang)}" aria-label="${tr("btn_edit", lang)}">${editIconSvg()}</button>
                  <button type="button" class="icon-action-btn danger" data-del-cms="${item.id}" title="${tr("btn_delete", lang)}" aria-label="${tr("btn_delete", lang)}">${deleteIconSvg()}</button>
                </div>
              </div>`;
                })
                .join("")}</div>`
            : `<p class="card-desc" id="cmsEmptyGroup">${tr("cms_empty_group", lang)}</p>`
        }
      </div>
    `;

    bindGoTabs(container);

    const btnResetCms = document.getElementById("btnResetCmsDefaults");
    if (btnResetCms) {
      btnResetCms.addEventListener("click", () => {
        Store.resetDefaultCmsItems();
        showToast(tr("toast_saved", lang));
        renderCms(container);
      });
    }

    document.getElementById("btnAddCmsItem").addEventListener("click", () => {
      openCmsItemForm({ groupType: curGroup, onSaved: () => renderCms(container) });
    });

    container.querySelectorAll("[data-cms-page]").forEach((button) => {
      button.addEventListener("click", () => {
        cmsGroupFilter = button.dataset.cmsPage;
        renderCms(container);
      });
    });

    container.querySelectorAll("[data-edit-cms]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-edit-cms");
        const item = isPresetGroup
          ? cmsGroupItems("micro_preset").find((x) => x.id === id)
          : Store.listCmsItems("all").find((x) => x.id === id);
        if (!item) return;
        openCmsItemForm({ groupType: isPresetGroup ? "micro_preset" : item.group_type, item, onSaved: () => renderCms(container) });
      });
    });

    container.querySelectorAll("[data-del-cms]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-cms");
        if (isPresetGroup) {
          if (!window.confirm(tr("confirm_delete", lang))) return;
          saveMicroPresets(getMicroPresets().filter((preset) => preset.id !== id));
          showToast(tr("micro_preset_removed_toast", lang));
          renderCms(container);
          return;
        }
        if (window.confirm(tr("confirm_delete", lang))) {
          const items = Store.listCmsItems("all");
          const index = items.findIndex((item) => item.id === id);
          const item = index >= 0 ? items[index] : null;
          const snapshot = cloneUndoSnapshot(item);
          const affectedAccounts = item && item.group_type === "account"
            ? Store.listTransactions().filter((tx) => tx.account === item.code).map((tx) => ({ id: tx.id, account: tx.account }))
            : [];
          try { Store.deleteCmsItem(id); } catch (error) { alert(tr(error.message, lang)); return; }
          renderCms(container);
          showUndoDelete(() => { if (snapshot) Store.restoreCmsItem(snapshot, index, affectedAccounts); }, lang);
        }
      });
    });
  }

  // --- 2. Transactions View ---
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
        `<option value="${c.id}" ${txFilters.category === c.id ? "selected" : ""}>${c.icon} ${c[lang]}</option>`
    )
  ].join("");

  const accOptions = [
    `<option value="all">${tr("filter_all_accs", lang)}</option>`,
    ...ACCOUNTS.map(
      (a) =>
        `<option value="${escapeHtml(a.id)}" ${txFilters.account === a.id ? "selected" : ""}>${a.icon} ${escapeHtml(a[lang])}</option>`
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
          <span class="search-icon" aria-hidden="true">⌕</span>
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
          <button class="pill-btn ${txFilters.tx_type === "all" ? "active" : ""}" data-type-pill="all">
            ${tr("filter_all", lang)}
          </button>
          <button class="pill-btn ${txFilters.tx_type === "expense" ? "active" : ""}" data-type-pill="expense">
            − ${tr("filter_expense", lang)}
          </button>
          <button class="pill-btn ${txFilters.tx_type === "income" ? "active" : ""}" data-type-pill="income">
            + ${tr("filter_income", lang)}
          </button>
          <button class="pill-btn ${txFilters.tx_type === "micro" ? "active" : ""}" data-type-pill="micro">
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
// --- 3. Currency ↔ Currency & Gold Converter (with Free Live API) ---
  // Every amount goes through one unit graph (see js/currency-converter.js):
  // the currency you have, the currency you want and Toman are all just units
  // with a Toman rate, so "100 JPY → EUR" and "100 JPY → Toman" can never
  // disagree. Toman is offered as a regular unit in both pickers and is the
  // default target, which keeps the familiar "foreign → Toman" flow one tap away.
  function renderConverter(container) {
    const lang = getLang();
    const currencies = Store.getCurrencies();
    const settings = Store.getSettings();
    const units = AppCurrency.buildUnits(currencies);
    const masked = getMasked();
    const firstPriced = units.find(u => u.hasRate) || units[0];

    // A selection can vanish when a backup/import replaces the rate table, so
    // both codes are checked against the units that exist right now.
    if (!AppCurrency.findUnit(units, converterState.from)) converterState.from = firstPriced.code;
    if (!AppCurrency.findUnit(units, converterState.to) || converterState.to === converterState.from) {
      converterState.to = converterState.from === "IRT" ? firstPriced.code : "IRT";
    }
    const amountValue = Number(converterState.amount);
    converterState.amount = Number.isFinite(amountValue) && amountValue > 0 ? amountValue : 0;

    const unitName = (unit) => (lang === "fa" ? unit.name_fa : unit.name_en);
    // The closed picker shows the selected option's own text, so its label stays
    // short (flag + code) and the full localised name is printed under the
    // number. Long names like "ین ژاپن (هر ۱ ین)" would otherwise be clipped.
    const optionHtml = (selected) => units.map(u => {
      const label = u.flag ? `${u.flag} ${u.code}` : u.code;
      // A unit with no saved rate is still listed, but marked.
      const note = u.hasRate ? "" : ` — ${tr("conv_no_rate", lang).replace("{code}", u.code)}`;
      return `<option value="${u.code}" ${u.code === selected ? "selected" : ""}>${escapeHtml(label + note)}</option>`;
    }).join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("tab_converter", lang), sub: tr("more_converter_sub", lang), backTo: "more", lang, titleId: "convPageTitle" })}
      <section class="ios-card conv-card">
        <div class="card-header conv-card-head">
          <h3 class="card-title">${tr("conv_pair_title", lang)}</h3>
          <button class="btn-secondary btn-compact conv-refresh" id="btnFetchLiveRates">${tr("conv_live_btn", lang)}</button>
        </div>
        <p class="conv-updated" id="liveRateStatus">${tr("conv_last_update", lang)} ${escapeHtml(settings.last_rate_update || "—")}</p>

        <div class="conv-pair">
          <div class="conv-leg conv-leg-from">
            <div class="conv-leg-head">
              <label class="form-label" for="convFromAmount">${tr("conv_you_have", lang)}</label>
              <select class="ios-select conv-currency" id="convFromCurrency" aria-label="${tr("conv_from_lbl", lang)}">${optionHtml(converterState.from)}</select>
            </div>
            <input type="text" inputmode="decimal" class="ios-input conv-amount nazanin-num" id="convFromAmount"
                   value="${converterState.amount ? formatNumber(converterState.amount, "en", 8) : ""}"
                   placeholder="0" autocomplete="off" enterkeyhint="done" aria-label="${tr("conv_you_have", lang)}" />
            <p class="conv-leg-name" id="convFromName"></p>
          </div>

          <div class="conv-swap-row">
            <button type="button" class="conv-swap-btn" id="btnSwapCurrencies" aria-label="${tr("conv_swap", lang)}" title="${tr("conv_swap", lang)}">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4"/><path d="M3 8h13a4 4 0 0 1 0 8h-1"/><path d="m17 20 4-4-4-4"/><path d="M21 16H8a4 4 0 0 1 0-8h1"/></svg>
              <span>${tr("conv_swap", lang)}</span>
            </button>
          </div>

          <div class="conv-leg conv-leg-to">
            <div class="conv-leg-head">
              <label class="form-label" for="convToResult">${tr("conv_you_get", lang)}</label>
              <select class="ios-select conv-currency" id="convToCurrency" aria-label="${tr("conv_to_lbl", lang)}">${optionHtml(converterState.to)}</select>
            </div>
            <output class="conv-amount conv-result nazanin-num is-empty" id="convToResult" aria-live="polite" for="convFromAmount">—</output>
            <p class="conv-leg-name" id="convToName"></p>
          </div>
        </div>

        <p class="conv-rate-line" id="convRateLine" hidden></p>
        <p class="conv-words" id="convResultWords" hidden></p>
        <p class="conv-no-rate notice-inline" id="convNoRate" data-notice role="status" hidden></p>
      </section>

      <section class="ios-card conv-others-card">
        <div class="card-header">
          <h3 class="card-title">${tr("conv_other_title", lang)}</h3>
        </div>
        <div class="conv-others" id="convOthers"></div>
        <p class="conv-hint">${tr("conv_rate_hint", lang)}</p>
      </section>`;

    const input = document.getElementById("convFromAmount");
    const fromSelect = document.getElementById("convFromCurrency");
    const toSelect = document.getElementById("convToCurrency");
    const resultEl = document.getElementById("convToResult");
    const rateLine = document.getElementById("convRateLine");
    const wordsEl = document.getElementById("convResultWords");
    const noRate = document.getElementById("convNoRate");
    const othersEl = document.getElementById("convOthers");

    const unitLabel = (code) => {
      const unit = AppCurrency.findUnit(units, code);
      if (!unit) return code;
      return `${unit.flag ? `${unit.flag} ` : ""}${unitName(unit)}`;
    };

    // Amounts read at the precision people quote them in: whole Toman, two
    // decimals for normal money, more only when the number is tiny.
    const showAmount = (value, code) => {
      if (masked) return "••••••";
      const num = Number(value);
      if (!(num > 0)) return formatNumber(0, lang);
      const decimals = code === "IRT" ? 0 : AppCurrency.decimalsFor(num);
      return formatNumber(num, lang, decimals);
    };

    // A twelve-digit Toman total does not fit at 30px; step the type down rather
    // than letting the number run under the clear (×) button or overflow.
    const fitAmount = (el) => {
      if (!el) return;
      const length = String(el.textContent || el.value || "").replace(/[^0-9]/g, "").length;
      el.classList.toggle("is-long", length > 12 && length <= 15);
      el.classList.toggle("is-longer", length > 15);
    };

    function recalculate() {
      const amount = AppCurrency.parseAmount(input.value);
      converterState.amount = amount;
      const converted = AppCurrency.convertAmount(units, {
        from: converterState.from,
        to: converterState.to,
        amount
      });
      const fromUnit = AppCurrency.findUnit(units, converterState.from);
      const toUnit = AppCurrency.findUnit(units, converterState.to);
      const fromName = document.getElementById("convFromName");
      const toName = document.getElementById("convToName");
      if (fromName) fromName.textContent = fromUnit ? unitName(fromUnit) : "";
      if (toName) toName.textContent = toUnit ? unitName(toUnit) : "";
      // The page heading names the pair on show — "Convert Japanese Yen to
      // Toman" — so the page says what it is about without reading the card,
      // and a swapped pair or a new target renames the page as it happens.
      const titleEl = document.getElementById("convPageTitle");
      if (titleEl) {
        const shortName = (unit) => (unit ? unitName(unit).replace(/\s*\([^)]*\)\s*$/, "") : "");
        const pairTitle = tr("conv_page_title", lang)
          .replace("{from}", escapeHtml(shortName(fromUnit)))
          .replace("{to}", escapeHtml(shortName(toUnit)));
        titleEl.innerHTML = pairTitle;
        document.title = `${titleEl.textContent} · ${tr("app_title", lang)}`;
      }
      const missing = [fromUnit, toUnit].filter(unit => !unit || !unit.hasRate).map(unit => unit ? unit.code : "");
      const ready = missing.length === 0;
      const hasAmount = amount > 0;

      // The picker on the same line already names the currency, so the answer
      // is just the number — no "100 JPY JPY" when the unit is obvious.
      resultEl.textContent = ready && hasAmount ? showAmount(converted.total, converterState.to) : "—";
      resultEl.classList.toggle("is-empty", !(ready && hasAmount));
      resultEl.dataset.value = ready && hasAmount ? String(converted.total) : "";

      if (ready) {
        // "1 JPY = 0.005805 EUR" — the live title, in whichever direction the
        // pair points, so it always says what one unit of the left side buys.
        const rate = formatNumber(converted.rate, lang, AppCurrency.decimalsFor(converted.rate));
        rateLine.innerHTML = escapeHtml(tr("conv_rate_line", lang))
          .replace("{from}", escapeHtml(converterState.from))
          .replace("{rate}", escapeHtml(rate))
          .replace("{to}", escapeHtml(converterState.to));
        rateLine.title = `${unitLabel(converterState.from)} → ${unitLabel(converterState.to)}`;
        rateLine.hidden = false;
      } else {
        rateLine.hidden = true;
      }

      // The words preview only makes sense for a Toman amount; reading a foreign
      // currency out in Toman words would be a confident wrong number.
      const toToman = converterState.to === "IRT";
      wordsEl.textContent = toToman && ready && hasAmount && !masked ? tomanToWords(Math.round(converted.total), lang) : "";
      wordsEl.hidden = !wordsEl.textContent;

      noRate.hidden = ready;
      if (!ready) noRate.textContent = tr("conv_no_rate", lang).replace("{code}", missing[0]);
      fitAmount(input);
      fitAmount(resultEl);

      // "And the same amount in…": one tappable row per unit, so the answer for
      // the Toman and USD equivalents is visible without touching a picker.
      // Toman and the dollar come first: "what is this in Toman, and in
      // dollars?" is the question the pair leaves open most of the time.
      const head = ["IRT", "USD"];
      const rows = converted.all
        .filter(row => row.code !== converterState.to)
        .sort((a, b) => {
          const ai = head.indexOf(a.code);
          const bi = head.indexOf(b.code);
          return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
        });
      othersEl.innerHTML = rows
        .map(row => {
          const unit = AppCurrency.findUnit(units, row.code);
          const name = unit ? unitName(unit) : row.code;
          const valueHtml = row.rate > 0 && hasAmount
            ? `${showAmount(row.value, row.code)} <small>${row.code}</small>`
            : "—";
          const readable = `${name}: ${row.rate > 0 && hasAmount ? `${showAmount(row.value, row.code)} ${row.code}` : "—"}`;
          return `<div class="conv-other-row" data-conv-set="${row.code}" role="button" tabindex="0" aria-label="${escapeHtml(readable)}">
            <span class="conv-other-name"><span class="conv-other-flag" aria-hidden="true">${unit && unit.flag ? unit.flag : ""}</span>${escapeHtml(name)}</span>
            <span class="conv-other-value nazanin-num">${valueHtml}</span>
          </div>`;
        })
        .join("") + (AppCurrency.findUnit(units, "GOLD18") ? `<p class="conv-hint">${tr("conv_gold_warn", lang)}</p>` : "");
    }

    let typing = null;
    input.addEventListener("input", () => {
      formatAmountTyping(input);
      // Reformatting on every keystroke is already cheap; the tiny delay just
      // keeps a long paste or an autocorrect burst from re-rendering per letter.
      clearTimeout(typing);
      typing = setTimeout(recalculate, 60);
    });
    input.addEventListener("change", recalculate);
    input.addEventListener("blur", recalculate);

    // Choosing the currency that is already on the other side swaps the pair
    // instead of leaving the same unit on both lines.
    fromSelect.addEventListener("change", () => {
      if (fromSelect.value === converterState.to) return swap();
      converterState.from = fromSelect.value;
      recalculate();
    });
    toSelect.addEventListener("change", () => {
      if (toSelect.value === converterState.from) return swap();
      converterState.to = toSelect.value;
      recalculate();
    });

    function swap() {
      const swapped = AppCurrency.swapPair(
        { from: converterState.from, to: converterState.to, amount: AppCurrency.parseAmount(input.value) },
        units
      );
      converterState.from = swapped.from;
      converterState.to = swapped.to;
      converterState.amount = swapped.amount;
      fromSelect.value = swapped.from;
      toSelect.value = swapped.to;
      input.value = swapped.amount ? formatNumber(swapped.amount, "en", 8) : "";
      recalculate();
      try { input.focus({ preventScroll: true }); } catch (_) {}
    }
    document.getElementById("btnSwapCurrencies").addEventListener("click", swap);

    // Tapping a row in "the same amount elsewhere" makes that currency the
    // target on top, so the pair follows what the user is curious about.
    const pickRow = (event) => {
      const row = event.target && event.target.closest ? event.target.closest("[data-conv-set]") : null;
      if (!row) return;
      const code = row.getAttribute("data-conv-set");
      if (!code || code === converterState.from) return;
      converterState.to = code;
      toSelect.value = code;
      recalculate();
      const card = container.querySelector(".conv-card");
      if (card && typeof card.scrollIntoView === "function") card.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    othersEl.addEventListener("click", pickRow);
    othersEl.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        pickRow(event);
      }
    });

    document.getElementById("btnFetchLiveRates").addEventListener("click", async () => {
      setButtonLoading(document.getElementById("btnFetchLiveRates"), true);
      document.getElementById("liveRateStatus").textContent = tr("conv_live_fetching", lang);
      try {
        const result = await Store.fetchLiveExchangeRates();
        showToast(tr(result.ok ? "conv_live_success" : "conv_live_err", lang));
      } finally { if (currentTab === "converter") renderConverter(container); }
    });

    bindGoTabs(container);
    recalculate();
  }

  function askBackupPassword(confirmPassword = false) {
    const lang = getLang();
    const backdrop = document.getElementById("txModalBackdrop");
    const sheet = document.getElementById("txModalSheet");
    return new Promise(resolve => {
      backdrop.classList.add("open");
      sheet.innerHTML = `<div class="sheet-handle"></div><h3>${tr("backup_password", lang)}</h3>
        <p>${tr("backup_password_hint", lang)}</p>
        <label for="backupPassword">${tr("backup_password", lang)}</label><input type="password" class="ios-input" autocomplete="off" id="backupPassword" />
        ${confirmPassword ? `<label for="backupConfirm">${tr("backup_confirm", lang)}</label><input type="password" class="ios-input" autocomplete="off" id="backupConfirm" />` : ""}
        <div class="quick-actions-row"><button class="btn-primary" id="backupProceed">${tr("btn_save", lang)}</button><button class="btn-secondary" id="backupCancel">${tr("btn_cancel", lang)}</button></div>`;
      function finish(value) {
        backdrop.removeEventListener("click", outside);
        document.removeEventListener("keydown", escape);
        closeTransactionModal();
        resolve(value);
      }
      function outside(event) { if (event.target === backdrop) finish(null); }
      function escape(event) { if (event.key === "Escape") finish(null); }
      backdrop.addEventListener("click", outside);
      document.addEventListener("keydown", escape);
      document.getElementById("backupCancel").onclick = () => finish(null);
      document.getElementById("backupProceed").onclick = () => {
        const password = document.getElementById("backupPassword").value;
        if (confirmPassword && (Array.from(password).length < 8 || password !== document.getElementById("backupConfirm").value)) {
          alert(tr("backup_mismatch", lang)); return;
        }
        finish(password);
      };
      document.getElementById("backupPassword").focus();
    });
  }

  // --- Bank cards: the card face ------------------------------------------
  // The BankCards module holds the bank catalogue and the pure formatting; this
  // half paints it. A saved card is an "account" CMS item, so everything here
  // reads from Store.listCmsItems("account").
  const BankCards = window.AppBankCards;

  function favoriteCardId() {
    return Store.getSettings().favorite_card_id || "";
  }

  function cardFaceHtml(card, lang) {
    const face = BankCards.resolveFace(card);
    const masked = getMasked();
    const isFav = favoriteCardId() === card.id;
    // A number is printed in groups of four; blanks keep the shape when the
    // user only saved a Sheba or an account number.
    const numberText = face.numberGroups === 4 ? BankCards.padGroups(face.number) : face.number;
    const bankLabel = lang === "fa" ? face.bankName : face.bankNameEn || face.bankName;
    const balance = masked ? "••••••" : formatNumber(face.balanceRial, lang);
    const logo = face.logo
      ? `<img class="bank-card-logo" src="${face.logo}" alt="" style="aspect-ratio:${face.logoRatios}">`
      : `<span class="bank-card-initial" aria-hidden="true">${escapeHtml(face.initial)}</span>`;
    return `
      <div class="bank-card bank-card--${face.style}${isFav ? " is-favorite" : ""}" data-bank-card="${escapeHtml(card.id)}">
        <div class="bank-card-top">
          <div class="bank-card-brand">
            ${logo}
            <span class="bank-card-bank">${escapeHtml(bankLabel || tr("bank_cards", lang))}</span>
          </div>
          <span class="bank-card-fav" aria-hidden="true">★</span>
        </div>
        <div class="bank-card-chip" aria-hidden="true"></div>
        <div class="bank-card-number${face.numberGroups === 1 ? " is-iban" : ""}" dir="ltr">${escapeHtml(numberText)}</div>
        <div class="bank-card-balance" dir="ltr">${balance}<small>${lang === "fa" ? "ریال" : "Rial"}</small></div>
        <div class="bank-card-middle" dir="ltr">
          <span class="bank-card-label">${escapeHtml(face.dateLabel)}</span>
          <span class="bank-card-holder">${escapeHtml(face.holder || face.label || "")}</span>
        </div>
      </div>`;
  }

  function bankCardsHtml(lang) {
    const cards = Store.listCmsItems("account").filter((item) => item.code.startsWith("card") || item.card_number || item.iban || item.account_number);
    // The favourite card leads the list, the rest keep their saved order.
    const fav = favoriteCardId();
    const ordered = cards.slice().sort((a, b) => (a.id === fav ? -1 : 0) - (b.id === fav ? -1 : 0));
    return `<section class="ios-card">
      <div class="card-header"><h3 class="card-title">${tr("bank_cards", lang)}</h3>
        <button class="btn-secondary" style="width:auto" id="btnAddBankCard">${tr("card_add", lang)}</button></div>
      <p class="words-preview">${tr("cards_privacy", lang)}</p>
      ${
        ordered.length
          ? ordered
              .map(
                (card) => `
        <div class="bank-card-block" data-card-block="${escapeHtml(card.id)}">
          ${cardFaceHtml(card, lang)}
          <div class="bank-card-tools">
            <button type="button" class="btn-secondary btn-compact" data-copy-bank-card="${escapeHtml(card.id)}">${tr("card_share", lang)}</button>
            <button type="button" class="btn-ghost btn-compact bank-card-fav-btn" data-fav-bank-card="${escapeHtml(card.id)}" aria-pressed="${favoriteCardId() === card.id}">${tr(favoriteCardId() === card.id ? "card_fav_on" : "card_fav_set", lang)}</button>
            <button type="button" class="btn-ghost btn-compact" data-edit-bank-card="${escapeHtml(card.id)}">${tr("btn_edit", lang)}</button>
            <button type="button" class="btn-ghost btn-compact text-danger" data-delete-bank-card="${escapeHtml(card.id)}">${tr("btn_delete", lang)}</button>
          </div>
        </div>`
              )
              .join("")
          : `<p>${tr("cards_empty", lang)}</p>`
      }
    </section>`;
  }

  function bindBankCards(container, lang) {
    document.getElementById("btnAddBankCard").addEventListener("click", () => openBankCardModal());

    container.querySelectorAll("[data-copy-bank-card]").forEach((button) =>
      button.addEventListener("click", () => openCopyCardWindow(button.dataset.copyBankCard, lang))
    );

    container.querySelectorAll("[data-fav-bank-card]").forEach((button) =>
      button.addEventListener("click", async () => {
        const id = button.dataset.favBankCard;
        // Tapping the star of the card that already holds it clears it.
        const next = favoriteCardId() === id ? "" : id;
        Store.updateSetting("favorite_card_id", next);
        try { await Store.flush(); } catch (_) {}
        renderCards(container);
        showToast(tr(next ? "card_fav_toast_on" : "card_fav_toast_off", lang));
      })
    );

    container.querySelectorAll("[data-edit-bank-card]").forEach((button) => button.addEventListener("click", () => openBankCardModal(button.dataset.editBankCard)));

    container.querySelectorAll("[data-delete-bank-card]").forEach((button) => button.addEventListener("click", () => {
      if (!confirm(tr("confirm_delete", lang))) return;
      const id = button.dataset.deleteBankCard;
      const items = Store.listCmsItems("all");
      const index = items.findIndex((item) => item.id === id);
      const item = index >= 0 ? items[index] : null;
      const snapshot = cloneUndoSnapshot(item);
      const affectedAccounts = item
        ? Store.listTransactions().filter((tx) => tx.account === item.code).map((tx) => ({ id: tx.id, account: tx.account }))
        : [];
      try { Store.deleteCmsItem(id); }
      catch (error) { alert(tr(error.message, lang)); return; }
      // A deleted favourite must not leave the star pointing at nothing.
      if (favoriteCardId() === id) Store.updateSetting("favorite_card_id", "");
      renderCards(container);
      showUndoDelete(() => { if (snapshot) Store.restoreCmsItem(snapshot, index, affectedAccounts); }, lang);
    }));
  }

  // The share button: pick which fields to copy, then copy them as one block.
  // Copying is done from an explicit list instead of guessing, so a number
  // always lands on the clipboard as digits and a Sheba in upper case.
  function openCopyCardWindow(id, lang) {
    const card = Store.listCmsItems("account").find((item) => item.id === id);
    if (!card) return;
    const fields = BankCards.copyableFields(card, lang);
    const sheet = document.getElementById("txModalSheet");
    document.getElementById("txModalBackdrop").classList.add("open");
    // Everything except the balance starts selected: those are the fields
    // people paste into a form. The balance is money, so it is opt-in.
    const selected = new Set(fields.filter((field) => field.key !== "balance_rial").map((field) => field.key));
    const display = (field) => {
      if (field.key === "card_number") return BankCards.groupDigits(field.value);
      if (field.key === "balance_rial") return `${formatNumber(Number(field.value), lang)} ${lang === "fa" ? "ریال" : "Rial"}`;
      return field.value;
    };

    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="card-header">
        <h3 class="card-title">${escapeHtml(tr("card_share", lang))}</h3>
        <button type="button" class="icon-pill-btn" id="btnCloseCopyCard" aria-label="${escapeHtml(tr("btn_cancel", lang))}">✕</button>
      </div>
      <p class="words-preview">${escapeHtml(tr("card_copy_hint", lang))}</p>
      <div class="copy-field-list" role="group" aria-label="${escapeHtml(tr("card_share", lang))}">
        ${fields
          .map(
            (field) => `<button type="button" class="copy-field" data-copy-field="${escapeHtml(field.key)}" aria-pressed="${selected.has(field.key)}">
          <span class="copy-field-tick" aria-hidden="true">✓</span>
          <span class="copy-field-body"><strong>${escapeHtml(tr(field.labelKey, lang))}</strong><span>${escapeHtml(display(field))}</span></span>
        </button>`
          )
          .join("")}
      </div>
      <div class="quick-actions-row">
        <button type="button" class="btn-primary" id="btnDoCopyCard">${escapeHtml(tr("card_copy_action", lang))}</button>
        <button type="button" class="btn-secondary" id="btnCancelCopyCard">${escapeHtml(tr("btn_cancel", lang))}</button>
      </div>
      <div class="words-preview" style="margin-top:10px;">${escapeHtml(tr("card_copy_single_hint", lang))}</div>`;

    const close = () => closeTransactionModal();
    document.getElementById("btnCloseCopyCard").addEventListener("click", close);
    document.getElementById("btnCancelCopyCard").addEventListener("click", close);
    sheet.querySelectorAll("[data-copy-field]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.copyField;
        if (selected.has(key)) selected.delete(key);
        else selected.add(key);
        button.setAttribute("aria-pressed", String(selected.has(key)));
      });
    });

    // A long press (or a plain tap on the value line) copies that one field:
    // the whole point of this window is that picking one thing is one tap.
    sheet.querySelectorAll(".copy-field-body span").forEach((valueEl) => {
      valueEl.addEventListener("click", async (event) => {
        event.stopPropagation();
        const key = valueEl.closest("[data-copy-field]").dataset.copyField;
        const field = fields.find((entry) => entry.key === key);
        if (!field) return;
        await copyText(field.value, lang);
      });
    });

    document.getElementById("btnDoCopyCard").addEventListener("click", async () => {
      const picked = fields.filter((field) => selected.has(field.key));
      if (!picked.length) {
        showToast(tr("card_copy_none", lang));
        return;
      }
      // One picked field is copied as the bare value, so it pastes straight
      // into a form. Several are copied with their labels, one per line, so the
      // message still says which number is which.
      const text = picked.length === 1
        ? picked[0].value
        : picked.map((field) => `${tr(field.labelKey, lang)}: ${display(field)}`).join("\n");
      const ok = await copyText(text, lang);
      if (ok) {
        close();
        showToast(tr("card_copied", lang));
      }
    });
  }

  async function copyText(text, lang) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        return true;
      }
      throw new Error("no clipboard");
    } catch (_) {
      // Older browsers and non-secure origins: a hidden field still works.
      try {
        const holder = document.createElement("textarea");
        holder.value = text;
        holder.setAttribute("readonly", "");
        holder.style.position = "fixed";
        holder.style.opacity = "0";
        document.body.appendChild(holder);
        holder.select();
        document.execCommand("copy");
        holder.remove();
        return true;
      } catch (_) {
        showToast(tr("card_copy_failed", lang));
        return false;
      }
    }
  }

  function openBankCardModal(id = null) {
    const lang = getLang();
    const card = Store.listCmsItems("account").find((item) => item.id === id) || {};
    const fields = [["name_fa", "card_name"], ["bank_name", "bank_name"], ["card_holder", "card_holder"], ["card_number", "card_number"], ["iban", "iban"], ["account_number", "account_number"]];
    const sheet = document.getElementById("txModalSheet");
    document.getElementById("txModalBackdrop").classList.add("open");
    // The bank decides the card's artwork, so it is picked from a list rather
    // than typed. "Other" keeps a free text box for any other bank.
    const knownBank = BankCards.findBank(card.bank_name);
    const bankChoices = BankCards.BANKS
      .map((bank) => `<button type="button" class="chip-btn${knownBank && knownBank.id === bank.id ? " active" : ""}" data-bank-choice="${bank.id}">${escapeHtml(lang === "fa" ? bank.name_fa : bank.name_en)}</button>`)
      .join("");
    const otherActive = card.bank_name && !knownBank;
    sheet.innerHTML = `<div class="sheet-handle"></div><h3>${tr("bank_cards", lang)}</h3>
      <p class="words-preview">${tr("cards_privacy", lang)}</p>
      <div class="form-group">
        <label class="form-label" for="bank_name">${tr("card_bank_pick", lang)}</label>
        <div class="filter-pills" role="group" aria-label="${escapeHtml(tr("card_bank_pick", lang))}">
          ${bankChoices}
          <button type="button" class="chip-btn${otherActive ? " active" : ""}" data-bank-choice="other">${tr("card_bank_other", lang)}</button>
        </div>
        <input class="ios-input" id="bank_bank_name" value="${escapeHtml(card.bank_name || "")}" placeholder="${tr("bank_name", lang)}" autocomplete="off" ${knownBank || !otherActive ? "hidden" : ""} />
      </div>
      ${fields.filter(([key]) => key !== "bank_name").map(([key, label]) => `<div class="form-group"><label class="form-label" for="bank_${key}">${tr(label, lang)}</label>
        <input class="ios-input" id="bank_${key}" value="${escapeHtml(card[key] || "")}" placeholder="${tr(label, lang)}" autocomplete="off" ${["card_number", "account_number"].includes(key) ? 'inputmode="numeric" dir="ltr"' : key === "iban" ? 'dir="ltr"' : ""} /></div>`).join("")}
      <div class="form-group"><label class="form-label" for="bank_balance_rial">${tr("card_balance", lang)}${card.id ? "" : " *"}</label>
        <input class="ios-input nazanin-num" id="bank_balance_rial" inputmode="numeric" dir="ltr" autocomplete="off" value="${card.id ? Number(card.balance_rial || 0).toLocaleString("en-US") : ""}" placeholder="${tr("card_balance", lang)}" ${card.id ? "" : 'required aria-required="true"'} />
        <div class="words-preview">${tr("card_balance_hint", lang)}</div></div>
      <div class="quick-actions-row"><button class="btn-primary" id="btnSaveBankCard">${tr("btn_save", lang)}</button><button class="btn-secondary" id="btnCancelBankCard">${tr("btn_cancel", lang)}</button></div>`;
    document.getElementById("btnCancelBankCard").addEventListener("click", closeTransactionModal);

    // A picked bank writes its own name into the field the store reads, and the
    // free text box only appears for "Other".
    const bankNameInput = document.getElementById("bank_bank_name");
    let pickedBank = knownBank ? knownBank.id : otherActive ? "other" : "";
    if (knownBank) bankNameInput.value = knownBank.name_fa;
    sheet.querySelectorAll("[data-bank-choice]").forEach((chip) => {
      chip.addEventListener("click", () => {
        pickedBank = chip.dataset.bankChoice;
        sheet.querySelectorAll("[data-bank-choice]").forEach((other) => other.classList.toggle("active", other === chip));
        const bank = BankCards.BANKS.find((entry) => entry.id === pickedBank);
        if (bank) {
          bankNameInput.value = bank.name_fa;
          bankNameInput.hidden = true;
        } else {
          bankNameInput.hidden = false;
          bankNameInput.focus();
        }
      });
    });

    const balanceInput = document.getElementById("bank_balance_rial");
    balanceInput.addEventListener("input", () => formatAmountTyping(balanceInput));
    document.getElementById("btnSaveBankCard").addEventListener("click", async () => {
      const data = Object.fromEntries(fields.map(([key]) => [key, document.getElementById(`bank_${key}`).value.trim()]));
      data.bank_name = bankNameInput.value.trim();
      const rawBalance = toEnglishDigits(balanceInput.value).replace(/,/g, "").trim();
      if (!card.id && rawBalance === "") { markFieldError(balanceInput); alert(tr("card_balance_required", lang)); balanceInput.focus(); return; }
      let balance_rial;
      if (rawBalance !== "") {
        const parsedBalance = Number(rawBalance);
        if (!Number.isFinite(parsedBalance) || parsedBalance < 0) { markFieldError(balanceInput); alert(tr("card_balance_invalid", lang)); balanceInput.focus(); return; }
        balance_rial = Math.round(parsedBalance);
      }
      try { Store.saveBankCard({ ...data, ...(balance_rial !== undefined ? { balance_rial } : {}), id: card.id, code: card.code, name_en: data.name_fa }); }
      catch (error) { alert(tr(error.message, lang)); return; }
      const saveButton = document.getElementById("btnSaveBankCard");
      setButtonLoading(saveButton, true);
      try { await Store.flush(); } catch (_) { setButtonLoading(saveButton, false); return; }
      closeTransactionModal();
      renderCurrentTab();
      showToast(tr("toast_saved", lang));
    });
  }

  // --- 4. Goals (dock tab) ---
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
                  ${g.icon || "◎"}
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
        ${goalsCardsHtml || `<div class="ios-card empty-state"><div class="empty-icon" aria-hidden="true">◎</div><h3>${tr("empty_goals_title", lang)}</h3><p>${tr("empty_goals_body", lang)}</p></div>`}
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

  // --- 5. Spending Reports (More sub-page) ---
  function renderReports(container) {
    const lang = getLang();
    const summary = Store.getSummary();
    const masked = getMasked();
    const totalExp = Math.max(summary.total_expense, 1);

    const catRows = Object.entries(summary.by_category)
      .sort((a, b) => b[1] - a[1])
      .map(([catId, amt]) => {
        const meta = getCategoryMeta(catId);
        const pct = Math.round((amt / totalExp) * 100);
        return `
          <div style="margin-bottom:13px;">
            <div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;margin-bottom:7px;">
              <span>${meta.icon} <strong>${meta[lang]}</strong></span>
              <span class="nazanin-num" style="font-weight:650;">${money(amt, lang)} (${formatNumber(pct, lang)}%)</span>
            </div>
            <div class="progress-track" style="margin:0;">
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
          <div class="fx-row-card">
            <span><strong style="color:${meta.color}">${meta[lang]}</strong></span>
            <span class="nazanin-num"><strong>${money(amt, lang)}</strong> (${formatNumber(pct, lang)}%)</span>
          </div>
        `;
      })
      .join("");

    const accRows = Object.entries(summary.by_account)
      .map(([accId, st]) => {
        const meta = getAccountMeta(accId);
        return `
          <div class="fx-row-card">
            <div>
              <div class="fx-name">${meta.icon} ${escapeHtml(meta[lang])}</div>
              <div class="fx-rate-sub nazanin-num">
                ${masked ? "••••••" : `+${formatNumber(st.income, lang)} | -${formatNumber(st.expense, lang)}`}
              </div>
            </div>
            <div class="fx-equiv-val" style="color:${st.balance >= 0 ? "var(--income)" : "var(--expense)"}">
              ${money(st.balance, lang)}
            </div>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("reports_title", lang), sub: tr("reports_subtitle", lang), backTo: "more", lang })}

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("analytics_by_cat", lang)}</h3>
        </div>
        ${catRows || `<div style="color:var(--text-secondary)">${tr("empty_tx", lang)}</div>`}
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("analytics_by_nec", lang)}</h3>
        </div>
        ${necRows}
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("analytics_by_acc", lang)}</h3>
        </div>
        ${accRows}
      </div>
    `;

    bindGoTabs(container);
  }

  // --- 6. Bank Cards (More sub-page) ---
  function renderCards(container) {
    const lang = getLang();
    container.innerHTML = `
      ${pageHeadHtml({ title: tr("bank_cards", lang), sub: tr("cards_page_sub", lang), backTo: "more", lang })}
      ${bankCardsHtml(lang)}
    `;
    bindGoTabs(container);
    bindBankCards(container, lang);
  }

  // --- 7. Backup & Data (More sub-page) ---
  // The backup page has two halves and they no longer share one long scroll:
  // transferring the data (export/import) and maintaining it (refresh, sample
  // data, reset) each get a tab, like the data manager's model tabs.
  let backupPage = "transfer";

  function renderBackup(container) {
    const lang = getLang();
    const page = backupPage === "maintenance" ? "maintenance" : "transfer";
    const tabBtn = (id, label) =>
      `<button type="button" role="tab" aria-selected="${page === id}" class="chip-btn ${page === id ? "active" : ""}" data-backup-page="${id}">${label}</button>`;

    const transferHtml = `
      <div class="ios-card" id="backupTransferCard">
        <div class="card-header">
          <h3 class="card-title">${tr("settings_sync_title", lang)}</h3>
        </div>
        <p class="card-desc">${tr("backup_transfer_hint", lang)}</p>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button class="btn-primary" id="btnExportJson">${tr("btn_export_json", lang)}</button>
          <button class="btn-secondary" id="btnImportJsonTrigger">${tr("btn_import_json", lang)}</button>
          <input type="file" id="jsonFileInput" accept=".json,application/json" style="display:none;" />
          <button class="btn-secondary" id="btnExportCsv">${tr("btn_export_csv", lang)}</button>
        </div>
      </div>`;

    const maintenanceHtml = `
      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("backup_refresh_title", lang)}</h3>
        </div>
        <p class="card-desc">${tr("backup_refresh_desc", lang)}</p>
        <button class="btn-secondary" id="btnUpdateDataSettings">${tr("btn_update_data", lang)}</button>
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("data_danger_title", lang)}</h3>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button class="btn-secondary" id="btnResetDemo">${tr("btn_reset_demo", lang)}</button>
          <button class="btn-danger-soft" id="btnClearAll">${tr("btn_clear_all", lang)}</button>
        </div>
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("reset_title", lang)}</h3>
        </div>
        <p class="card-desc">${tr("reset_desc", lang)}</p>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <label class="form-label">${tr("reset_pick_title", lang)}</label>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <label class="form-label">${tr("reset_pick_desc", lang)}</label>
            <select class="ios-select" id="txResetRange">
              <option value="week">${tr("reset_pick_week", lang)}</option>
              <option value="month">${tr("reset_pick_month", lang)}</option>
              <option value="year">${tr("reset_pick_year", lang)}</option>
            </select>
            <select class="ios-select" id="txResetPeriod"></select>
            <div style="display:flex;gap:8px;justify-content:flex-end;">
              <button type="button" class="btn-secondary btn-compact" id="txResetCancel">${tr("reset_pick_cancel", lang)}</button>
              <button type="button" class="btn-danger-soft btn-compact" id="txResetConfirm">${tr("reset_pick_choose", lang)}</button>
            </div>
          </div>
        </div>
      </div>`;

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("backup_title", lang), sub: tr("backup_subtitle", lang), backTo: "more", lang })}
      <div class="cms-subnav" role="tablist" aria-label="${tr("backup_title", lang)}">
        ${tabBtn("transfer", tr("backup_tab_transfer", lang))}
        ${tabBtn("maintenance", tr("backup_tab_maintenance", lang))}
      </div>
      ${page === "transfer" ? transferHtml : maintenanceHtml}
    `;

    bindGoTabs(container);

    container.querySelectorAll("[data-backup-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        backupPage = btn.getAttribute("data-backup-page");
        renderBackup(container);
      });
    });

    const btnUpdate = document.getElementById("btnUpdateDataSettings");
    if (btnUpdate) {
      btnUpdate.addEventListener("click", () => {
        Store.updateAndSyncAllData();
        showToast(tr("toast_data_updated", lang));
        renderBackup(container);
      });
    }

    const btnExportJson = document.getElementById("btnExportJson");
    if (btnExportJson) {
      btnExportJson.addEventListener("click", async () => {
        const password = await askBackupPassword(true);
        if (password === null) return;
        try {
          await Store.flush();
          const content = await window.SecureStorage.encryptBackup(Store.exportJsonBackup(), password);
          downloadBlob(content, "accounting_backup.json", "application/json;charset=utf-8");
        } catch (error) { alert(error.message); }
      });
    }

    const btnImportTrigger = document.getElementById("btnImportJsonTrigger");
    if (btnImportTrigger) {
      btnImportTrigger.addEventListener("click", () => {
        document.getElementById("jsonFileInput").click();
      });
    }

    const jsonInput = document.getElementById("jsonFileInput");
    if (jsonInput) {
      jsonInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
          try {
            const raw = ev.target.result;
            const encrypted = JSON.parse(raw).format === "Accounting-Assistant-Encrypted";
            const password = encrypted ? await askBackupPassword() : null;
            if (encrypted && password === null) return;
            const clear = encrypted ? await window.SecureStorage.decryptBackup(raw, password) : raw;
            Store.importJsonBackup(clear);
            await Store.flush();
            showToast(tr("toast_saved", lang));
            renderBackup(container);
          } catch (err) {
            alert("Invalid JSON backup file: " + err.message);
          }
        };
        reader.readAsText(file);
      });
    }

    const btnExportCsv = document.getElementById("btnExportCsv");
    if (btnExportCsv) {
      btnExportCsv.addEventListener("click", () => {
        if (!confirm(tr("csv_warning", lang))) return;
        const csv = Store.exportCsv();
        downloadBlob(csv, "transactions_toman.csv", "text/csv;charset=utf-8");
      });
    }

    const btnResetDemo = document.getElementById("btnResetDemo");
    if (btnResetDemo) {
      btnResetDemo.addEventListener("click", () => {
        if (!window.confirm(tr("confirm_sample_data", lang))) return;
        Store.loadSampleData();
        showToast(tr("toast_saved", lang));
        renderBackup(container);
      });
    }

    const btnClearAll = document.getElementById("btnClearAll");
    if (btnClearAll) {
      btnClearAll.addEventListener("click", () => {
        if (window.confirm(tr("confirm_delete", lang))) {
          Store.clearAllData();
          renderBackup(container);
        }
      });
    }

    // Reset transactions by selected time period
    const resetRangeSelect = document.getElementById("txResetRange");
    const resetPeriodSelect = document.getElementById("txResetPeriod");

    // Populate period options based on available transaction dates
    const populateResetPeriods = () => {
      if (!resetRangeSelect || !resetPeriodSelect) return;
      const range = resetRangeSelect.value;
      const periods = Store.getAvailablePeriods(range);
      resetPeriodSelect.innerHTML = periods.map((p) => `<option value="${p.value}">${p.label}</option>`).join("");
    };

    if (resetRangeSelect) {
      resetRangeSelect.addEventListener("change", populateResetPeriods);
    }
    populateResetPeriods();

    const txResetCancel = document.getElementById("txResetCancel");
    if (txResetCancel) {
      txResetCancel.addEventListener("click", () => {
        resetPeriodSelect.selectedIndex = 0;
      });
    }

    const txResetConfirm = document.getElementById("txResetConfirm");
    if (txResetConfirm) {
      txResetConfirm.addEventListener("click", () => {
        const periodValue = resetPeriodSelect?.value;
        if (!periodValue) return;
        if (!window.confirm(tr("reset_confirm", lang))) return;
        const range = resetRangeSelect.value;
        const deleted = Store.deleteTransactionsInPeriod(range, periodValue);
        showToast(deleted > 0 ? `${tr("reset_toast", lang)} (${deleted})` : tr("reset_toast", lang));
        renderBackup(container);
      });
    }
  }

  function syncAppearanceControls(container) {
    if (!container) return;
    const mode = getThemeMode();
    const resolvedTheme = getResolvedTheme();
    const paletteId = getUiPaletteId();
    const palette = getPaletteById(paletteId);
    const backgroundId = getUiBackgroundId();
    const customBackground = getCustomBackgroundColor();
    const background = resolveUiBackground(palette, resolvedTheme);
    const surfaceTheme = isLightHex(background) ? "light" : "dark";
    const customAccent = getCustomAccentColor();

    container.querySelectorAll("[data-theme-mode]").forEach((btn) => {
      const selected = btn.getAttribute("data-theme-mode") === mode;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-pressed", String(selected));
    });
    container.querySelectorAll("[data-ui-palette]").forEach((btn) => {
      const id = btn.getAttribute("data-ui-palette");
      const selected = id === paletteId;
      const swatch = UI_PALETTES[id]?.[surfaceTheme];
      btn.setAttribute("aria-pressed", String(selected));
      if (id === CUSTOM_PALETTE_ID) return;
      if (swatch) {
        btn.style.setProperty("--swatch-accent", swatch.accent);
        btn.style.setProperty("--swatch-bg", swatch.bg);
      }
    });
    container.querySelectorAll("[data-ui-background]").forEach((btn) => {
      const id = btn.getAttribute("data-ui-background");
      const selected = id === backgroundId;
      btn.setAttribute("aria-pressed", String(selected));
      if (!btn.classList.contains("theme-swatch-background")) return;
      const tone = backgroundSwatchColors(id, resolvedTheme, palette);
      btn.style.setProperty("--swatch-accent", tone.line);
      btn.style.setProperty("--swatch-bg", tone.bg);
      btn.style.setProperty("--swatch-card", tone.card);
      const hex = btn.querySelector(".theme-swatch-hex");
      if (hex && id !== "custom") hex.textContent = tone.bg;
    });

    const accentInput = container.querySelector("#customAccentColor");
    if (accentInput) accentInput.value = customAccent || getAppliedAccentColor();
    const backgroundInput = container.querySelector("#customBackgroundColor");
    if (backgroundInput) backgroundInput.value = customBackground || background;
    const backgroundHexInput = container.querySelector("#customBackgroundHex");
    if (backgroundHexInput && document.activeElement !== backgroundHexInput) {
      backgroundHexInput.value = customBackground || background;
    }
    const resetAccent = container.querySelector("#btnResetAccent");
    if (resetAccent) resetAccent.disabled = !customAccent;
    const resetBackground = container.querySelector("#btnResetBackground");
    if (resetBackground) resetBackground.disabled = backgroundId === "auto" && !customBackground;

    // Palette tile swatches: the custom tile previews the picked color.
    const customTile = container.querySelector(`[data-ui-palette="${CUSTOM_PALETTE_ID}"]`);
    if (customTile) {
      const previewColor = customAccent || getAppliedAccentColor();
      customTile.style.setProperty("--swatch-accent", previewColor);
      customTile.style.setProperty("--swatch-bg", background);
    }
    container.querySelectorAll("[data-color-preset]").forEach((btn) => {
      btn.classList.toggle("active", normalizeHexColor(btn.getAttribute("data-color-preset"), "") === customAccent);
    });

    const studioRefresh = colorStudioSync.accent;
    if (studioRefresh) studioRefresh();
  }

  // --- 8. Settings (More sub-page) ---

  // Circular HSV color wheel: hue = angle, saturation = distance from center.
  // Lightness comes from the slider below the wheel.
  let colorWheelUnavailable = false;

  // Circular HSV wheel: hue = angle (0deg at 3 o'clock, clockwise), saturation
  // = distance from the center, lightness = the slider value.
  function drawColorWheel(canvas, lightness) {
    if (!canvas || colorWheelUnavailable) return;
    let ctx = null;
    try {
      ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    } catch (_) {
      ctx = null;
    }
    if (!ctx || typeof ctx.createImageData !== "function") {
      // Environments without 2D canvas (jsdom, very old browsers): keep the CSS
      // gradient fallback and skip painting instead of spamming errors.
      colorWheelUnavailable = true;
      return;
    }
    const dpr = Math.max(1, Math.min(2, typeof window !== "undefined" ? Number(window.devicePixelRatio) || 1 : 1));
    const cssSize = (canvas.parentElement && canvas.parentElement.clientWidth) || 220;
    const size = Math.max(160, Math.min(440, Math.round(cssSize * dpr)));
    let image = null;
    try {
      canvas.width = size;
      canvas.height = size;
      image = ctx.createImageData(size, size);
    } catch (_) {
      colorWheelUnavailable = true;
      return;
    }
    if (!image) return;
    const data = image.data;
    const radius = size / 2;
    const light = Math.max(0, Math.min(1, Number(lightness) || 0));
    const radiusSq = radius * radius;
    for (let y = 0; y < size; y++) {
      const dy = y + 0.5 - radius;
      const dySq = dy * dy;
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - radius;
        const distSq = dx * dx + dySq;
        if (distSq > radiusSq) continue;
        const dist = Math.sqrt(distSq);
        const index = (y * size + x) * 4;
        let hue = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (hue < 0) hue += 360;
        const sat = Math.min(1, dist / radius);
        // Inline HSL -> RGB (no allocation) keeps dragging the lightness
        // slider smooth even at retina resolutions.
        const c = (1 - Math.abs(2 * light - 1)) * sat;
        const hp = hue / 60;
        const xx = c * (1 - Math.abs((hp % 2) - 1));
        const m = light - c / 2;
        let r = 0;
        let g = 0;
        let b = 0;
        if (hp < 1) { r = c; g = xx; }
        else if (hp < 2) { r = xx; g = c; }
        else if (hp < 3) { g = c; b = xx; }
        else if (hp < 4) { g = xx; b = c; }
        else if (hp < 5) { r = xx; b = c; }
        else { r = c; b = xx; }
        data[index] = Math.round((r + m) * 255);
        data[index + 1] = Math.round((g + m) * 255);
        data[index + 2] = Math.round((b + m) * 255);
        const edge = radius - dist;
        data[index + 3] = edge < 1 ? Math.max(0, Math.min(255, Math.round(255 * edge))) : 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  // Redraw at most once per animation frame (lightness slider drags).
  function scheduleColorWheel(canvas, lightness) {
    if (!canvas || colorWheelUnavailable) return;
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
      drawColorWheel(canvas, lightness);
      return;
    }
    canvas.dataset.pendingLightness = String(lightness);
    if (canvas.dataset.wheelPending === "true") return;
    canvas.dataset.wheelPending = "true";
    window.requestAnimationFrame(() => {
      canvas.dataset.wheelPending = "false";
      drawColorWheel(canvas, Number(canvas.dataset.pendingLightness) || 0);
    });
  }

  function colorStudioHtml(key, lang, options) {
    const { color, hasCustom, resetLabel, nativeId, resetId } = options;
    const hsl = hexToHsl(color);
    const presets = COLOR_PRESETS.map((hex) => `<button type="button" class="color-preset${hex === color ? " active" : ""}" data-color-preset="${hex}" style="--preset-color:${hex}" aria-label="${tr("theme_color_preset_label", lang)} ${hex}"></button>`).join("");
    return `
      <div class="color-studio" data-color-studio="${key}" data-active="${key === "accent" && isCustomPalette()}">
        <div class="color-studio-head">
          <strong>${tr("theme_custom_color_title", lang)}</strong>
          <small>${tr("theme_custom_color_sub", lang)}</small>
        </div>
        <div class="color-picker">
          <div class="color-wheel-wrap">
            <canvas class="color-wheel" id="${key}Wheel" width="200" height="200" role="img" aria-label="${tr("theme_custom_picker_title", lang)}"></canvas>
            <span class="color-wheel-knob" id="${key}WheelKnob" aria-hidden="true"></span>
          </div>
          <div class="color-picker-fields">
            <label class="color-hex-field" for="${key}Hex">
              <span class="color-hex-label">${tr("theme_color_code", lang)}</span>
              <span class="color-hex-line">
                <span class="color-hex-chip" id="${key}WheelCore" aria-hidden="true"></span>
                <input
                  class="ios-input color-hex-input"
                  id="${key}Hex"
                  type="text"
                  dir="ltr"
                  inputmode="text"
                  spellcheck="false"
                  autocomplete="off"
                  maxlength="19"
                  placeholder="${tr("theme_color_code_placeholder", lang)}"
                  aria-label="${tr("theme_color_code", lang)}"
                  value="${color}"
                />
              </span>
            </label>
            <label class="color-lightness-row" for="${key}Lightness">
              <span class="color-lightness-label">${tr("theme_lightness", lang)}</span>
              <input class="color-lightness-input" id="${key}Lightness" type="range" min="5" max="95" step="1" value="${Math.round(hsl.l * 100)}" aria-label="${tr("theme_lightness", lang)}" />
            </label>
            <p class="color-hex-error notice-inline" id="${key}HexError" data-notice role="alert" hidden>${tr("theme_color_invalid", lang)}</p>
          </div>
        </div>
        <div class="color-preset-row" role="group" aria-label="${tr("theme_color_presets", lang)}">${presets}</div>
        <div class="color-studio-actions">
          <button type="button" class="btn-ghost btn-compact" id="${resetId}" ${hasCustom ? "" : "disabled"}>${resetLabel}</button>
          <input class="color-input color-input-round" type="color" id="${nativeId}" value="${color}" aria-label="${tr("theme_accent_custom", lang)}" />
        </div>
      </div>`;
  }

  function renderSettings(container) {
    const scrollTop = container.scrollTop;
    const lang = getLang();
    const settings = Store.getSettings();
    const currentFont = settings.font_choice || "vazir_nazanin";
    const themeMode = getThemeMode();
    const resolvedTheme = getResolvedTheme();
    const paletteId = getUiPaletteId();
    const palette = getPaletteById(paletteId);
    const customAccent = getCustomAccentColor();
    const currentAccent = getAppliedAccentColor();
    const backgroundId = getUiBackgroundId();
    const customBackground = getCustomBackgroundColor();
    const currentBackground = resolveUiBackground(palette, resolvedTheme);
    const settingsSurfaceTheme = isLightHex(currentBackground) ? "light" : "dark";
    const paletteOptionsHtml = UI_PALETTE_OPTIONS.map((id) => {
      const isCustomTile = id === CUSTOM_PALETTE_ID;
      const swatch = isCustomTile
        ? { accent: customAccent || currentAccent, bg: currentBackground }
        : getPaletteById(id)[settingsSurfaceTheme];
      const dotClass = isCustomTile ? "theme-swatch-dot theme-swatch-dot-custom" : "theme-swatch-dot";
      return `<button type="button" class="theme-swatch${isCustomTile ? " theme-swatch-custom" : ""}" data-ui-palette="${id}" aria-pressed="${id === paletteId}" style="--swatch-accent:${swatch.accent};--swatch-bg:${swatch.bg}"><span class="${dotClass}" aria-hidden="true"></span><span>${tr(`palette_${id}`, lang)}</span></button>`;
    }).join("");
    const backgroundOptionsHtml = UI_BACKGROUND_IDS.map((id) => {
      const tone = backgroundSwatchColors(id, resolvedTheme, palette);
      const hex = id === "custom" ? tr("bg_custom_swatch_hex", lang) : tone.bg;
      return `<button type="button" class="theme-swatch theme-swatch-background" data-ui-background="${id}" aria-pressed="${id === backgroundId}" style="--swatch-accent:${tone.line};--swatch-bg:${tone.bg};--swatch-card:${tone.card}"><span class="theme-swatch-preview" aria-hidden="true"></span><span class="theme-swatch-label"><span>${tr(`bg_${id}`, lang)}</span><small class="theme-swatch-hex" dir="ltr">${hex}</small></span></button>`;
    }).join("");
    const masked = settings.mask_amounts === true;
    const draftTtl = getDraftTtlMinutes();

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("page_settings_title", lang), sub: tr("page_settings_sub", lang), backTo: "more", lang })}

      <section class="ios-card settings-card" aria-label="${tr("appearance_title", lang)}">
        <div class="section-label">${tr("appearance_title", lang)}</div>

        <div class="setting-block">
          <div class="setting-block-head"><strong>${tr("theme_mode_title", lang)}</strong><small>${tr("dark_theme_sub", lang)}</small></div>
          <div class="segmented" role="group" aria-label="${tr("theme_mode_title", lang)}">
            <button type="button" class="segmented-btn ${themeMode === "light" ? "active" : ""}" data-theme-mode="light" aria-pressed="${themeMode === "light"}">${tr("theme_light", lang)}</button>
            <button type="button" class="segmented-btn ${themeMode === "dark" ? "active" : ""}" data-theme-mode="dark" aria-pressed="${themeMode === "dark"}">${tr("theme_dark", lang)}</button>
            <button type="button" class="segmented-btn ${themeMode === "system" ? "active" : ""}" data-theme-mode="system" aria-pressed="${themeMode === "system"}">${tr("theme_system", lang)}</button>
          </div>
        </div>

        <div class="setting-block">
          <div class="setting-block-head"><strong>${tr("theme_accent_section_title", lang)}</strong><small>${tr("theme_accent_section_sub", lang)}</small></div>
          <div class="theme-swatch-grid">${paletteOptionsHtml}</div>
          ${colorStudioHtml("accent", lang, {
            color: customAccent || currentAccent,
            hasCustom: Boolean(customAccent),
            resetLabel: tr("theme_accent_reset", lang),
            nativeId: "customAccentColor",
            resetId: "btnResetAccent"
          })}
          <p class="color-studio-hint" id="customPaletteHint">${tr(paletteId === CUSTOM_PALETTE_ID ? "theme_custom_palette_active" : "theme_custom_palette_hint", lang)}</p>
        </div>

        <div class="setting-block">
          <div class="setting-block-head"><strong>${tr("theme_background_title", lang)}</strong><small>${tr("theme_background_section_sub", lang)}</small></div>
          <div class="theme-swatch-grid">${backgroundOptionsHtml}</div>
          <div class="color-code-row">
            <label class="color-hex-label" for="customBackgroundHex">${tr("theme_color_code", lang)}</label>
            <span class="color-hex-line">
              <input class="ios-input color-hex-input" id="customBackgroundHex" type="text" dir="ltr" inputmode="text" spellcheck="false" autocomplete="off" maxlength="19" value="${customBackground || currentBackground}" aria-label="${tr("theme_color_code", lang)}" />
              <input class="color-input color-input-round" type="color" id="customBackgroundColor" value="${customBackground || currentBackground}" aria-label="${tr("theme_background_custom", lang)}" />
            </span>
            <button type="button" class="btn-ghost btn-compact" id="btnResetBackground" ${backgroundId === "auto" && !customBackground ? "disabled" : ""}>${tr("theme_background_reset", lang)}</button>
          </div>
        </div>

        <div class="theme-preview" aria-label="${tr("theme_preview_title", lang)}">
          <strong>${tr("theme_preview_title", lang)}</strong>
          <small>${tr("theme_preview_muted", lang)}</small>
          <div class="theme-preview-actions"><span class="btn-primary">${tr("theme_preview_primary", lang)}</span><span class="btn-secondary">${tr("theme_preview_secondary", lang)}</span></div>
        </div>
        <button type="button" class="btn-ghost theme-reset-btn" id="btnResetAppearance">${tr("theme_reset_appearance", lang)}</button>
      </section>

      <section class="ios-card settings-card" aria-label="${tr("settings_group_typography", lang)}">
        <div class="section-label">${tr("settings_group_typography", lang)}</div>
        <div class="option-list" role="radiogroup" aria-label="${tr("font_selector_title", lang)}">
          ${[["vazir_nazanin", "font_vazir_nazanin"], ["b_nazanin", "font_b_nazanin"], ["vazir", "font_vazir"]]
            .map(([id, key]) => `<button type="button" class="option-row ${currentFont === id ? "active" : ""}" data-font-choice="${id}" role="radio" aria-checked="${currentFont === id}"><span>${tr(key, lang)}</span><span class="option-check" aria-hidden="true">✓</span></button>`)
            .join("")}
        </div>
      </section>

      <section class="ios-card settings-card" aria-label="${tr("dash_customize_title", lang)}">
        <div class="section-label">${tr("dash_customize_title", lang)}</div>
        <button type="button" class="btn-secondary" id="btnCustomizeDash">${tr("dash_customize_btn", lang)}</button>
      </section>

      ${motivationSettingsSectionHtml(lang)}

      <section class="ios-card settings-card" aria-label="${tr("settings_group_behavior", lang)}">
        <div class="section-label">${tr("settings_group_behavior", lang)}</div>
        <div class="setting-row">
          <span class="setting-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg></span>
          <span class="setting-info"><strong>${tr("mask_amounts", lang)}</strong><small>${tr("mask_amounts_sub", lang)}</small></span>
          <button type="button" class="switch ${masked ? "on" : ""}" id="switchMask" role="switch" aria-checked="${masked}" aria-label="${tr("mask_amounts", lang)}"></button>
        </div>
        <div class="setting-block">
          <div class="setting-block-head"><strong>${tr("draft_section_title", lang)}</strong><small>${tr("draft_ttl_label", lang)}</small></div>
          <select class="ios-select" id="draftTtlSelect" aria-label="${tr("draft_ttl_label", lang)}">
            ${DRAFT_TTL_OPTIONS.map((minutes) => `<option value="${minutes}" ${minutes === draftTtl ? "selected" : ""}>${minutes === 0 ? tr("draft_ttl_off", lang) : `${formatNumber(minutes, lang)} ${tr("draft_minute_unit", lang)}`}</option>`).join("")}
          </select>
          <p class="color-studio-hint">${tr("draft_ttl_sub", lang)}</p>
        </div>
      </section>

      <section class="ios-card settings-card" aria-label="${tr("security_title", lang)}">
        <div class="section-label">${tr("security_title", lang)}</div>
        <p class="card-desc">${tr("security_desc", lang)}</p>
        ${moreRowHtml("security", "security", tr("page_security_title", lang), tr("page_security_sub", lang), lang)}
      </section>

      <section class="ios-card settings-card" aria-label="${tr("settings_group_about", lang)}">
        <div class="section-label">${tr("settings_group_about", lang)}</div>
        <div class="setting-row build-row">
          <span class="setting-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2 20 7v5.2c0 4.4-3.2 7.3-8 8.6-4.8-1.3-8-4.2-8-8.6V7l8-3.8Z"/><path d="m8.6 12.3 2.3 2.3 4.5-4.6"/></svg></span>
          <span class="setting-info">
            <strong id="appBuildLabel">${tr("build_version_label", lang)}: ${APP_BUILD.label}</strong>
            <small>${tr("build_released", lang)} ${APP_BUILD.date}</small>
          </span>
          <button type="button" class="btn-ghost btn-compact" id="btnCheckUpdate">${tr("update_check_btn", lang)}</button>
        </div>
        <details class="patch-notes-card"><summary>${lang === "fa" ? "یادداشت‌های انتشار" : "Patch notes"}</summary><div class="patch-version"><strong>v1.38</strong><ul><li>${lang === "fa" ? "«پروفایل: بالای صفحه «بیشتر» یک کادر پروفایل آمد؛ با زدنش فهرست پروفایل‌ها باز می‌شود و آخر فهرست دکمه «پروفایل تازه» است. هر پروفایل دفتر جداگانه خودش را دارد: تراکنش‌ها، اهداف، دسته‌بندی‌ها، حساب‌ها، ارز و تنظیماتش مستقل است، پس کار و دانشگاه و شخصی با هم قاطی نمی‌شوند.»" : "Profiles: a profile box now sits at the top of More \u2014 tapping it opens the list of profiles, with New profile at the end. Each profile keeps its own books: transactions, goals, categories, accounts, currency and settings are separate, so work, college and personal never mix."}</li><li>${lang === "fa" ? "«هر پروفایل صفحه تنظیمات خودش را دارد: نام، رنگ (که پالت همان پروفایل هم می‌شود)، حالت نمایش، بودجه ماهانه و ارز پیش‌فرض — به‌علاوه ساختن نسخه و حذف. قفل برنامه و شناسه دستگاه بین پروفایل‌ها مشترک می‌مانند تا عوض‌کردن پروفایل هیچ‌وقت قفل را تغییر ندهد.»" : "Every profile has its own settings page: name, colour (which also becomes that profile\u2019s palette), theme, monthly budget and default currency \u2014 plus copy and delete. The app lock and the device identity stay shared, so switching profile can never change who can open the app."}</li></ul></div><div class="patch-version"><strong>v1.37</strong><ul><li>${lang === "fa" ? "«ارسال بازخورد دیگر به‌خاطر عقب‌بودن جدول‌های سرور شکست نمی‌خورد: پیام حتی وقتی سرور به یک مهاجرت نیاز دارد ذخیره می‌شود. اگر واقعاً ارسال ممکن نباشد، به‌جای «دوباره تلاش کن» می‌گوید سرور باید به‌روزرسانی شود.»" : "Sending feedback no longer fails because the server\u2019s tables are behind: the message is stored even when the deployment still needs a migration, and if sending truly cannot work the app says the server needs updating instead of telling you to retry."}</li></ul></div><div class="patch-version"><strong>v1.36</strong><ul><li>${lang === "fa" ? "«دکمه «ورود مدیر» از صفحه بازخورد برداشته شد؛ ورود فقط با همان پنج ضربه روی عنوان صفحه است، پس هیچ دکمه‌ای نگاه کنجکاو را به پنل مدیریت نمی‌برد.»" : "The Admin sign-in button is gone from the Feedback page \u2014 signing in is the five taps on the page title again, so nothing on the page points a curious eye at the admin panel."}</li><li>${lang === "fa" ? "«امکان تازه‌ای برای تلگرام: اسکریپت وب‌هوک حالا می‌تواند بدون هیچ رمزی وضعیت را بررسی کند (--check) و فقط منوی فرمان‌ها را دوباره ثبت کند (--commands)؛ فهرست فرمان‌ها برای گفت‌وگوی خصوصی هم به فارسی ثبت می‌شود.»" : "New Telegram controls: the webhook script can now report what Telegram actually has without any secret (--check) and re-register just the command menu (--commands), and the menu is registered in Persian for the private chat."}</li></ul></div><div class="patch-version"><strong>v1.35</strong><ul><li>${lang === "fa" ? "«ورود مدیر در صفحه بازخورد حالا حتی وقتی جدول‌های سرور به‌روز نشده‌اند کار می‌کند: رمز مدیریت همان چیزی است که ورود را باز می‌کند و کم‌بودن جدول‌ها فقط فهرست پیام‌ها را خالی می‌گذارد، نه ورود را.»" : "Admin sign-in works even when the server\u2019s tables are behind: the page password alone opens the panel, and a missing table only leaves the inbox empty instead of refusing the password."}</li><li>${lang === "fa" ? "«یک دکمه «ورود مدیر» زیر پیام حفظ حریم خصوصی آمد؛ پنج ضربه روی عنوان صفحه هم مثل قبل کار می‌کند. نشست ۱۲ ساعته بعد از بستن و باز کردن برنامه هم می‌ماند.»" : "An Admin sign-in button now sits under the privacy note (five taps on the page title still work), and the 12-hour session survives closing and reopening the app."}</li><li>${lang === "fa" ? "«مدیریت بازخورد در تلگرام کامل شد: پاسخ با ریپلای روی هر خطی که شماره پیام را دارد، و فرمان‌های /list و /show و /delete و /stats کنار /pending و /reply — و منوی فرمان‌ها هم در خود تلگرام ثبت می‌شود.»" : "Feedback management in Telegram is complete: reply to any line that carries a ticket id, plus /list, /show, /delete and /stats next to /pending and /reply \u2014 and the command menu is registered with the bot."}</li></ul></div><div class="patch-version"><strong>v1.34</strong><ul><li>${lang === "fa" ? "«کارت‌های بانکی دیگر یک ردیف متنی با دکمه «بیشتر» نیستند: هر کارت به شکل واقعی خودش کشیده می‌شود — نشان بانک، تراشه، شماره کارت در چهار گروه چهارتایی، موجودی، نام صاحب کارت و برچسب **/۰۰.»" : "Bank cards are no longer a text row with a More button: each card is drawn as the plastic itself \u2014 the bank mark, the chip, the number in four groups of four, the balance, the holder name and the **/00 label."}</li><li>${lang === "fa" ? "«هر بانک ظاهر خودش را دارد و لوگو از روی نام بانکی که انتخاب می‌کنی می‌آید: کارآفرین، ملی و بلو. بانک دیگری هم باشد کارت با ظاهر خنثی و حرف اول نامش ساخته می‌شود، و بانک تازه فقط یک ورودی در فهرست است.»" : "Each bank gets its own artwork, and the logo follows the bank you pick: Karafarin, Melli and Blu. Any other bank still gets a neutral card with its first letter, and adding a bank is a single catalogue entry."}</li><li>${lang === "fa" ? "«دکمه اشتراک‌گذاری یک پنجره باز می‌کند که فیلدهای همان کارت را نشان می‌دهد؛ هر کدام را که لازم داری تیک بزن و کپی کن — یا برای کپی سریع، روی خود مقدار بزن. شماره و شبا بدون فاصله کپی می‌شوند.»" : "Share opens a window listing that card\u2019s fields: tick the ones you need and copy them, or tap a value to copy just that one. Numbers and the Sheba are copied without spaces."}</li><li>${lang === "fa" ? "«با ستاره، یک کارت «کارت اصلی» می‌شود: بالای فهرست می‌آید و ستاره‌اش روشن می‌ماند؛ زدن دوباره ستاره آن را برمی‌دارد.»" : "Starring a card makes it your main card: it moves to the top of the list and its star stays lit; tap the star again to clear it."}</li></ul></div><div class="patch-version"><strong>v1.33</strong><ul><li>${lang === "fa" ? "«هر ردیف تراکنش حالا سه خط است: نماد و عنوان کامل در خط اول، مبلغ و دسته‌بندی در خط دوم، و تاریخ با دکمه‌های ویرایش و حذف در خط سوم. پیش‌تر عنوان با مبلغ و دو دکمه در یک خط شریک بود و روی گوشی فقط چند حرف از آن دیده می‌شد.»" : "Every transaction row is now three lines: icon and the full title on the first, amount and category on the second, and the date with the edit/delete buttons on the third. Before, the title shared one line with the amount and the two buttons, so only a few characters survived on a phone."}</li><li>${lang === "fa" ? "«در صفحه اصلی، دو دکمه ثبت سریع مستقیم زیر کارت موجودی می‌آیند و کارت انگیزه پایین‌تر می‌نشیند. هر بخش تازه‌ی خانه (دکمه‌های ثبت سریع، پیامک، مرور هفته و کارت انگیزه) هم به «سفارشی‌سازی خانه» اضافه شد.»" : "On Home the two quick-entry buttons now sit directly under the balance card, and the motivation card follows them. Every new Home block (quick buttons, SMS import, weekly review and the motivation card) is also in Customize Home."}</li><li>${lang === "fa" ? "«در تنظیمات ← شخصی‌سازی یک دکمه «بازنشانی انگیزه» هست که کل این ویژگی را خاموش می‌کند: پاسخ‌ها و یادآوری‌ها پاک و کارت خانه برداشته می‌شود، اما تراکنش‌ها و بقیه تنظیمات دست‌نخورده می‌مانند.»" : "Settings \u2192 Personalization now has a Reset motivation button that turns the whole feature off: the answers and reminders are cleared and the Home card disappears, while transactions and every other setting stay."}</li><li>${lang === "fa" ? "«کاشی‌های پس‌زمینه دیگر شبیه هم نیستند: هر کاشی یک صفحه کوچک را نشان می‌دهد (رنگ صفحه، سطح کارت رویش و نوار رنگ اصلی) و کد رنگ خودش را هم می‌نویسد.»" : "Background tiles no longer look alike: each one previews a small page (its page colour, the card surface on it and the accent bar) and prints its own colour code."}</li><li>${lang === "fa" ? "«دکمه بازگشت همه صفحه‌ها بررسی و درست شد؛ صفحه بازخورد دکمه بازگشتش کار نمی‌کرد و حالا حتی بعد از فرستادن پیام هم کار می‌کند.»" : "The back button on every page was checked and fixed; the Feedback page one did nothing, and now it works even after sending a message."}</li></ul></div><div class="patch-version"><strong>v1.32</strong><ul><li>${lang === "fa" ? "«تنظیمات ← شخصی‌سازی» حالا چهار پرسش کوتاه می‌پرسد: چه چیزی به تو انگیزه می‌دهد، پیشرفت را چطور ببینی، هر چند وقت یادآوری بگیری و چه چیزی پای کار نگهت می‌دارد. هر پرسش یک پاسخ دارد و یک گزینه خاکستری «به‌زودی» هم کنارش هست. آخرش خلاصه همه انتخاب‌ها را می‌بینی؛ هر مورد را جدا می‌توانی عوض کنی و با «نهایی کردن» ذخیره شود." : "Settings → Personalization now asks four short questions: what motivates you, how progress should look, how often to nudge you, and what keeps you on track. One answer per question, each with a greyed \u201ccoming soon\u201d option. It ends on a summary of every answer; any row can be changed on its own, and Finish saves it."}</li><li>${lang === "fa" ? "انتخاب‌های تو واقعاً برنامه را عوض می‌کنند: داشبورد یک کارت انگیزه با همان سبک نشان می‌دهد (مسیر نشانه‌ها، ثبت سریع، امتیاز روزهای فعال یا نشان‌ها) و یادآوری‌ها با همان لحن و همان فاصله‌ای می‌آیند که انتخاب کردی. اگر مرورگر اجازه پیام سیستمی ندهد، یادآوری به‌جای گم‌شدن، داخل برنامه به‌صورت نواری نشان داده می‌شود." : "The answers actually change the app: the dashboard shows a motivation card in that style (milestone rail, quick add, active-days score or badges), and reminders arrive in the tone and at the interval you chose. If the browser refuses system notifications, the reminder appears in the app as a banner instead of being dropped."}</li></ul></div><div class="patch-version"><strong>v1.31</strong><ul><li>${lang === "fa" ? "کیبورد دیگر چیزی را قایم نمی‌کند: وقتی تایپ می‌کنی، صفحه روی ناحیه‌ای که کیبورد باقی می‌گذارد تنظیم می‌شود، کادری که در آن می‌نویسی به وسط می‌آید و دکمه‌های ثبت/انصراف و انتهای صفحه بیرون از کیبورد می‌مانند (پیش‌تر تیتر فرم زیر کیبورد می‌رفت و ته صفحه هم دیگر اسکرول نمی‌شد)." : "The keyboard no longer hides anything: while typing, the page fits the area the keyboard leaves, the field you are in is scrolled into the middle of it, and Save/Cancel plus the end of the page stay above the keyboard (before, the form's fields sat underneath it and the bottom of the page could not be reached)."}</li><li>${lang === "fa" ? "نماد و رنگ در ساخت مورد تازه دیگر محدود به چند گزینه نیست: هر ایموجی را می‌توانی در کادر نماد بنویسی و رنگ دلخواهت را از چرخ رنگ یا با کد رنگ (#27765B) بگذاری." : "Icon and colour are no longer limited to a few presets: type any emoji in the icon box and pick any colour from the wheel or by hex code (#27765B)."}</li><li>${lang === "fa" ? 'هر پیام و هشدار حالا دکمه بستن (×) دارد: نوار پیام پایین صفحه و خطاهای داخل فرم با یک ضربه کنار می\u200cروند و روی محتوایی که می\u200cخواهی بخوانی نمی\u200cمانند.' : 'Every message and warning now has a close (×): the toast at the bottom and the inline form errors go away with one tap instead of sitting over the thing you are trying to read.'}</li></ul></div><div class="patch-version"><strong>v1.30</strong><ul><li>${lang === "fa" ? "مبدل ارز حالا دوطرفه است: یک ارز در برابر ارز دیگر (دلار به تومان، ین به یورو، هر جفت دیگری) با دو کادر مبلغ و انتخاب ارز، دکمه «جابه‌جایی ارزها» که مبلغ را هم با خودش می‌برد، و زیرش همان مبلغ در همه ارزهای دیگر که با یک ضربه مقصد می‌شود؛ تومان هم یک ارز معمولی در فهرست است." : "The converter is now two-way: any currency against any other (dollar to Toman, yen to euro, any pair), with an amount box and a picker on each side, a Swap button that carries the amount with it, and the same amount in every other currency underneath - tap a row to make it the target. Toman is just another currency in the list."}</li></ul></div><div class="patch-version"><strong>v1.29</strong><ul><li>${lang === "fa" ? "در صفحه بازخورد، رمز مدیر از کد ماشین جدا شد: رمزی که در برنامه وارد می‌کنی فقط یک نشست ۱۲ ساعته می‌سازد و کد ماشین دیگر در هیچ مرورگری وارد نمی‌شود. هر دستگاه هم هویت خودش را دارد؛ مثل یک حساب، سرور می‌داند پیام از کدام دستگاه است و همان دستگاه می‌تواند همه پیام‌هایش را ببیند — بدون ثبت‌نام. به پیام‌های بازخورد می‌توانی مستقیم در تلگرام جواب بدهی: روی همان پیام اعلان Reply کن یا بنویس «/reply FB-XXXXXX متن» و «/pending» فهرست منتظرها را می‌آورد. دیگر تیک «فرستادن نسخه و زبان» نیست؛ نسخه و زبان همیشه با پیام می‌روند. داده‌های موجود روی دستگاه دست‌نخورده می‌مانند." : "The admin password is now separate from the machine code: what you type in the app only buys a 12-hour session, and the machine code never enters a browser. Each device also carries its own identity, so - like an account, but without signing up - the server knows which device sent a message and that device can read all of its own messages. You can answer tickets straight from Telegram: reply to the notification, or send “/reply FB-XXXXXX your answer”; “/pending” lists what is waiting. The “send version and language” switch is gone - they always travel with the message. Existing data on the device is untouched."}</li></ul></div><div class="patch-version"><strong>v1.28</strong><ul><li>${lang === "fa" ? "در صفحه بازخورد، اگر کد مدیر را روی دستگاهت وارد کرده باشی یک دکمه «مدیریت» می‌بینی: همه پیام‌های رسیده، فیلتر در انتظار/پاسخ داده و پاسخ دادن همان‌جا، بدون باز کردن سایت جدا." : "The Feedback page now grows a Manage button on a device that holds the admin token: every ticket, pending/answered filters and replying right there, no separate site."}</li><li>${lang === "fa" ? "کسی که کد مدیر را ندارد نه دکمه‌ای می‌بیند و نه درخواستی می‌فرستد؛ خودِ کد از پنج ضربه پشت‌سرهم روی عنوان صفحه باز می‌شود و فقط در حافظه رمزنگاری‌شده همین دستگاه می‌ماند." : "Anyone without the token sees no button and triggers no request: the sign-in opens from five taps on the page title, and the token is kept only in this device\u2019s encrypted store."}</li></ul></div><div class="patch-version"><strong>v1.27</strong><ul><li>${lang === "fa" ? "صفحه «بازخورد» به انتهای «بیشتر» اضافه شد: ایده، انتقاد یا مشکل را می‌نویسی و می‌فرستی؛ پاسخ من زیر همان پیام، در همان صفحه می‌آید و برچسب «پاسخ داده شد» می‌خورد." : "A Feedback page now sits at the end of More: write an idea, a critic or a problem and send it; my reply appears under that same message on that page, marked as answered."}</li><li>${lang === "fa" ? "داده‌های مالی همچنان روی دستگاه می‌مانند: فقط همان متنی که می‌نویسی فرستاده می‌شود (به‌همراه نسخه و زبان برنامه، اگر تیکش را برداری نه) و هر پیام فقط از همین دستگاه خوانده می‌شود." : "Your ledger still never leaves the device: only the text you type is sent (plus the app version and language unless you untick that), and each message can only be read from the device that sent it."}</li><li>${lang === "fa" ? "هر پیام شماره خودش را دارد (مثل FB-7K3QX9) و با «حذف» از سرور هم پاک می‌شود." : "Every message gets its own number (like FB-7K3QX9) and Delete removes it from the server as well."}</li></ul></div><div class="patch-version"><strong>v1.26</strong><ul><li>${lang === "fa" ? "هر کادر متنی یک دکمه کوچک × دارد که همان کادر را پاک می‌کند؛ جای دکمه با راست‌به‌چپ یا چپ‌به‌راست بودن هر کادر تعیین می‌شود (در فارسی سمت چپ، در انگلیسی سمت راست) و برای مقادیری که همیشه انگلیسی‌اند مثل شماره کارت، شبا و کد رنگ هم سمت راست می‌نشیند." : "Every text box has a small × button that empties just that box. It follows each box\u2019s own direction (left in Persian, right in English) and sits on the right for values that are always LTR, such as the card number, Sheba and colour codes."}</li><li>${lang === "fa" ? "فرم اهداف و فرم افزودن مبلغ به هدف حالا همان میان‌بُرهای فرم تراکنش را دارند: + هزار، + میلیون، +100k، +500k، +1M و ضریب‌های × ۱٬۰۰۰ و × ۱٬۰۰۰٬۰۰۰؛ همه فرم‌ها از یک قطعه مشترک ساخته می‌شوند تا دیگر از هم عقب نمانند." : "The goal form and the add-to-goal form now use the transaction form\u2019s shortcuts: +1,000, +1M, +100k, +500k, +1M and the × 1,000 / × 1,000,000 multipliers. All three forms share one component, so they cannot drift apart again."}</li><li>${lang === "fa" ? "برنامه خودش را بروز می‌کند: با بازگشت به برنامه و هرچند دقیقه یک‌بار نسخه تازه بررسی می‌شود و بعد از گرفتن آن، برنامه یک‌بار خودش را دوباره باز می‌کند؛ از تنظیمات ← درباره برنامه هم دکمه «بررسی بروزرسانی» و نسخه در حال اجرا را می‌بینی." : "The app updates itself: it checks for a new build when you come back to it and every few minutes, and reopens once with the new version. Settings → About shows the running version and a \u201cCheck for updates\u201d button."}</li></ul></div><div class="patch-version"><strong>v1.25</strong><ul><li>${lang === "fa" ? "برچسبی که در فرم تراکنش تایپ می‌کنی همان لحظه به‌صورت چیپ نشان داده و هایلایت می‌شود (با خط‌چین، چون هنوز ذخیره نشده)؛ با ثبت تراکنش به فهرست برچسب‌ها می‌رود." : "A label typed in the transaction form now appears as a highlighted chip right away (dashed, because it is not saved yet), and joins the saved labels when the transaction is created."}</li><li>${lang === "fa" ? "پیام «پیش‌نویس بازیابی شد» فقط یک‌بار هنگام باز شدن فرم با پیش‌نویس می‌آید؛ با اولین لمس هر فیلد یا تغییر نوع تراکنش محو می‌شود و تا باز شدن بعدی برنمی‌گردد." : "The \u201cdraft restored\u201d notice appears once when the sheet opens with a draft, fades as soon as you touch a field or switch the transaction type, and stays away until the next open."}</li><li>${lang === "fa" ? "صفحه پشتیبان‌گیری دو تب شد: «انتقال داده» (خروجی و ورودی JSON/CSV) و «نگهداری» (بروزرسانی داده‌ها، بازنشانی و پاک‌سازی) تا اسکرول بلندش کوتاه شود." : "The Backup page now has two tabs \u2014 Transfer (JSON/CSV export and import) and Maintenance (refresh, reset, erase) \u2014 so its long scroll is gone."}</li></ul></div><div class="patch-version"><strong>v1.24</strong><ul><li>${lang === "fa" ? "فیلدها دیگر خودشان صفحه را جابه‌جا نمی‌کنند؛ با زدن روی هر کادر فقط همان کادر فعال می‌شود و دکمه‌های ثبت و انصراف همان‌جای همیشگی پایین می‌مانند." : "Focusing a field no longer moves the page: the field just takes the focus, and Save/Cancel stay pinned at the bottom."}</li><li>${lang === "fa" ? "زیر فیلد برچسب یک راهنمای کوتاه آمد: «برچسب‌ها را با ویرگول جدا کن»." : "A short line under the labels field: \u201cSeparate labels with commas\u201d."}</li><li>${lang === "fa" ? "متن‌های راهنمای برنامه کوتاه شدند؛ همه در یک جمله." : "In-app hints and descriptions are now one short sentence each."}</li><li>${lang === "fa" ? "در مرور هفته، عددهای نمودار دایره‌ای از داخل دایره بیرون آمدند و زیرش نشستند." : "In the weekly review the ring chart's numbers moved out of the circle and sit below it."}</li><li>${lang === "fa" ? "دو نمودار تازه به مرور هفته اضافه شد: میله‌ای روزانه (بالای خط مثبت، پایین منفی) و میله‌ای دسته‌های هزینه." : "The weekly review gained two charts: a daily bar chart (up above the line, down below) and category bars."}</li></ul></div><div class="patch-version"><strong>v1.23</strong><ul><li>${lang === "fa" ? "عنوان و مبلغ تراکنش دوباره اجباری شدند: اگر یکی‌شان خالی باشد تراکنش ثبت نمی‌شود، همان فیلد قرمز می‌شود و نشانگر داخلش می‌رود. مبلغ هم بالاتر از عنوان و بالای برچسب‌ها نشسته است." : "Title and amount are required again: with either one empty the transaction is not saved, the field is marked and the cursor lands in it. The amount field now also sits above the title, above the labels field."}</li><li>${lang === "fa" ? "برچسب تازه فقط وقتی ساخته می‌شود که تراکنشش ثبت شود؛ تایپ کردن در فیلد برچسب (یا بستن فرم) دیگر خودبه‌خود برچسب جدید نمی‌سازد." : "A new label is only created once its transaction is saved: typing in the label field (or closing the sheet) no longer registers labels on its own."}</li><li>${lang === "fa" ? "فهرست تراکنش‌ها دقیق‌تر مرتب می‌شود: روز هر تراکنش از تاریخ خودش خوانده می‌شود (با پشتیبان تاریخ شمسی برای رکوردهای قدیمی) و تاریخ‌هایی که روز‌اول یا با نقطه نوشته می‌شوند دیگر به‌جای امروز خوانده نمی‌شوند." : "The transaction list is ordered more reliably: each row's day comes from its own date (with a Jalali fallback for older records), and day-first or dotted dates are now read instead of silently becoming today."}</li><li>${lang === "fa" ? "وقتی داخل یک فیلد تایپ می‌کنی، صفحه خودش را جابه‌جا می‌کند تا فیلد وسط بخش دیده‌شده بالای کیبورد بیفتد و همان لحظه چیزی را که می‌نویسی ببینی." : "While you type, the page scrolls so the focused field sits in the middle of the area left above the keyboard, so what you type stays visible."}</li><li>${lang === "fa" ? "رمز عبور برنامه حداکثر ۶ رقم است: هم در فیلد و هم در ذخیره‌سازی محدود شده و پیام خطا هم ۴ تا ۶ رقم را می‌گوید." : "The app passcode is at most six digits now, enforced in the field and on save, and the error message asks for 4 to 6 digits."}</li></ul></div><div class="patch-version"><strong>v1.22</strong><ul><li>${lang === "fa" ? "دکمه دوم پنجره پیامک («ثبت و ویرایش جزئیات») تراکنش را فقط با همان چیزهایی که پیامک دارد می‌سازد و بلافاصله فرم ویرایش همان تراکنش را باز می‌کند؛ نشانگر داخل فیلد عنوان است تا بقیه را خودت پر کنی. با دکمه اول («تحلیل و ثبت تراکنش») مثل قبل همه‌چیز با مقدارهای پیش‌فرض ثبت می‌شود." : "The SMS sheet's second button (\u201cSave & edit details\u201d) creates the transaction with only what the message carries, then opens that transaction's edit form straight away with the cursor in the title field so the rest can be typed in. The first button (\u201cParse and save transaction\u201d) still saves with the usual defaults."}</li></ul></div><div class="patch-version"><strong>v1.21</strong><ul><li>${lang === "fa" ? "نام صفحه‌ها روشن‌تر شد: صفحه پشتیبان‌گیری حالا «پشتیبان‌گیری» نام دارد و «مدیریت داده» عنوان صفحه دسته‌بندی‌ها، برچسب‌ها و حساب‌ها شد." : "Clearer page names: the backup page is now called \u201cBackup\u201d, and \u201cData Management\u201d became the title of the categories, labels and accounts page."}</li><li>${lang === "fa" ? "در صفحه پشتیبان‌گیری، خروجی و ورودی فایل (JSON و CSV) داخل یک کارت جداگانه قرار گرفت؛ بروزرسانی داده‌ها و پاک‌سازی هم کارت‌های خودشان را دارند." : "On the backup page, file export and import (JSON and CSV) now sit in their own card, while \u201crefresh data\u201d and the reset actions keep cards of their own."}</li><li>${lang === "fa" ? "برچسب‌هایی که در فرم تراکنش انتخاب می‌شوند هایلایت می‌مانند؛ با زدن دوباره همان برچسب از تراکنش حذف می‌شود." : "Labels selected in the transaction form stay highlighted, and tapping a highlighted label again takes it off the transaction."}</li><li>${lang === "fa" ? "پیام «پیش‌نویس قبلی بازیابی شد» دیگر وسط پر کردن فرم ظاهر نمی‌شود؛ پیش‌نویس فقط وقتی ذخیره می‌شود که فرم را ببندی و پیام هم فقط هنگام باز شدن دوباره فرم نمایش داده می‌شود." : "The \u201cprevious draft restored\u201d notice no longer pops up while you are filling the form: the draft is stored when you close the sheet, and the notice appears only when you open it again."}</li></ul></div><div class="patch-version"><strong>v1.20</strong><ul><li>${lang === "fa" ? "از صفحه اصلی، دکمه «مرور هفته» یک صفحه کامل باز می‌کند: همه تراکنش‌های همان هفته گروه‌بندی‌شده، پولی که به اهداف رفته، نمودار درآمد و هزینه روزبه‌روز، حلقه دسته‌بندی هزینه‌ها و منبع درآمد. با «هفته قبل» می‌توانی هفته‌های گذشته را هم مرور کنی." : "A \u201cWeekly review\u201d button on Home opens a full page: every transaction of that week grouped by day, the money moved into goals, a day-by-day income vs. expense chart, and rings for spending categories and income sources. \u201cPrevious week\u201d walks back through older weeks."}</li><li>${lang === "fa" ? "انتهای صفحه یک مرور قدم‌به‌قدم (با همان ظاهر راهنمای اولیه) دارد و بعدش پیشنهادهایی برای هفته بعد؛ این پیشنهادها فقط از روی همین اعداد ساخته می‌شوند (بدون هوش مصنوعی): سقف هزینه، محدود کردن بزرگ‌ترین دسته، واریز به اهداف و صرفه‌جویی روی تراکنش‌های خرد." : "The page ends with a step-by-step review in the same style as the first-run walkthrough, then a plan for next week. The plan is pure arithmetic, no AI: a spending cap, a cap on your biggest category, a goal deposit and savings on micro transactions."}</li><li>${lang === "fa" ? "بخش «نگاهی به هفته قبل» دو هفته را مقایسه می‌کند و با یک برچسب ارزیابی (خوب / قابل قبول / نیازمند توجه) می‌گوید خرجت بهتر شده یا نه." : "A \u201cA look at last week\u201d card compares the two weeks and gives a verdict badge (good / fair / needs attention) on whether your spending improved."}</li></ul></div><div class="patch-version"><strong>v1.19</strong><ul><li>${lang === "fa" ? "در فرم تراکنش، اگر عنوان خالی بماند «بی نام» و اگر مبلغ خالی بماند «۰» ثبت می‌شود؛ دیگر پیام خطا جلوی ذخیره را نمی‌گیرد." : "Leaving the title blank now saves the transaction as \u201cUntitled\u201d, and leaving the amount blank saves 0 \u2014 the form no longer blocks the save with an error."}</li><li>${lang === "fa" ? "تشخیص تکراری: اگر تراکنشی با همان عنوان و همان مبلغ قبلاً ثبت شده باشد، پیش از ذخیره یک هشدار نشان داده می‌شود و فقط با تأیید «باز هم ثبت کن» تراکنش دوم ساخته می‌شود. عنوان‌ها با اغماض (فاصله، ا/آ، ی/ي، ک/ك و رقم فارسی) مقایسه می‌شوند." : "Duplicate detection: if a transaction with the same title and the same amount already exists, a warning appears before saving and the second one is only created after \u201cSave anyway\u201d. Titles are compared leniently (spacing, ا/آ, ی/ي, ک/ك and Persian digits)."}</li></ul></div><div class="patch-version"><strong>v1.18</strong><ul><li>${lang === "fa" ? "در پنجره ثبت از پیامک یک دکمه دوم اضافه شد: «ثبت و ویرایش جزئیات». با آن فقط همان چیزی که پیامک دارد (نوع، مبلغ، حساب و تاریخ) ثبت می‌شود و فرم ویرایش همان تراکنش باز می‌شود تا عنوان و بقیه را خودت پر کنی." : "The SMS sheet has a second button, \u201cSave & edit details\u201d: it stores only what the message actually contains (type, amount, account, date) and opens that transaction\u2019s edit form so you can fill in the title and the rest."}</li><li>${lang === "fa" ? "در این مسیر هیچ فیلدی خودکار پر نمی‌شود: عنوان، دسته‌بندی، اولویت، طرف حساب، برچسب‌ها و یادداشت خالی می‌مانند و در فهرست دسته‌بندی/اولویت گزینه «— بدون دسته‌بندی —» و «— تعیین‌نشده —» انتخاب‌شده است؛ اگر همان‌طور ذخیره کنی، خالی می‌مانند." : "Nothing is auto-filled on that path: title, category, priority, merchant, tags and notes stay blank, and the dropdowns start on \u201c\u2014 No category \u2014\u201d / \u201c\u2014 Not set \u2014\u201d; saving them untouched keeps them empty."}</li><li>${lang === "fa" ? "تراکنش‌های بدون دسته‌بندی یا اولویت در گزارش‌ها و نمودار زیر «بدون دسته‌بندی» و «تعیین‌نشده» شمرده می‌شوند، نه زیر یک دسته‌بندی حدسی." : "Transactions without a category or priority are grouped under \u201cUncategorized\u201d and \u201cNot set\u201d in reports and the chart instead of being counted under a guessed category."}</li></ul></div><div class="patch-version"><strong>v1.17</strong><ul><li>${lang === "fa" ? "ثبت از پیامک حالا چند قالب بانکی را می‌شناسد: «بلو» (نام حساب در جمله و تاریخ کامل شمسی)، پیامک‌های فقط-شماره-حساب (حساب/برداشت/مانده) و «بانک ملی ایران» (مبلغ با علامت منفی و تاریخ ماه‌روز با ساعت). الگوی قبلی هم به‌عنوان قالب عمومی می‌ماند." : "SMS import now understands several bank shapes: Bloom (holder name in the sentence, full Jalali date), account-number-only messages (account / withdrawal / balance) and Bank Melli (amount with a trailing minus, month+day date with the time). The old five-line shape stays as the generic template."}</li><li>${lang === "fa" ? "پنجره ثبت از پیامک بخش «قالب‌های پشتیبانی‌شده» را نشان می‌دهد و پیش‌نمایش قبل از ثبت، بانک، نام حساب، شماره حساب، مانده و تاریخ/ساعت را می‌نویسد تا مطمئن شوی قالب درست تشخیص داده شده." : "The import sheet lists the supported formats and its preview shows the bank, account name, account number, balance and date/time before saving, so you can see the right template was picked."}</li><li>${lang === "fa" ? "حساب تراکنش از روی شماره حساب، نام صاحب حساب یا نام بانک پیدا یا ساخته می‌شود و اطلاعاتی که کارت از قبل دارد (شماره کارت، شبا، موجودی) دست‌نخورده می‌ماند؛ در قالب‌هایی که نام بانک ندارند، نام بانک خالی می‌ماند." : "The account is matched by account number, holder name or bank name (or created), and details the card already has are kept; formats without a bank name leave the bank blank."}</li></ul></div><div class="patch-version"><strong>v1.16</strong><ul><li>${lang === "fa" ? "کارت نمودار دایره‌ای صفحه اصلی حالا باز می‌شود: با زدن آن صفحه «جزئیات دسته‌بندی‌ها» باز می‌شود که نمودار بزرگ، سهم هر دسته، مبلغ، تعداد تراکنش و میانگین همان دسته را نشان می‌دهد." : "The home donut chart now opens a Category breakdown page: a larger ring plus each category\u2019s share, amount, transaction count and average."}</li><li>${lang === "fa" ? "در آن صفحه بین «هزینه‌ها» و «درآمدها» جابه‌جا می‌شوی، جزئیات کلی (بازه تاریخ، میانگین ماهانه، فعال‌ترین حساب، بیشترین طرف حساب، بزرگ‌ترین تراکنش، پرتراکنش‌ترین دسته و تفکیک ضروری/غیرضروری) را می‌بینی و با دکمه هر دسته، فهرست تراکنش‌های همان دسته را باز می‌کنی." : "Switch between expenses and income there, see the general numbers (date range, monthly average, most active account, top merchant, largest transaction, busiest category, essential vs optional split), and jump from any category row to its filtered transaction list."}</li></ul></div><div class="patch-version"><strong>v1.15</strong><ul><li>${lang === "fa" ? "پیش‌فرض‌های تراکنش خرد حالا در صفحه «مدیریت داده‌ها» هم هستند: تب «پیش‌فرض‌های خرد» فهرست آن‌ها را نشان می‌دهد و با یک دکمه می‌سازی یا ویرایششان می‌کنی؛ فقط نام و مبلغ لازم است." : "Micro-transaction presets now live in Categories & Custom Data too: a \u201cMicro presets\u201d tab lists them, and one button creates or edits them (only a name and an amount are required)."}</li><li>${lang === "fa" ? "دکمه «مدیریت» کادر پیش‌فرض‌ها به «ویرایش» تبدیل شد: در این حالت با زدن هر پیش‌فرض، همان در فرم ویرایش باز می‌شود (نه اینکه مبلغ را پر کند) و می‌توانی مبلغ و فیلدهایش را عوض کنی یا حذفش کنی." : "The preset box\u2019s Manage button is now Edit: while it is on, tapping a preset opens it for editing instead of filling the form, so you can change or delete it."}</li><li>${lang === "fa" ? "برچسب‌ها دیگر تکراری ساخته نمی‌شوند: هنگام تایپ، املای نزدیک (آ/ا، ی/ي، ک/ك، نیم‌فاصله و فاصله) با برچسب‌های ذخیره‌شده مقایسه می‌شود و همان برچسب قبلی استفاده می‌شود؛ دکمه «افزودن برچسب» هم حذف شد." : "Tags no longer duplicate themselves: typed words are matched against saved labels ignoring آ/ا, ی/ي, ک/ك, ZWNJ and spacing, so the existing label is reused \u2014 and the manual \u201cadd tag\u201d button is gone."}</li></ul></div><div class="patch-version"><strong>v1.14</strong><ul><li>${lang === "fa" ? "پنجره ساخت مورد تازه حالا فیلدهای همان مدل را نشان می‌دهد: حساب علاوه بر نام، بانک، صاحب حساب، شماره کارت، شبا، شماره حساب و موجودی را هم می‌پرسد و ورودی‌ها را بررسی می‌کند." : "The create window now shows the fields of the model it creates: an account also asks for bank, holder, card number, Sheba, account number and balance, and validates them before saving."}</li><li>${lang === "fa" ? "در صفحه مدیریت داده‌ها به‌جای فرم همیشه‌باز، یک دکمه «مورد تازه» بالای فهرست موارد ساخته‌شده است و همان پنجره کامل را باز می‌کند؛ ویرایش هم از همان پنجره انجام می‌شود." : "The Categories & Custom Data page now keeps one \u201cNew item\u201d button above the list of saved items instead of a permanently open form, and edit re-opens the same full window."}</li><li>${lang === "fa" ? "بخش قفل، Face ID و کد بازیابی از پایین تنظیمات جدا شد و صفحه اختصاصی «تنظیمات ← امنیت» را دارد؛ همچنین «مدیریت داده‌ها» به گروه داده و تنظیمات صفحه «بیشتر» منتقل شد." : "The lock, Face ID and recovery code moved off the bottom of Settings onto their own Settings \u2192 Security page, and Categories & Custom Data now sits in the Data & settings group of More."}</li></ul></div><div class="patch-version"><strong>v1.13</strong><ul><li>${lang === "fa" ? "ویرایش یک تراکنش دیگر تاریخش را به امروز تغییر نمی‌دهد؛ تاریخ قبلی حفظ می‌شود." : "Editing a transaction no longer moves it to today \u2014 its own date is kept."}</li><li>${lang === "fa" ? "در فهرست دسته‌بندی و حساب، آخرین گزینه «افزودن جدید» است و پنجره‌ای برای ساختن همان‌جا باز می‌کند؛ فهرست خالی هم پیام «چیزی نیست» می‌دهد." : "The category and account lists end with an \u201cadd new\u201d row that opens a create window; empty lists say so instead of showing nothing."}</li><li>${lang === "fa" ? "برچسب‌هایی که در فرم می‌نویسی خودکار ذخیره می‌شوند و دفعه بعد به‌صورت چیپ می‌بینی؛ دکمه «افزودن برچسب» هم پنجره خودش را دارد." : "Tags typed in the form are saved automatically and show up as chips next time; the \u201cadd tag\u201d chip has its own window."}</li></ul></div><div class="patch-version"><strong>v1.12</strong><ul><li>${lang === "fa" ? "رفع آفست لمس روی گوشی: حالا هر جا را که می‌زنی همان‌جا کار می‌کند (بدون نیاز به چند میلی‌متر پایین‌تر). پیش‌فرض‌های خرد هم فشرده‌تر شدند و می‌توانند همه فیلدهای تراکنش را نگه دارند؛ فقط عنوان و مبلغ لازم است." : "Fixed the on-phone touch offset - taps now register exactly where you press. Micro presets are more compact and can store every transaction field; only title and amount are required."}</li></ul></div><div class="patch-version"><strong>v1.11</strong><ul><li>${lang === "fa" ? "در فرم ثبت تراکنش، نوع «خرد» حالا پیش‌فرض‌های خودش را دارد: یک‌بار نام و مبلغ را بساز (مثلاً قهوه ۲۵٬۰۰۰) و بعد با یک ضربه مبلغ و عنوان را پر کن. پیش‌فرض‌ها فقط برای تراکنش خرد نمایش داده می‌شوند و از همان بخش قابل حذف‌اند." : "The micro transaction form now has its own presets: save a name and amount once (e.g. Coffee 25,000) and fill both with a single tap. They only appear for micro transactions and can be removed from the same panel."}</li></ul></div><div class="patch-version"><strong>v1.10</strong><ul><li>${lang === "fa" ? "کد بازیابی فقط همان یک بار تو را وارد برنامه می‌کند و چیزی را پاک نمی‌کند: رمز عبور، Face ID و خود کد بازیابی سر جایشان می‌مانند. اگر کد استفاده شود، تنظیمات → امنیت یادآوری می‌کند که کد تازه‌ای بسازی." : "A recovery code now only signs you in that once \u2014 it no longer clears anything, so the passcode, biometrics and the code itself all stay. When a code has been used, Settings \u2192 Security reminds you to create a fresh one."}</li></ul></div><div class="patch-version"><strong>v1.9</strong><ul><li>${lang === "fa" ? "پنجره «بازیابی دسترسی» حالا یک پنجره مستقل با فهرست روش‌هاست (کد بازیابی، پاک‌کردن داده‌ها) و روش‌های تازه را می‌توان به همین فهرست اضافه کرد. غیرفعال‌کردن قفل برنامه هم پیش از انجام، رمز عبور فعلی را می‌خواهد." : "Recovery now opens its own window listing the available methods (recovery code, erase data), so more can be added to the same list. Turning the app lock off now asks for the current passcode first."}</li></ul></div><div class="patch-version"><strong>v1.8</strong><ul><li>${lang === "fa" ? "کد بازیابی: از تنظیمات → امنیت یک کد بازیابی بساز؛ اگر رمز عبور را فراموش کردی، از صفحه قفل با «رمز عبورم را فراموش کرده‌ام» می‌توانی با همان کد وارد شوی یا در آخرین حالت همه داده‌ها را پاک کنی." : "Recovery code: create one in Settings → Security. If you forget your passcode, the lock screen\u2019s \u201cI forgot my passcode\u201d flow lets you get back in with it \u2014 or, as a last resort, erase the data."}</li></ul></div><div class="patch-version"><strong>v1.7</strong><ul><li>${lang === "fa" ? "در فرم ثبت تراکنش، دکمه‌های ثبت و انصراف به پایین صفحه چسبیدند و هنگام اسکرول همیشه در دسترس می‌مانند و در پایان فرم سر جای خودشان می‌ایستند؛ فاصله بین فیلدها هم بیشتر شد تا همه بخش‌ها راحت دیده و لمس شوند." : "The new-transaction form keeps Save and Cancel pinned to the bottom while you scroll; they settle into place at the end of the form, and fields are roomier so everything stays visible and tappable."}</li></ul></div><div class="patch-version"><strong>v1.6</strong><ul><li>${lang === "fa" ? "نوار «واگرد» هنگام حذف تراکنش حالا یک نوار زمان سه‌ثانیه‌ای دارد که خالی می‌شود و بعد کادر با یک حرکت نرم به بالا از صفحه خارج می‌شود." : "The delete undo banner now shows a three-second countdown bar that drains, after which it glides up and out of the screen."}</li></ul></div><div class="patch-version"><strong>v1.5</strong><ul><li>${lang === "fa" ? "نصب تازه دیگر داده نمونه ندارد: فقط دسته‌بندی‌ها و حساب‌های لازم ساخته می‌شوند. آموزش گام‌به‌گام در اولین اجرا (قابل رد کردن) و قابل اجرای دوباره از «بیشتر» → «راهنمای شروع»." : "Fresh installs no longer ship demo data — only the starter categories and accounts. A skippable first-run walkthrough, replayable from More → Getting started."}</li></ul></div><div class="patch-version"><strong>v1.4</strong><ul><li>${lang === "fa" ? "مرتب‌سازی صفحه «بیشتر» در سه گروه ابزارها، داده و تنظیمات، درباره؛ و بازچینش تنظیمات در کارت‌های موضوعی با کنترل‌های جمع‌وجور." : "More hub grouped into Tools, Data & settings and About; Settings sorted into themed cards with tidier controls."}</li></ul></div><div class="patch-version"><strong>v1.3</strong><ul><li>${lang === "fa" ? "پالت سفارشی: گزینه «سفارشی» با دایره انتخاب رنگ، اسلایدر روشنایی و ورود کد رنگ (HEX/RGB)." : "Custom palette: a “Custom” option with a circular color wheel, lightness slider and HEX/RGB color-code entry."}</li></ul></div><div class="patch-version"><strong>v1.2</strong><ul><li>${lang === "fa" ? "بازطراحی ظاهری نسخه آیفون: داک پنج‌گزینه‌ای (خانه، تراکنش‌ها، ثبت جدید، اهداف، بیشتر) و صفحه «بیشتر» برای ابزارها و تنظیمات." : "Redesigned iPhone UI: a five-item dock (Home, Transactions, Add, Goals, More) with tools and settings grouped under More."}</li><li>${lang === "fa" ? "پنهان‌سازی مبالغ با دکمه چشم در بالای صفحه؛ گروه‌بندی روزانه تراکنش‌ها و نمایش مجموع مبالغ فیلترشده." : "Hide amounts with the eye button in the top bar; transactions are grouped by day with filtered totals."}</li></ul></div><div class="patch-version"><strong>v1.1</strong><ul><li>${lang === "fa" ? "افزودن ثبت خودکار تراکنش و به‌روزرسانی مانده کارت از پیامک بانکی." : "Added automatic transaction import and card-balance updates from bank SMS."}</li><li>${lang === "fa" ? "الهام‌گرفته از آقای علی نظرزاده." : "Inspired by Mr. Ali Nazarzadeh."}</li></ul></div></details>
      </section>
    `;

    bindGoTabs(container);
    document.getElementById("btnCustomizeDash").addEventListener("click", openDashboardCustomizeModal);
    bindMotivationSettings(container);
    const checkUpdateBtn = document.getElementById("btnCheckUpdate");
    if (checkUpdateBtn) {
      checkUpdateBtn.addEventListener("click", async () => {
        setButtonLoading(checkUpdateBtn, true);
        try { await checkForAppUpdate(true); } finally { setButtonLoading(checkUpdateBtn, false); }
      });
    }
    const refreshAppearance = () => {
      applyAppearance();
      syncAppearanceControls(container);
    };

    container.querySelectorAll("[data-theme-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.updateSetting("theme", btn.getAttribute("data-theme-mode"));
        refreshAppearance();
      });
    });

    container.querySelectorAll("[data-ui-palette]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextPalette = btn.getAttribute("data-ui-palette");
        Store.updateSetting("ui_palette", nextPalette);
        if (nextPalette === CUSTOM_PALETTE_ID) {
          // Seed the custom palette with the color currently on screen so the
          // wheel opens on a sensible starting point instead of resetting.
          if (!getCustomAccentColor()) Store.updateSetting("ui_accent_color", getAppliedAccentColor());
        } else {
          Store.updateSetting("ui_accent_color", "");
        }
        refreshAppearance();
        syncCustomPaletteHint();
      });
    });

    const syncCustomPaletteHint = () => {
      const hint = container.querySelector("#customPaletteHint");
      if (!hint) return;
      hint.textContent = tr(isCustomPalette() ? "theme_custom_palette_active" : "theme_custom_palette_hint", lang);
    };

    // --- Circular color picker (hue/saturation wheel + lightness + color code) ---
    const setupColorStudio = (key, applyColor) => {
      const wheel = container.querySelector(`#${key}Wheel`);
      const knob = container.querySelector(`#${key}WheelKnob`);
      const core = container.querySelector(`#${key}WheelCore`);
      const lightness = container.querySelector(`#${key}Lightness`);
      const hexInput = container.querySelector(`#${key}Hex`);
      const hexError = container.querySelector(`#${key}HexError`);
      if (!wheel || !knob) return;

      const currentHsl = () => hexToHsl(getCustomAccentColor() || getAppliedAccentColor());
      const placeKnob = () => {
        const hsl = currentHsl();
        const angle = (hsl.h * Math.PI) / 180;
        const radius = hsl.s * 50;
        knob.style.left = `${50 + Math.cos(angle) * radius}%`;
        knob.style.top = `${50 + Math.sin(angle) * radius}%`;
        knob.style.setProperty("--knob-color", hslToHex(hsl.h, hsl.s, hsl.l));
        if (core) core.style.background = hslToHex(hsl.h, hsl.s, hsl.l);
        if (lightness) lightness.value = String(Math.round(hsl.l * 100));
        scheduleColorWheel(wheel, hsl.l);
      };

      const colorFromPoint = (clientX, clientY) => {
        const rect = wheel.getBoundingClientRect();
        const radius = rect.width / 2;
        if (!radius) return "";
        const dx = clientX - (rect.left + radius);
        const dy = clientY - (rect.top + radius);
        const distance = Math.min(radius, Math.hypot(dx, dy));
        let hue = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (hue < 0) hue += 360;
        const light = lightness ? Number(lightness.value) / 100 : 0.5;
        return hslToHex(hue, distance / radius, light);
      };

      const pick = (clientX, clientY) => {
        const hex = colorFromPoint(clientX, clientY);
        if (!hex) return;
        applyColor(hex);
      };

      let dragging = false;
      wheel.addEventListener("pointerdown", (event) => {
        dragging = true;
        try { wheel.setPointerCapture(event.pointerId); } catch (_) {}
        event.preventDefault();
        pick(event.clientX, event.clientY);
      });
      wheel.addEventListener("pointermove", (event) => {
        if (!dragging) return;
        event.preventDefault();
        pick(event.clientX, event.clientY);
      });
      const stopDrag = () => { dragging = false; };
      wheel.addEventListener("pointerup", stopDrag);
      wheel.addEventListener("pointercancel", stopDrag);
      wheel.addEventListener("pointerleave", (event) => {
        if (dragging && event.buttons === 0) dragging = false;
      });

      if (lightness) {
        lightness.addEventListener("input", () => {
          const hsl = hexToHsl(getCustomAccentColor() || getAppliedAccentColor());
          applyColor(hslToHex(hsl.h, hsl.s, Number(lightness.value) / 100));
        });
      }

      if (hexInput) {
        const commit = () => {
          const hex = parseColorCode(hexInput.value);
          const valid = Boolean(hex);
          hexInput.classList.toggle("invalid", !valid);
          hexInput.setAttribute("aria-invalid", String(!valid));
          if (hexError) hexError.hidden = valid;
          if (valid) applyColor(hex);
          return valid;
        };
        hexInput.addEventListener("input", () => {
          const hex = parseColorCode(hexInput.value);
          const valid = Boolean(hex);
          hexInput.classList.toggle("invalid", !valid && hexInput.value.trim().length > 0);
          hexInput.setAttribute("aria-invalid", String(!valid && hexInput.value.trim().length > 0));
          if (hexError) hexError.hidden = valid || !hexInput.value.trim();
          if (valid) applyColor(hex);
        });
        hexInput.addEventListener("change", () => {
          if (!commit()) return;
          showToast(tr("toast_saved", lang));
        });
        hexInput.addEventListener("blur", () => {
          // Normalize to the canonical #rrggbb form, or restore the live color
          // when the typed code was not valid.
          hexInput.value = parseColorCode(hexInput.value) || getCustomAccentColor() || getAppliedAccentColor();
          hexInput.classList.remove("invalid");
          hexInput.setAttribute("aria-invalid", "false");
          if (hexError) hexError.hidden = true;
        });
      }

      container.querySelectorAll(`[data-color-studio="${key}"] [data-color-preset]`).forEach((btn) => {
        btn.addEventListener("click", () => {
          const hex = normalizeHexColor(btn.getAttribute("data-color-preset"), "");
          if (!hex) return;
          applyColor(hex);
          syncAppearanceControls(container);
          showToast(tr("toast_saved", lang));
        });
      });

      const refresh = () => {
        if (!container.contains(wheel)) return;
        const hex = getCustomAccentColor() || getAppliedAccentColor();
        if (hexInput && document.activeElement !== hexInput) hexInput.value = hex;
        const studio = container.querySelector(`[data-color-studio="${key}"]`);
        if (studio && key === "accent") studio.setAttribute("data-active", String(isCustomPalette()));
        placeKnob();
      };

      placeKnob();
      colorStudioSync[key] = refresh;
      return { placeKnob, refresh };
    };

    const applyAccentColor = (hex) => {
      Store.updateSetting("ui_accent_color", hex);
      applyAppearance();
      syncAppearanceControls(container);
      syncCustomPaletteHint();
    };

    setupColorStudio("accent", applyAccentColor);

    container.querySelectorAll("[data-ui-background]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextBackground = btn.getAttribute("data-ui-background");
        if (nextBackground === "custom" && !getCustomBackgroundColor()) Store.updateSetting("ui_background_color", currentBackground);
        Store.updateSetting("ui_background", nextBackground);
        refreshAppearance();
      });
    });

    const customAccentInput = document.getElementById("customAccentColor");
    if (customAccentInput) {
      customAccentInput.addEventListener("input", () => {
        Store.updateSetting("ui_accent_color", customAccentInput.value);
        refreshAppearance();
      });
      customAccentInput.addEventListener("change", () => {
        showToast(tr("toast_saved", lang));
      });
    }

    const btnResetAccent = document.getElementById("btnResetAccent");
    if (btnResetAccent) {
      btnResetAccent.addEventListener("click", () => {
        Store.updateSetting("ui_accent_color", "");
        if (isCustomPalette()) Store.updateSetting("ui_palette", "classic");
        refreshAppearance();
        syncCustomPaletteHint();
      });
    }

    const customBackgroundInput = document.getElementById("customBackgroundColor");
    if (customBackgroundInput) {
      customBackgroundInput.addEventListener("input", () => {
        Store.updateSetting("ui_background_color", customBackgroundInput.value);
        Store.updateSetting("ui_background", "custom");
        refreshAppearance();
      });
      customBackgroundInput.addEventListener("change", () => {
        showToast(tr("toast_saved", lang));
      });
    }

    const customBackgroundHex = document.getElementById("customBackgroundHex");
    if (customBackgroundHex) {
      const applyBackgroundHex = () => {
        const hex = parseColorCode(customBackgroundHex.value);
        const typed = customBackgroundHex.value.trim().length > 0;
        customBackgroundHex.classList.toggle("invalid", typed && !hex);
        customBackgroundHex.setAttribute("aria-invalid", String(typed && !hex));
        if (!hex) return false;
        Store.updateSetting("ui_background_color", hex);
        Store.updateSetting("ui_background", "custom");
        applyAppearance();
        syncAppearanceControls(container);
        return true;
      };
      customBackgroundHex.addEventListener("input", applyBackgroundHex);
      customBackgroundHex.addEventListener("change", () => {
        if (applyBackgroundHex()) showToast(tr("toast_saved", lang));
      });
      customBackgroundHex.addEventListener("blur", () => {
        if (parseColorCode(customBackgroundHex.value)) return;
        customBackgroundHex.value = getCustomBackgroundColor() || resolveUiBackground(getPaletteById(getUiPaletteId()), getResolvedTheme());
        customBackgroundHex.classList.remove("invalid");
        customBackgroundHex.setAttribute("aria-invalid", "false");
      });
    }

    const btnResetBackground = document.getElementById("btnResetBackground");
    if (btnResetBackground) {
      btnResetBackground.addEventListener("click", () => {
        Store.updateSetting("ui_background", "auto");
        Store.updateSetting("ui_background_color", "");
        refreshAppearance();
      });
    }

    const btnResetAppearance = document.getElementById("btnResetAppearance");
    if (btnResetAppearance) {
      btnResetAppearance.addEventListener("click", () => {
        Store.updateSetting("ui_palette", "classic");
        Store.updateSetting("ui_accent_color", "");
        Store.updateSetting("ui_background", "auto");
        Store.updateSetting("ui_background_color", "");
        refreshAppearance();
        showToast(tr("toast_saved", lang));
      });
    }

    document.getElementById("switchMask").addEventListener("click", () => {
      Store.updateSetting("mask_amounts", !getMasked());
      applyAppearance();
      renderSettings(container);
    });

    container.querySelectorAll("[data-font-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.updateSetting("font_choice", btn.getAttribute("data-font-choice"));
        applyAppearance();
        renderSettings(container);
      });
    });

    const draftTtlSelect = document.getElementById("draftTtlSelect");
    if (draftTtlSelect) {
      draftTtlSelect.addEventListener("change", () => {
        const minutes = Number(draftTtlSelect.value);
        Store.updateSetting("draft_ttl_minutes", minutes);
        if (minutes === 0) clearTxDraft();
        showToast(tr("toast_saved", lang));
      });
    }

    container.scrollTop = scrollTop;
  }

  // --- Security page (own tab under Settings) ------------------------------
  // The lock, biometrics and recovery code used to sit at the bottom of the
  // long Settings page; they now own a page reached from Settings -> Security.
  function renderSecurity(container) {
    const scrollTop = container.scrollTop;
    const lang = getLang();
    const settings = Store.getSettings();
    const recoveryCode = String(settings.app_recovery_code || "");
    const recoveryCodeUsed = Boolean(recoveryCode && settings.app_recovery_used_at);

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("page_security_title", lang), sub: tr("page_security_sub", lang), backTo: "settings", lang })}
      <section class="ios-card settings-card" aria-label="${tr("security_title", lang)}">
        <div class="section-label">${tr("security_title", lang)}</div>
        <p class="card-desc">${tr("security_desc", lang)}</p>
        <div class="pin-row">
          <input
            type="password"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            class="ios-input"
            id="pinSetupInput"
            maxlength="6"
            placeholder="${tr("pin_placeholder", lang)}"
          />
          <button type="button" class="btn-primary btn-compact" id="btnSavePin">${tr("btn_set_pin", lang)}</button>
        </div>
        ${
          Store.getSettings().app_pin
            ? `<button type="button" class="btn-secondary btn-compact btn-danger-outline" id="btnRemovePin">${tr("btn_remove_pin", lang)}</button>`
            : ""
        }
        ${settings.app_pin
          ? `<div class="biometric-setting"><p class="card-desc">${tr("biometric_setting_desc", lang)}</p><button type="button" class="btn-secondary" id="btnBiometricToggle">${getBiometricCredential() ? tr("biometric_disable", lang) : tr("biometric_enable", lang)}</button></div>`
          : `<p class="biometric-help">${tr("biometric_requires_pin", lang)}</p>`}

        <div class="setting-block recovery-setting">
          <div class="setting-block-head">
            <strong>${tr("security_recovery_title", lang)}</strong>
            <small>${recoveryCode ? tr("security_recovery_set", lang) : tr("security_recovery_unset", lang)}</small>
          </div>
          <p class="color-studio-hint">${tr("security_recovery_desc", lang)}</p>
          ${recoveryCodeUsed ? `<p class="recovery-used-hint">${tr("security_recovery_used_hint", lang)}</p>` : ""}
          ${
            settings.app_pin
              ? `<div class="recovery-setting-actions">
                  <button type="button" class="btn-secondary btn-compact" id="btnCreateRecovery">${recoveryCode ? tr("btn_regenerate_recovery", lang) : tr("btn_create_recovery", lang)}</button>
                  ${recoveryCode ? `<button type="button" class="btn-secondary btn-compact btn-danger-outline" id="btnRemoveRecovery">${tr("btn_remove_recovery", lang)}</button>` : ""}
                </div>`
              : `<p class="biometric-help">${tr("security_recovery_requires_pin", lang)}</p>`
          }
        </div>
      </section>
    `;

    bindGoTabs(container);

    const btnSavePin = document.getElementById("btnSavePin");
    if (btnSavePin) {
      btnSavePin.addEventListener("click", () => {
        const pinInput = document.getElementById("pinSetupInput");
        // The passcode is a short PIN: 4 to 6 digits, nothing longer.
        const rawPin = toEnglishDigits(pinInput.value.trim()).replace(/[^0-9]/g, "").slice(0, 6);
        if (rawPin.length < 4) {
          markFieldError(pinInput);
          alert(tr("err_pin_invalid", lang));
          pinInput.focus();
          return;
        }
        Store.updateSetting("app_pin", rawPin);
        showToast(tr("toast_saved", lang));
        applyAppearance();
        renderSecurity(container);
      });
    }

    const btnRemovePin = document.getElementById("btnRemovePin");
    if (btnRemovePin) {
      btnRemovePin.addEventListener("click", async () => {
        // Turning the lock off is a destructive security change: the user has
        // to prove they know the current passcode first.
        const confirmedPin = await requestPinConfirmation({
          titleKey: "pin_confirm_disable_title",
          bodyKey: "pin_confirm_disable_body",
          confirmKey: "pin_confirm_disable_cta"
        });
        if (confirmedPin === null) return;
        Store.updateSetting("app_pin", "");
        Store.updateSetting("app_biometric", null);
        showToast(tr("pin_disabled_toast", getLang()));
        applyAppearance();
        renderSecurity(container);
      });
    }

    const btnCreateRecovery = document.getElementById("btnCreateRecovery");
    if (btnCreateRecovery) {
      btnCreateRecovery.addEventListener("click", () => {
        const code = generateRecoveryCode();
        Store.updateSetting("app_recovery_code", code);
        Store.updateSetting("app_recovery_created_at", new Date().toISOString());
        Store.updateSetting("app_recovery_used_at", "");
        showRecoveryCodeDialog(code);
        showToast(tr("recovery_toast_created", lang));
        renderSecurity(container);
      });
    }

    const btnRemoveRecovery = document.getElementById("btnRemoveRecovery");
    if (btnRemoveRecovery) {
      btnRemoveRecovery.addEventListener("click", () => {
        Store.updateSetting("app_recovery_code", "");
        Store.updateSetting("app_recovery_created_at", "");
        Store.updateSetting("app_recovery_used_at", "");
        showToast(tr("recovery_toast_removed", lang));
        renderSecurity(container);
      });
    }

    const btnBiometricToggle = document.getElementById("btnBiometricToggle");
    if (btnBiometricToggle) {
      btnBiometricToggle.addEventListener("click", async () => {
        const disabling = Boolean(getBiometricCredential());
        setButtonLoading(btnBiometricToggle, true);
        try {
          if (disabling) {
            Store.updateSetting("app_biometric", null);
            await Store.flush();
            showToast(tr("biometric_disabled_toast", lang));
          } else {
            if (!window.AppBiometric) {
              showToast(tr("biometric_unsupported", lang));
              return;
            }
            const credential = await window.AppBiometric.createCredential(window.location.hostname);
            Store.updateSetting("app_biometric", credential);
            await Store.flush();
            showToast(tr("biometric_enabled_toast", lang));
          }
          applyAppearance();
          renderSecurity(container);
        } catch (error) {
          const message = error && error.name === "NotAllowedError"
            ? "biometric_setup_cancelled"
            : error && error.code === "unsupported"
              ? "biometric_unsupported"
              : "biometric_setup_failed";
          showToast(tr(message, lang));
        } finally {
          setButtonLoading(btnBiometricToggle, false);
        }
      });
    }
    container.scrollTop = scrollTop;
  }

  // --- 9. More hub (dock tab) ---
  // --- First-run walkthrough (replayable from More -> Getting started) ---
  // Each step is pure copy + an emoji, so the tour stays language-aware and
  // works with no extra assets. The last step points users back to More.
  // Line icons keep the tour crisp on every device (emoji glyphs are not
  // guaranteed by the bundled fonts and render as tofu boxes).
  const TUTORIAL_ICONS = {
    welcome: '<path d="M12 3v2M4.9 4.9l1.4 1.4M3 12h2M19 12h2M17.7 6.3l1.4-1.4"/><path d="M8 20a4 4 0 0 1 8 0"/><circle cx="12" cy="12" r="3.2"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.4"/>',
    grid: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
    check: '<path d="M4.5 12.5 9 17l10.5-10.5"/>'
  };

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
    const paths = TUTORIAL_ICONS[name] || TUTORIAL_ICONS.check;
    return `<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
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
  const MOTIVATION_ICONS = {
    chart: '<path d="M4 20V5M4 20h16"/><path d="M8 20v-6M12.5 20V9M17 20v-9.5"/>',
    spark: '<path d="M12 3.5 13.6 9l5.4 1.6L13.6 12 12 17.5 10.4 12 5 10.6 10.4 9Z"/>',
    handshake: '<path d="M3 11.5 7 7.5l3.4 3.4a1.6 1.6 0 0 0 2.3 0L16 7.5l5 4"/><path d="M7 16.5 10.4 20l4.6-4.6 2-2"/>',
    medal: '<circle cx="12" cy="14.5" r="4.5"/><path d="M8.5 10 6 3.5h12L15.5 10"/>',
    pen: '<path d="M4 20h4L20 8l-4-4L4 16v4Z"/><path d="m14.5 5.5 4 4"/>',
    flag: '<path d="M6 21V4"/><path d="M6 4h11l-2 4 2 4H6"/>',
    trend: '<path d="M3 17l5.5-5.5 3.5 3.5L21 6"/><path d="M15 6h6v6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    sun: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v3.5M16 3v3.5"/>',
    moon: '<path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
    bell: '<path d="M6.5 17V11a5.5 5.5 0 0 1 11 0v6"/><path d="M4.5 17h15l-1.2 1.8H5.7Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.4"/>',
    users: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><path d="M16 6.2a3.2 3.2 0 0 1 0 6.1"/><path d="M17.5 14.6a5.5 5.5 0 0 1 3 4.9"/>'
  };

  function motivationIconSvg(name) {
    const paths = MOTIVATION_ICONS[name] || MOTIVATION_ICONS.spark;
    return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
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
                `<span class="motivation-badge"><span aria-hidden="true">${b.icon}</span>${escapeHtml(tr(b.labelKey, lang))}</span>`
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
    if (currentTab === "settings" || currentTab === "dashboard") renderCurrentTab();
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
        if (currentTab === "settings") renderCurrentTab();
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
      if (currentTab !== "dashboard") switchTab("dashboard");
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

  // Line icons for the More hub rows (stroke-based, currentColor).
  const MORE_ICONS = {
    cms: '<path d="M4 5h16M4 12h16M4 19h10"/><circle cx="19" cy="19" r="2"/>',
    converter: '<path d="M4 8h13m0 0-3-3m3 3-3 3M20 16H7m0 0 3-3m-3 3 3 3"/>',
    cards: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6 15h4"/>',
    reports: '<path d="M4 20V9m5 11V5m5 15v-7m5 7V8"/>',
    backup: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/><path d="M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    security: '<path d="M12 3.2 20 6v6c0 4.4-3.2 7.9-8 8.8-4.8-.9-8-4.4-8-8.8V6Z"/><path d="M9.2 12.2l2 2 3.6-3.8"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
    terms: '<path d="M7 3h7l4 4v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    guide: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1 1-1.1 1.8v.4"/><path d="M12 17.2h.01"/>',
    feedback: '<path d="M21 11.6a8.4 8.4 0 0 1-8.5 8.4H8.6L4 22l1.3-4.3A8.4 8.4 0 1 1 21 11.6Z"/><path d="M8.6 10.6h6.8M8.6 14.2h4"/>'
  };

  function moreIconSvg(name) {
    const paths = MORE_ICONS[name] || MORE_ICONS.settings;
    return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  function moreRowHtml(tab, icon, title, sub, lang) {
    return `
      <button type="button" class="setting-row" data-go-tab="${tab}" aria-label="${title}">
        <span class="setting-icon" aria-hidden="true">${moreIconSvg(icon)}</span>
        <span class="setting-info"><strong>${title}</strong><small>${sub}</small></span>
        <span class="chev" aria-hidden="true">${lang === "fa" ? "‹" : "›"}</span>
      </button>`;
  }

  // --- Profiles -------------------------------------------------------------
  // The box at the top of More names the open profile and the dropdown under it
  // lists every profile plus "New profile" at the end of the list. No picture, by
  // request: the colour dot and the name carry the identity.
  function profileBoxHtml(activeProfile, profileName, profileList, lang) {
    const color = activeProfile.color || "classic";
    return `
      <section class="ios-card profile-box" aria-label="${escapeHtml(tr("profile_title", lang))}">
        <button type="button" class="profile-box-main" id="btnProfileMenu" aria-expanded="false" aria-controls="profileMenu" aria-haspopup="listbox">
          <span class="profile-dot" data-profile-color="${color}" aria-hidden="true"></span>
          <span class="profile-box-info">
            <small>${escapeHtml(tr("profile_active_label", lang))}</small>
            <strong id="profileBoxName">${escapeHtml(profileName)}</strong>
          </span>
          <span class="profile-box-count">${escapeHtml(
            tr("profile_count", lang).replace("{n}", String(profileList.length))
          )}</span>
          <span class="chev profile-box-chev" aria-hidden="true">${lang === "fa" ? "‹" : "›"}</span>
        </button>
        <div class="profile-menu" id="profileMenu" role="listbox" aria-label="${escapeHtml(tr("profile_switch", lang))}" hidden>
          ${profileList
            .map(
              (profile) => `
            <button type="button" class="profile-menu-row${profile.active ? " active" : ""}" role="option" aria-selected="${profile.active}" data-profile-switch="${profile.id}">
              <span class="profile-dot" data-profile-color="${profile.color}" aria-hidden="true"></span>
              <span class="profile-menu-info">
                <strong>${escapeHtml(profile.name || tr("profile_default_name", lang))}</strong>
                <small>${escapeHtml(
                  tr("profile_menu_counts", lang)
                    .replace("{t}", String(profile.transactions))
                    .replace("{g}", String(profile.goals))
                )}</small>
              </span>
              ${profile.active ? `<span class="profile-menu-check" aria-hidden="true">✓</span>` : ""}
            </button>`
            )
            .join("")}
          <button type="button" class="profile-menu-row profile-menu-settings" id="btnProfileSettings">
            <span class="profile-menu-plus" aria-hidden="true">⚙</span>
            <span class="profile-menu-info"><strong>${escapeHtml(tr("profile_settings_title", lang))}</strong></span>
          </button>
          <button type="button" class="profile-menu-row profile-menu-new" id="btnProfileNew">
            <span class="profile-menu-plus" aria-hidden="true">+</span>
            <span class="profile-menu-info"><strong>${escapeHtml(tr("profile_new", lang))}</strong></span>
          </button>
        </div>
      </section>`;
  }

  // The profile's own settings page: what makes each profile feel separate without
  // duplicating the whole Settings screen.
  function renderProfileSettings(container) {
    const lang = getLang();
    const activeProfile = Store.getActiveProfile();
    const profile = activeProfile;
    const settings = Store.getSettings();
    const name = profile.name || tr("profile_default_name", lang);
    const color = profile.color || "classic";
    const paletteOfProfile = Store.getSettings().ui_palette;
    const themeMode = getThemeMode();
    const colorOptions = Store.PROFILE_COLORS.map(
      (id) =>
        `<button type="button" class="profile-color${id === color ? " active" : ""}" data-profile-color-pick="${id}" aria-pressed="${id === color}" aria-label="${escapeHtml(
          tr(`palette_${id}`, lang)
        )}"><span data-profile-color="${id}" aria-hidden="true"></span></button>`
    ).join("");
    const currencyId = settings.preferred_currency || "TOMAN";
    const currencies = [
      ["TOMAN", tr("currency_toman", lang)],
      ["USD", "USD"],
      ["EUR", "EUR"],
      ["AED", "AED"],
      ["TRY", "TRY"]
    ];

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("profile_settings_title", lang), sub: name, backTo: "more", lang })}

      <section class="ios-card settings-card" aria-label="${escapeHtml(tr("profile_identity", lang))}">
        <div class="section-label">${escapeHtml(tr("profile_identity", lang))}</div>
        <label class="field-block">
          <span class="field-label">${escapeHtml(tr("profile_name", lang))}</span>
          <input type="text" id="profileNameInput" class="text-input" maxlength="40" value="${escapeHtml(name)}" placeholder="${escapeHtml(
            tr("profile_name_placeholder", lang)
          )}" />
        </label>
        <div class="setting-block">
          <div class="setting-block-head"><strong>${escapeHtml(tr("profile_color", lang))}</strong><small>${escapeHtml(
            tr("profile_color_sub", lang)
          )}</small></div>
          <div class="profile-color-row">${colorOptions}</div>
        </div>
      </section>

      <section class="ios-card settings-card" aria-label="${escapeHtml(tr("profile_appearance", lang))}">
        <div class="section-label">${escapeHtml(tr("profile_appearance", lang))}</div>
        <div class="setting-block">
          <div class="setting-block-head"><strong>${escapeHtml(tr("profile_theme", lang))}</strong><small>${escapeHtml(
            tr("profile_theme_sub", lang)
          )}</small></div>
          <div class="segmented" role="group" aria-label="${escapeHtml(tr("profile_theme", lang))}">
            <button type="button" class="segmented-btn ${themeMode === "light" ? "active" : ""}" data-theme-mode="light" aria-pressed="${themeMode === "light"}">${escapeHtml(
              tr("theme_light", lang)
            )}</button>
            <button type="button" class="segmented-btn ${themeMode === "dark" ? "active" : ""}" data-theme-mode="dark" aria-pressed="${themeMode === "dark"}">${escapeHtml(
              tr("theme_dark", lang)
            )}</button>
            <button type="button" class="segmented-btn ${themeMode === "system" ? "active" : ""}" data-theme-mode="system" aria-pressed="${themeMode === "system"}">${escapeHtml(
              tr("theme_system", lang)
            )}</button>
          </div>
        </div>
      </section>

      <section class="ios-card settings-card" aria-label="${escapeHtml(tr("profile_finance", lang))}">
        <div class="section-label">${escapeHtml(tr("profile_finance", lang))}</div>
        <label class="field-block">
          <span class="field-label">${escapeHtml(tr("profile_budget", lang))}</span>
          <input type="text" inputmode="numeric" id="profileBudgetInput" class="text-input" value="${escapeHtml(
            String(Store.getSettings().monthly_budget_toman || 0)
          )}" />
          <small class="field-hint">${escapeHtml(tr("profile_budget_hint", lang))}</small>
        </label>
        <div class="setting-block">
          <div class="setting-block-head"><strong>${escapeHtml(tr("profile_currency", lang))}</strong><small>${escapeHtml(
            tr("profile_currency_sub", lang)
          )}</small></div>
          <div class="segmented segmented-wrap" role="group" aria-label="${escapeHtml(tr("profile_currency", lang))}">
            ${currencies
              .map(
                ([code, label]) =>
                  `<button type="button" class="segmented-btn ${currencyId === code ? "active" : ""}" data-profile-currency="${code}" aria-pressed="${
                    currencyId === code
                  }">${escapeHtml(label)}</button>`
              )
              .join("")}
          </div>
        </div>
      </section>

      <section class="ios-card settings-card" aria-label="${escapeHtml(tr("profile_manage", lang))}">
        <div class="section-label">${escapeHtml(tr("profile_manage", lang))}</div>
        <button type="button" class="setting-row" id="btnProfileDuplicate">
          <span class="setting-icon" aria-hidden="true">${moreIconSvg("backup")}</span>
          <span class="setting-info"><strong>${escapeHtml(tr("profile_duplicate", lang))}</strong><small>${escapeHtml(
            tr("profile_duplicate_sub", lang)
          )}</small></span>
        </button>
        <button type="button" class="setting-row setting-row-danger" id="btnProfileDelete"${
          Store.listProfiles().length <= 1 ? " disabled" : ""
        }>
          <span class="setting-icon" aria-hidden="true">${moreIconSvg("trash")}</span>
          <span class="setting-info"><strong>${escapeHtml(tr("profile_delete", lang))}</strong><small>${escapeHtml(
            Store.listProfiles().length <= 1 ? tr("profile_delete_last", lang) : tr("profile_delete_sub", lang)
          )}</small></span>
        </button>
      </section>
    `;

    bindProfileSettings(container);
  }

  function bindProfileSettings(container) {
    const lang = getLang();
    const id = Store.getActiveProfileId();
    const nameInput = container.querySelector("#profileNameInput");
    if (nameInput) {
      const commit = () => {
        Store.renameProfile(id, nameInput.value);
        const active = Store.getActiveProfile();
        // The page head carries the profile name as its subtitle.
        const sub = container.querySelector(".page-head .page-sub, .page-sub");
        if (sub) sub.textContent = active.name || tr("profile_default_name", lang);
      };
      nameInput.addEventListener("change", commit);
      nameInput.addEventListener("blur", commit);
    }
    container.querySelectorAll("[data-profile-color-pick]").forEach((swatch) => {
      swatch.addEventListener("click", () => {
        const color = swatch.getAttribute("data-profile-color-pick");
        Store.updateProfileAppearance(id, { color });
        // Colour is also this profile's palette, so its appearance follows at once.
        Store.updateSetting("ui_palette", color);
        applyAppearance();
        renderCurrentTab();
      });
    });
    container.querySelectorAll("[data-theme-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.updateSetting("theme", btn.getAttribute("data-theme-mode"));
        applyAppearance();
        renderCurrentTab();
      });
    });
    const budget = container.querySelector("#profileBudgetInput");
    if (budget) {
      budget.addEventListener("change", () => {
        const value = Number(toEnglishDigits(budget.value).replace(/[^0-9]/g, ""));
        Store.updateSetting("monthly_budget_toman", Number.isFinite(value) && value > 0 ? value : 0);
        showToast(tr("profile_saved", lang));
      });
    }
    container.querySelectorAll("[data-profile-currency]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.updateSetting("preferred_currency", btn.getAttribute("data-profile-currency"));
        renderCurrentTab();
      });
    });
    const duplicate = container.querySelector("#btnProfileDuplicate");
    if (duplicate) {
      duplicate.addEventListener("click", () => {
        const active = Store.getActiveProfile();
        const created = Store.duplicateProfile(id, `${active.name || tr("profile_default_name", lang)} 2`);
        if (created) {
          showToast(tr("profile_duplicated", lang));
          openProfileCreateSheetSafe(created);
        }
      });
    }
    const del = container.querySelector("#btnProfileDelete");
    if (del) {
      del.addEventListener("click", () => {
        const result = Store.deleteProfile(id);
        if (!result.ok) {
          showToast(tr("profile_delete_last", lang));
          return;
        }
        applyAppearance();
        currentTab = "more";
        renderCurrentTab();
        showToast(tr("profile_deleted", lang));
      });
    }
    bindGoTabs(container);
  }

  // Duplicating from inside the settings page should show the result, so the app
  // switches to the copy and lands on More where the box is visible.
  function openProfileCreateSheetSafe(created) {
    if (!created) return;
    Store.setActiveProfile(created.id);
    applyAppearance();
    currentTab = "more";
    renderCurrentTab();
  }

  // Wires the box on More: open/close the dropdown, switch profile, create one, and
  // reach the profile's settings page.
  function bindProfileBox(container) {
    const button = container.querySelector("#btnProfileMenu");
    const menu = container.querySelector("#profileMenu");
    if (button && menu) {
      button.addEventListener("click", () => {
        const open = menu.hidden;
        menu.hidden = !open;
        button.setAttribute("aria-expanded", String(open));
      });
      container.querySelectorAll("[data-profile-switch]").forEach((row) => {
        row.addEventListener("click", () => {
          const id = row.getAttribute("data-profile-switch");
          if (!Store.setActiveProfile(id)) return;
          // The whole app follows the profile: theme, palette, categories and the
          // ledger all changed underneath, so a full re-render is the honest move.
          applyAppearance();
          renderCurrentTab();
        });
      });
    }
    const newBtn = container.querySelector("#btnProfileNew");
    if (newBtn) newBtn.addEventListener("click", () => openProfileCreateSheet());
    const settingsBtn = container.querySelector("#btnProfileSettings");
    if (settingsBtn) {
      settingsBtn.addEventListener("click", () => {
        currentTab = "profile";
        renderCurrentTab();
      });
    }
  }

  // A small sheet for naming a new profile and picking its colour.
  function openProfileCreateSheet() {
    const lang = getLang();
    const overlay = document.getElementById("profileSheet");
    const list = document.getElementById("profileSheetColors");
    if (!overlay || !list) return;
    const nameInput = document.getElementById("profileSheetName");
    nameInput.value = "";
    overlay.dataset.picked = Store.PROFILE_COLORS[Store.listProfiles().length % Store.PROFILE_COLORS.length];
    list.innerHTML = Store.PROFILE_COLORS.map(
      (id) =>
        `<button type="button" class="profile-color${id === overlay.dataset.picked ? " active" : ""}" data-profile-sheet-color="${id}" aria-pressed="${
          id === overlay.dataset.picked
        }" aria-label="${escapeHtml(tr(`palette_${id}`, lang))}"><span data-profile-color="${id}" aria-hidden="true"></span></button>`
    ).join("");
    overlay.hidden = false;
    setTimeout(() => nameInput.focus(), 30);
  }

  function bindProfileSheet() {
    const overlay = document.getElementById("profileSheet");
    if (!overlay) return;
    const nameInput = document.getElementById("profileSheetName");
    const colors = document.getElementById("profileSheetColors");
    const create = document.getElementById("btnProfileCreate");
    const cancel = document.getElementById("btnProfileCancel");
    if (colors) {
      colors.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-profile-sheet-color]");
        if (!btn) return;
        overlay.dataset.picked = btn.getAttribute("data-profile-sheet-color");
        colors.querySelectorAll("[data-profile-sheet-color]").forEach((other) => {
          const on = other === btn;
          other.classList.toggle("active", on);
          other.setAttribute("aria-pressed", String(on));
        });
      });
    }
    const submit = () => {
      const lang = getLang();
      const name = (nameInput.value || "").trim();
      if (!name) {
        showToast(tr("profile_name_required", lang));
        nameInput.focus();
        return;
      }
      const created = Store.createProfile(name, { color: overlay.dataset.picked || "classic" });
      closeProfileCreateSheet();
      if (!created) return;
      // A new profile is empty by design; land on More so the box shows it.
      applyAppearance();
      currentTab = "more";
      renderCurrentTab();
      showToast(tr("profile_created", lang));
    };
    if (create) create.addEventListener("click", submit);
    if (nameInput) {
      nameInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submit();
        }
      });
    }
    if (cancel) cancel.addEventListener("click", closeProfileCreateSheet);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeProfileCreateSheet();
    });
  }

  function closeProfileCreateSheet() {
    const overlay = document.getElementById("profileSheet");
    if (overlay) overlay.hidden = true;
  }

  function renderMore(container) {
    const lang = getLang();
    const groups = [
      {
        key: "tools",
        label: tr("more_group_tools", lang),
        rows: [
          ["converter", "converter", tr("tab_converter", lang), tr("more_converter_sub", lang)],
          ["cards", "cards", tr("bank_cards", lang), tr("more_cards_sub", lang)],
          ["reports", "reports", tr("reports_title", lang), tr("more_reports_sub", lang)]
        ]
      },
      {
        key: "data",
        label: tr("more_group_data", lang),
        rows: [
          ["cms", "cms", tr("cms_title", lang), tr("more_cms_sub", lang)],
          ["backup", "backup", tr("backup_title", lang), tr("more_backup_sub", lang)],
          ["settings", "settings", tr("page_settings_title", lang), tr("more_settings_sub", lang)]
        ]
      },
      {
        key: "about",
        label: tr("more_group_about", lang),
        rows: [
          ["guide", "guide", tr("guide_title", lang), tr("more_guide_sub", lang)],
          ["terms", "terms", tr("terms_title", lang), tr("more_terms_sub", lang)],
          ["feedback", "feedback", tr("feedback_title", lang), tr("more_feedback_sub", lang)]
        ]
      }
    ];

    const activeProfile = Store.getActiveProfile();
    const profileName = activeProfile.name || tr("profile_default_name", lang);
    const profileList = Store.listProfiles();

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("more_title", lang), sub: tr("more_subtitle", lang), lang })}
      ${profileBoxHtml(activeProfile, profileName, profileList, lang)}
      ${groups
        .map(
          (group) => `
        <section class="ios-card settings-group" aria-label="${group.label}">
          <div class="section-label">${group.label}</div>
          ${group.rows.map(([tab, icon, title, sub]) => moreRowHtml(tab, icon, title, sub, lang)).join("")}
        </section>`
        )
        .join("")}
      <section class="ios-card privacy-note">
        <span class="privacy-note-icon" aria-hidden="true">${lockIconSvg()}</span>
        <div class="privacy-note-body">
          <h3 class="card-title">${tr("privacy_local_title", lang)}</h3>
          <p class="note-text">${tr("privacy_local_desc", lang)}</p>
        </div>
      </section>
    `;

    bindProfileBox(container);
    bindGoTabs(container);
  }

  // --- Device identity ------------------------------------------------------
  // Not an account: a random secret created on this device and kept in the
  // encrypted store. It lets the server recognise the same install so it can
  // read back its own tickets, and it is the only thing sent as an identity -
  // never an email, a name or anything from the ledger. Creating it touches no
  // existing data: a device that already has one keeps it forever.
  let deviceRegisterBusy = false;
  let deviceRetryTimer = null;

  function randomHex(bytes) {
    const buffer = new Uint8Array(bytes);
    crypto.getRandomValues(buffer);
    return Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function readDeviceIdentity() {
    const stored = Store.getSettings().device_identity;
    return stored && stored.secret ? stored : null;
  }

  function deviceHeaders() {
    const identity = readDeviceIdentity();
    return identity ? { "x-device-id": identity.id || "", "x-device-secret": identity.secret } : {};
  }

  // A failed registration is retried once, quietly, a little later.
  function markDevicePending(identity) {
    const current = readDeviceIdentity() || identity;
    Store.updateSetting("device_identity", { ...current, pending: true });
    if (deviceRetryTimer) return;
    deviceRetryTimer = setTimeout(() => {
      deviceRetryTimer = null;
      ensureDeviceIdentity();
    }, 15000);
    // In a browser this is a number; in a test runner it keeps the process alive.
    if (deviceRetryTimer && typeof deviceRetryTimer.unref === "function") deviceRetryTimer.unref();
  }

  // Called once per visit; registering an already-known secret is a no-op on the
  // server and returns the same device id, so this can run every launch.
  function ensureDeviceIdentity() {
    const existing = readDeviceIdentity();
    const identity = existing || { id: "", secret: randomHex(32), created_at: new Date().toISOString() };
    if (!existing) Store.updateSetting("device_identity", identity);
    const settled = identity.id && !identity.pending;
    if (settled || deviceRegisterBusy) return Promise.resolve(identity);
    // The flag is raised before the body runs, so it is always lowered again -
    // even when the request fails before it is made (offline, old browser).
    deviceRegisterBusy = true;
    return (async () => {
      try {
        const response = await fetch("/api/devices/register", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-device-secret": identity.secret },
          body: JSON.stringify({ appVersion: APP_BUILD.version, locale: getLang() })
        });
        if (response.ok) {
          const data = await response.json();
          if (data && data.device_id) {
            const current = readDeviceIdentity() || identity;
            Store.updateSetting("device_identity", { ...current, id: data.device_id, pending: false });
          }
        } else if (response.status === 503) {
          // No backend on this deployment: remember to retry later.
          markDevicePending(identity);
        }
      } catch (_) {
        markDevicePending(identity);
      } finally {
        deviceRegisterBusy = false;
      }
      return readDeviceIdentity() || identity;
    })();
  }

  // --- Feedback (More sub-page) ---------------------------------------------
  // The ledger never leaves this device. This page is the one place that talks
  // to a server, and it sends only what is typed into it - plus, while the
  // switch stays on, the app version and language. Each ticket keeps its own
  // token on the device; the token is what lets this device read the reply, so
  // nobody else can, not even with the database in hand.
  const FEEDBACK_API = "/api/feedback";
  const FEEDBACK_KINDS = ["idea", "critic", "problem"];
  const FEEDBACK_MIN = 5;
  const FEEDBACK_MAX = 2000;
  let feedbackKind = "idea";
  let feedbackSending = false;
  let feedbackLastSent = null;
  let feedbackOpenedAt = Date.now();

  // --- Feedback inbox (admin side) ------------------------------------------
  // There is no account system: the admin is whoever holds the ADMIN_TOKEN. It
  // is entered once on this device (five taps on the Feedback title) and kept in
  // the encrypted store like any other setting. While it is absent there is no
  // button, no panel and no request - a normal user only ever sees the form.
  const FEEDBACK_ADMIN_FILTERS = ["", "pending", "answered"];
  let feedbackView = "user";
  let feedbackAdminState = { tickets: [], pending: 0, filter: "", loading: false, error: null };
  let feedbackTitleTaps = 0;
  let feedbackTitleTapTimer = null;

  // The page password (ADMIN_PAGE_KEY on the server) is exchanged for a 12-hour
  // session; only that session is kept on the device. The service credential
  // (ADMIN_TOKEN) is never typed in the app, so leaking a device cannot leak it.
  function feedbackAdminSession() {
    const session = Store.getSettings().feedback_admin_session;
    if (!session || !session.token) return null;
    const expires = Date.parse(session.expires_at || "");
    if (!Number.isFinite(expires) || expires <= Date.now()) return null;
    return session;
  }

  function setFeedbackAdminSession(session) {
    Store.updateSetting("feedback_admin_session", session || null);
  }

  function feedbackAdminSignedIn() {
    return Boolean(feedbackAdminSession());
  }

  function openFeedbackAdminSignIn() {
    const overlay = document.getElementById("feedbackAdminOverlay");
    const input = document.getElementById("feedbackAdminToken");
    const error = document.getElementById("feedbackAdminError");
    if (!overlay || !input) return;
    const lang = getLang();
    input.value = "";
    input.type = "password";
    const title = document.getElementById("feedbackAdminTitle");
    const hint = document.getElementById("feedbackAdminHint");
    const label = document.getElementById("feedbackAdminTokenLabel");
    const signIn = document.getElementById("btnFeedbackAdminSignIn");
    const cancel = document.getElementById("btnFeedbackAdminCancel");
    if (title) title.textContent = tr("feedback_admin_signin_title", lang);
    if (hint) hint.textContent = tr("feedback_admin_signin_hint", lang);
    if (label) label.textContent = tr("feedback_admin_token_label", lang);
    if (signIn) signIn.textContent = tr("feedback_admin_signin", lang);
    if (cancel) cancel.textContent = tr("btn_cancel", lang);
    if (error) {
      error.hidden = true;
      error.textContent = "";
    }
    overlay.hidden = false;
    try {
      input.focus({ preventScroll: true });
    } catch (_) {}
  }

  function closeFeedbackAdminSignIn() {
    const overlay = document.getElementById("feedbackAdminOverlay");
    const input = document.getElementById("feedbackAdminToken");
    if (input) input.value = "";
    if (overlay) overlay.hidden = true;
  }

  function showFeedbackAdminError(key) {
    const error = document.getElementById("feedbackAdminError");
    if (!error) return;
    error.textContent = tr(key, getLang());
    error.hidden = false;
  }

  async function submitFeedbackAdminSignIn() {
    const input = document.getElementById("feedbackAdminToken");
    const button = document.getElementById("btnFeedbackAdminSignIn");
    const key = input ? input.value.trim() : "";
    const lang = getLang();
    if (!key) {
      openFeedbackAdminSignIn();
      return;
    }
    if (button) button.disabled = true;
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key })
      });
      if (response.status === 401) {
        showFeedbackAdminError("feedback_admin_bad_key");
        return;
      }
      if (response.status === 429) {
        showFeedbackAdminError("feedback_admin_locked");
        return;
      }
      if (response.status === 503) {
        showFeedbackAdminError("feedback_admin_unavailable");
        return;
      }
      if (!response.ok) {
        showFeedbackAdminError("feedback_offline");
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!data.token) {
        showFeedbackAdminError("feedback_offline");
        return;
      }
      setFeedbackAdminSession({ token: data.token, expires_at: data.expires_at });
      if (input) input.value = "";
      closeFeedbackAdminSignIn();
      feedbackView = "admin";
      feedbackAdminState = { tickets: [], pending: 0, filter: "", loading: true, error: null };
      renderCurrentTab();
      showToast(tr("feedback_admin_signed_in", lang));
    } catch (_) {
      showFeedbackAdminError("feedback_offline");
    } finally {
      if (button) button.disabled = false;
    }
  }

  function signOutFeedbackAdmin() {
    setFeedbackAdminSession(null);
    feedbackView = "user";
    feedbackAdminState = { tickets: [], pending: 0, filter: "", loading: false, error: null };
    closeFeedbackAdminSignIn();
    renderCurrentTab();
    showToast(tr("feedback_admin_signed_out", getLang()));
  }

  async function fetchAdminTickets(status = "") {
    const session = feedbackAdminSession();
    if (!session) throw Object.assign(new Error("no session"), { kind: "auth" });
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    let response;
    try {
      response = await fetch(`/api/admin/tickets${query}`, {
        headers: { Authorization: `Bearer ${session.token}` }
      });
    } catch (_) {
      throw Object.assign(new Error("offline"), { kind: "offline" });
    }
    if (response.status === 401) throw Object.assign(new Error("unauthorized"), { kind: "auth" });
    if (response.status === 503) throw Object.assign(new Error("not configured"), { kind: "config" });
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { kind: "offline" });
    const data = await response.json().catch(() => ({}));
    return { tickets: Array.isArray(data.tickets) ? data.tickets : [], pending: Number(data.pending) || 0 };
  }

  async function loadFeedbackAdminTickets(container) {
    const lang = getLang();
    feedbackAdminState.loading = true;
    feedbackAdminState.error = null;
    const holder = container ? container.querySelector("#adminTicketList") : document.getElementById("adminTicketList");
    if (holder) holder.innerHTML = `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_admin_loading", lang))}</p>`;
    try {
      const { tickets, pending } = await fetchAdminTickets(feedbackAdminState.filter);
      feedbackAdminState.tickets = tickets;
      feedbackAdminState.pending = pending;
    } catch (error) {
      feedbackAdminState.error = (error && error.kind) || "offline";
      feedbackAdminState.tickets = [];
    } finally {
      feedbackAdminState.loading = false;
    }
    if (currentTab === "feedback" && feedbackView === "admin") renderFeedbackAdminTickets();
  }

  function feedbackAdminTicketHtml(ticket, lang) {
    const answered = ticket.status === "answered";
    const contact = ticket.contact
      ? ` · <a class="feedback-admin-contact" href="mailto:${escapeHtml(ticket.contact)}" dir="ltr">${escapeHtml(ticket.contact)}</a>`
      : "";
    return `
      <article class="feedback-ticket feedback-admin-ticket" data-admin-ticket="${escapeHtml(ticket.id)}">
        <div class="feedback-ticket-head">
          <span class="feedback-ticket-id">${escapeHtml(ticket.id)}</span>
          <span class="feedback-status ${answered ? "answered" : "pending"}">${escapeHtml(
            feedbackStatusLabel(ticket.status, lang)
          )}</span>
        </div>
        <p class="feedback-ticket-meta">${escapeHtml(
          tr(`feedback_kind_${ticket.kind || "idea"}`, lang)
        )} · ${escapeHtml(formatIsoShort(ticket.created_at, lang))}${contact}</p>
        <p class="feedback-ticket-body">${escapeHtml(ticket.body || "")}</p>
        ${
          answered && ticket.reply
            ? `<div class="feedback-reply"><span class="feedback-reply-label">${escapeHtml(tr("feedback_reply_label", lang))}</span><p>${escapeHtml(
                ticket.reply
              )}</p></div>`
            : ""
        }
        <textarea class="feedback-textarea feedback-admin-reply" data-admin-reply="${escapeHtml(
          ticket.id
        )}" rows="3" placeholder="${escapeHtml(tr("feedback_admin_reply_placeholder", lang))}" aria-label="${escapeHtml(
          tr("feedback_admin_reply_placeholder", lang)
        )}">${escapeHtml(ticket.reply || "")}</textarea>
        <button type="button" class="btn-primary btn-compact feedback-admin-send" data-admin-send="${escapeHtml(
          ticket.id
        )}">${escapeHtml(tr(answered ? "feedback_admin_update" : "feedback_admin_send", lang))}</button>
      </article>`;
  }

  function renderFeedbackAdminTickets() {
    const holder = document.getElementById("adminTicketList");
    if (!holder) return;
    const lang = getLang();
    const state = feedbackAdminState;
    if (state.error === "auth") {
      holder.innerHTML = `<div class="feedback-admin-error" role="alert">
          <p class="note-text">${escapeHtml(tr("feedback_admin_expired", lang))}</p>
          <button type="button" class="btn-secondary btn-compact" id="btnFeedbackAdminReauth">${escapeHtml(
            tr("feedback_admin_signin", lang)
          )}</button>
        </div>`;
      const reauth = document.getElementById("btnFeedbackAdminReauth");
      if (reauth) reauth.addEventListener("click", openFeedbackAdminSignIn);
      return;
    }
    if (state.error === "config") {
      holder.innerHTML = `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_unavailable", lang))}</p>`;
      return;
    }
    if (state.error === "offline") {
      holder.innerHTML = `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_offline", lang))}</p>`;
      return;
    }
    if (!state.tickets.length) {
      holder.innerHTML = `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_admin_empty", lang))}</p>`;
      return;
    }
    holder.innerHTML = state.tickets.map((ticket) => feedbackAdminTicketHtml(ticket, lang)).join("");
  }

  async function sendFeedbackAdminReply(id, button) {
    const input = document.querySelector(`[data-admin-reply="${id}"]`);
    const reply = input ? input.value.trim() : "";
    const lang = getLang();
    if (reply.length < 2) {
      showToast(tr("feedback_admin_reply_empty", lang));
      if (input) {
        try {
          input.focus({ preventScroll: true });
        } catch (_) {}
      }
      return;
    }
    if (button) button.disabled = true;
    try {
      const response = await fetch("/api/admin/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${(feedbackAdminSession() || {}).token || ""}` },
        body: JSON.stringify({ id, reply })
      });
      if (response.status === 401) {
        feedbackAdminState.error = "auth";
        renderFeedbackAdminTickets();
        return;
      }
      if (!response.ok) {
        showToast(tr("feedback_offline", lang));
        return;
      }
      const target = feedbackAdminState.tickets.find((ticket) => ticket.id === id);
      if (target) {
        target.status = "answered";
        target.reply = reply;
        target.replied_at = new Date().toISOString();
      }
      showToast(tr("feedback_admin_saved", lang));
      renderFeedbackAdminTickets();
    } catch (_) {
      showToast(tr("feedback_offline", lang));
    } finally {
      if (button) button.disabled = false;
    }
  }

  function renderFeedbackAdmin(container) {
    const lang = getLang();
    const state = feedbackAdminState;
    const pendingSuffix = state.pending > 0 ? ` · ${formatNumber(state.pending, lang)}` : "";
    container.innerHTML = `
      ${pageHeadHtml({
        title: tr("feedback_admin_title", lang),
        sub: tr("feedback_admin_sub", lang),
        backTo: "more",
        lang,
        actionHtml: `<button type="button" class="btn-secondary btn-compact" id="btnFeedbackAdminSignOut">${escapeHtml(
          tr("feedback_admin_signout", lang)
        )}</button>`
      })}
      <div class="cms-subnav feedback-admin-filters" role="tablist" aria-label="${escapeHtml(tr("feedback_admin_title", lang))}">
        ${FEEDBACK_ADMIN_FILTERS.map(
          (filter) =>
            `<button type="button" role="tab" class="chip-btn${
              filter === state.filter ? " active" : ""
            }" data-admin-filter="${filter}" aria-selected="${filter === state.filter}">${escapeHtml(
              tr(
                filter === "" ? "feedback_admin_all" : filter === "pending" ? "feedback_admin_pending" : "feedback_admin_answered",
                lang
              )
            )}${filter === "" ? escapeHtml(pendingSuffix) : ""}</button>`
        ).join("")}
      </div>
      <section class="ios-card feedback-admin-panel">
        <div class="feedback-history-head">
          <div class="section-label">${tr("feedback_admin_list_label", lang)}</div>
          <button type="button" class="btn-secondary btn-compact" id="btnAdminRefresh">${escapeHtml(tr("feedback_admin_refresh", lang))}</button>
        </div>
        <div id="adminTicketList"></div>
      </section>
      <section class="ios-card feedback-admin-telegram">
        <div class="section-label">${escapeHtml(tr("feedback_admin_telegram", lang))}</div>
        <p class="note-text">${escapeHtml(tr("feedback_admin_telegram_hint", lang))}</p>
      </section>
    `;

    // The admin view is redrawn on its own, so the back button needs its
    // listener here; without it the only way out was the dock.
    bindGoTabs(container);

    const signOut = document.getElementById("btnFeedbackAdminSignOut");
    if (signOut) signOut.addEventListener("click", signOutFeedbackAdmin);

    const refresh = document.getElementById("btnAdminRefresh");
    if (refresh) refresh.addEventListener("click", () => loadFeedbackAdminTickets(container));

    container.querySelectorAll("[data-admin-filter]").forEach((chip) => {
      chip.addEventListener("click", () => {
        feedbackAdminState.filter = chip.getAttribute("data-admin-filter") || "";
        container.querySelectorAll("[data-admin-filter]").forEach((other) => {
          const on = other === chip;
          other.classList.toggle("active", on);
          other.setAttribute("aria-selected", String(on));
        });
        loadFeedbackAdminTickets(container);
      });
    });

    // Delegated: the list is replaced every time the tickets reload.
    const list = document.getElementById("adminTicketList");
    if (list) {
      list.addEventListener("click", (event) => {
        const btn = event.target && event.target.closest ? event.target.closest("[data-admin-send]") : null;
        if (!btn) return;
        sendFeedbackAdminReply(btn.getAttribute("data-admin-send"), btn);
      });
    }

    if (state.loading || (!state.tickets.length && !state.error)) {
      loadFeedbackAdminTickets(container);
    } else {
      renderFeedbackAdminTickets();
    }
  }

  // Five taps on the page title open the sign-in window; a normal user never
  // needs it and never sees the result (no token, no Manage button).
  function bindFeedbackAdminGate(titleEl) {
    if (!titleEl) return;
    titleEl.classList.add("feedback-admin-gate");
    titleEl.addEventListener("click", () => {
      feedbackTitleTaps += 1;
      clearTimeout(feedbackTitleTapTimer);
      feedbackTitleTapTimer = setTimeout(() => {
        feedbackTitleTaps = 0;
      }, 2000);
      if (feedbackTitleTaps >= 5) {
        feedbackTitleTaps = 0;
        openFeedbackAdminSignIn();
      }
    });
  }

  function bindFeedbackAdminSignIn() {
    const overlay = document.getElementById("feedbackAdminOverlay");
    const input = document.getElementById("feedbackAdminToken");
    const signIn = document.getElementById("btnFeedbackAdminSignIn");
    const cancel = document.getElementById("btnFeedbackAdminCancel");
    if (signIn) signIn.addEventListener("click", submitFeedbackAdminSignIn);
    if (cancel) cancel.addEventListener("click", closeFeedbackAdminSignIn);
    if (input) {
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submitFeedbackAdminSignIn();
        }
      });
    }
    if (overlay) {
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay) closeFeedbackAdminSignIn();
      });
    }
  }


  function readFeedbackTickets() {
    const raw = Store.getSettings().feedback_tickets;
    // A ticket normally proves itself with the token it was born with. One that
    // was recovered through the device identity has no token; the device header
    // is what proves ownership for those, so it must not be dropped here.
    return Array.isArray(raw) ? raw.filter((ticket) => ticket && ticket.id && (ticket.token || ticket.device_owned)) : [];
  }

  function writeFeedbackTickets(list) {
    Store.updateSetting("feedback_tickets", list.slice(0, 50));
  }

  function feedbackStatusLabel(status, lang) {
    return tr(status === "answered" ? "feedback_answered" : "feedback_pending", lang);
  }

  function feedbackTicketHtml(ticket, lang) {
    const kindLabel = tr(`feedback_kind_${ticket.kind || "idea"}`, lang);
    return `
      <article class="feedback-ticket" data-ticket-id="${escapeHtml(ticket.id)}">
        <div class="feedback-ticket-head">
          <span class="feedback-ticket-id">${escapeHtml(ticket.id)}</span>
          <span class="feedback-status ${ticket.status === "answered" ? "answered" : "pending"}">${escapeHtml(
            feedbackStatusLabel(ticket.status, lang)
          )}</span>
        </div>
        <p class="feedback-ticket-body">${escapeHtml(ticket.body || "")}</p>
        <p class="feedback-ticket-meta">${escapeHtml(kindLabel)} · ${escapeHtml(formatIsoShort(ticket.created_at, lang))}</p>
        ${
          ticket.reply
            ? `<div class="feedback-reply"><span class="feedback-reply-label">${escapeHtml(tr("feedback_reply_label", lang))}</span><p>${escapeHtml(
                ticket.reply
              )}</p></div>`
            : ""
        }
        <button type="button" class="feedback-delete" data-delete-ticket="${escapeHtml(ticket.id)}">${escapeHtml(
          tr("feedback_delete", lang)
        )}</button>
      </article>`;
  }

  function feedbackListHtml(lang) {
    const list = readFeedbackTickets();
    if (!list.length) return `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_empty", lang))}</p>`;
    return list.map((ticket) => feedbackTicketHtml(ticket, lang)).join("");
  }

  // Asks the server for the state of the tickets this device owns. One call for
  // all of them, only when the page is opened (or the refresh button is used).
  async function refreshFeedbackTickets(options = {}) {
    const list = readFeedbackTickets();
    const identity = readDeviceIdentity();
    const knowsDevice = Boolean(identity && identity.id);
    // Nothing to ask about - unless this device is registered, in which case the
    // server can hand back every ticket it ever sent.
    if (!list.length && !knowsDevice) return false;
    await ensureDeviceIdentity();
    const response = await fetch(`${FEEDBACK_API}/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...deviceHeaders() },
      body: JSON.stringify({ tickets: list.map((ticket) => ({ id: ticket.id, token: ticket.token })) })
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const rows = Array.isArray(data.tickets) ? data.tickets : [];
    const answeredFromDevice = Boolean(data.device_id);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const merged = list.map((ticket) => {
      const fresh = byId.get(ticket.id);
      if (!fresh) return ticket;
      return {
        ...ticket,
        status: fresh.status || ticket.status,
        reply: fresh.reply || "",
        replied_at: fresh.replied_at || null
      };
    });
    if (answeredFromDevice) {
      // Reading the device's own history also brings back tickets whose local
      // copy is gone (a cleared list, a fresh install of the page).
      const known = new Set(merged.map((ticket) => ticket.id));
      rows.forEach((row) => {
        if (known.has(row.id)) return;
        merged.push({
          id: row.id,
          token: "",
          device_owned: true,
          kind: row.kind || "idea",
          body: row.body || "",
          status: row.status || "pending",
          reply: row.reply || "",
          replied_at: row.replied_at || null,
          created_at: row.created_at
        });
      });
    }
    writeFeedbackTickets(merged);
    const holder = document.getElementById("feedbackList");
    if (holder) holder.innerHTML = feedbackListHtml(getLang());
    if (!options.silent) {
      const answered = merged.filter((ticket) => ticket.status === "answered").length;
      showToast(tr(answerQuestionKey(answered), getLang()));
    }
    return true;
  }

  function answerQuestionKey(count) {
    return count > 0 ? "feedback_replies_ready" : "feedback_no_reply_yet";
  }

  async function sendFeedback(text, contact) {
    // The app version and language always travel with a ticket: they say what the
    // report is about, never who wrote it. The device header is only an identity
    // secret created on this device (see ensureDeviceIdentity).
    await ensureDeviceIdentity();
    const response = await fetch(FEEDBACK_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...deviceHeaders() },
      body: JSON.stringify({
        body: text,
        kind: feedbackKind,
        contact,
        locale: getLang(),
        appVersion: APP_BUILD.version,
        elapsed: Date.now() - feedbackOpenedAt,
        website: ""
      })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.message || `HTTP ${response.status}`);
      error.code = payload.error || "";
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function renderFeedback(container) {
    const lang = getLang();
    feedbackOpenedAt = Date.now();
    if (feedbackView === "admin" && feedbackAdminSignedIn()) {
      renderFeedbackAdmin(container);
      return;
    }
    feedbackView = "user";
    const tickets = readFeedbackTickets();
    const adminSignedIn = feedbackAdminSignedIn();
    container.innerHTML = `
      ${pageHeadHtml({
        title: tr("feedback_title", lang),
        sub: tr("feedback_subtitle", lang),
        backTo: "more",
        lang,
        actionHtml: adminSignedIn
          ? `<button type="button" class="btn-secondary btn-compact feedback-manage" id="btnFeedbackManage">${escapeHtml(
              tr("feedback_manage", lang)
            )}</button>`
          : ""
      })}
      <section class="ios-card feedback-privacy">
        <span class="feedback-lock" aria-hidden="true">${lockIconSvg()}</span>
        <p class="note-text">${tr("feedback_privacy_hint", lang)}</p>
      </section>
      ${
        feedbackLastSent
          ? `<section class="ios-card feedback-sent" role="status">
              <strong>${escapeHtml(tr("feedback_sent", lang))} · ${escapeHtml(feedbackLastSent.id)}</strong>
              <p class="note-text">${escapeHtml(tr("feedback_sent_hint", lang))}</p>
            </section>`
          : ""
      }
      <section class="ios-card feedback-form">
        <div class="section-label">${tr("feedback_form_label", lang)}</div>
        <div class="feedback-kinds" role="group" aria-label="${escapeHtml(tr("feedback_form_label", lang))}">
          ${FEEDBACK_KINDS.map(
            (kind) =>
              `<button type="button" class="chip-btn feedback-kind${kind === feedbackKind ? " active" : ""}" data-feedback-kind="${kind}" aria-pressed="${
                kind === feedbackKind
              }">${escapeHtml(tr(`feedback_kind_${kind}`, lang))}</button>`
          ).join("")}
        </div>
        <textarea id="feedbackBody" class="feedback-textarea" maxlength="${FEEDBACK_MAX}" rows="5" placeholder="${escapeHtml(
          tr("feedback_placeholder", lang)
        )}" aria-label="${escapeHtml(tr("feedback_form_label", lang))}"></textarea>
        <div class="feedback-counter"><span id="feedbackCount">0</span> / ${FEEDBACK_MAX}</div>
        <input id="feedbackContact" class="feedback-input" type="email" inputmode="email" autocomplete="email" placeholder="${escapeHtml(
          tr("feedback_contact_label", lang)
        )}" aria-label="${escapeHtml(tr("feedback_contact_label", lang))}" />
        <p class="field-hint">${tr("feedback_contact_hint", lang)}</p>
        <button type="button" class="btn-primary feedback-send" id="btnSendFeedback">${escapeHtml(tr("feedback_send", lang))}</button>
      </section>
      <section class="ios-card feedback-history">
        <div class="feedback-history-head">
          <div class="section-label">${tr("feedback_history_title", lang)}</div>
          <button type="button" class="btn-secondary btn-compact" id="btnRefreshFeedback">${escapeHtml(tr("feedback_check", lang))}</button>
        </div>
        <div id="feedbackList">${feedbackListHtml(lang)}</div>
      </section>
    `;

    const bodyInput = document.getElementById("feedbackBody");
    const countEl = document.getElementById("feedbackCount");
    const sendBtn = document.getElementById("btnSendFeedback");

    bodyInput.addEventListener("input", () => {
      countEl.textContent = String(bodyInput.value.length);
    });

    container.querySelectorAll("[data-feedback-kind]").forEach((chip) => {
      chip.addEventListener("click", () => {
        feedbackKind = chip.getAttribute("data-feedback-kind");
        container.querySelectorAll("[data-feedback-kind]").forEach((other) => {
          const on = other === chip;
          other.classList.toggle("active", on);
          other.setAttribute("aria-pressed", String(on));
        });
      });
    });

    sendBtn.addEventListener("click", async () => {
      if (feedbackSending) return;
      const text = bodyInput.value.trim();
      const contact = document.getElementById("feedbackContact").value.trim();
      if (text.length < FEEDBACK_MIN) {
        showToast(tr("feedback_too_short", lang));
        bodyInput.focus();
        return;
      }
      if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact)) {
        showToast(tr("feedback_bad_email", lang));
        return;
      }
      feedbackSending = true;
      const original = sendBtn.textContent;
      sendBtn.disabled = true;
      sendBtn.textContent = tr("feedback_sending", lang);
      try {
        const created = await sendFeedback(text, contact);
        const list = readFeedbackTickets();
        list.unshift({
          id: created.id,
          token: created.token,
          body: text,
          kind: feedbackKind,
          status: created.status || "pending",
          reply: "",
          replied_at: null,
          created_at: created.created_at || new Date().toISOString()
        });
        writeFeedbackTickets(list);
        feedbackLastSent = { id: created.id };
        renderFeedback(container);
        showToast(tr("feedback_sent", lang));
      } catch (error) {
        if (error.status === 404 || error.status === 501 || error.code === "not_configured") {
          showToast(tr("feedback_unavailable", lang));
        } else if (error.code === "schema_missing" || error.status === 503) {
          // Not the person's fault and retrying will not help until the
          // deployment is migrated: say so instead of "try again".
          showToast(tr("feedback_server_outdated", lang));
        } else if (error.code === "rate_limited") {
          showToast(tr("feedback_rate_limited", lang));
        } else if (error.code === "bad_contact") {
          showToast(tr("feedback_bad_email", lang));
        } else {
          showToast(tr("feedback_failed", lang));
        }
        sendBtn.disabled = false;
        sendBtn.textContent = original;
      } finally {
        feedbackSending = false;
      }
    });

    const refreshBtn = document.getElementById("btnRefreshFeedback");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", async () => {
        refreshBtn.disabled = true;
        try {
          const did = await refreshFeedbackTickets();
          if (!did) showToast(tr("feedback_empty", lang));
        } catch (_) {
          showToast(tr("feedback_offline", lang));
        } finally {
          refreshBtn.disabled = false;
        }
      });
    }

    // Delegated, because the reply check below re-renders this list on its own.
    const listEl = document.getElementById("feedbackList");
    if (listEl) {
      listEl.addEventListener("click", async (event) => {
        const btn = event.target && event.target.closest ? event.target.closest("[data-delete-ticket]") : null;
        if (!btn) return;
        const id = btn.getAttribute("data-delete-ticket");
        const ticket = readFeedbackTickets().find((row) => row.id === id);
        if (!ticket) return;
        if (!window.confirm(tr("feedback_delete_confirm", lang))) return;
        try {
          const response = await fetch(`${FEEDBACK_API}/${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: { ...(ticket.token ? { "x-ticket-token": ticket.token } : {}), ...deviceHeaders() }
          });
          if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
          writeFeedbackTickets(readFeedbackTickets().filter((row) => row.id !== id));
          const holder = document.getElementById("feedbackList");
          if (holder) holder.innerHTML = feedbackListHtml(lang);
          showToast(tr("feedback_deleted", lang));
        } catch (_) {
          showToast(tr("feedback_offline", lang));
        }
      });
    }

    // There is no visible admin control any more: the way in is five taps on the
    // page title (bindFeedbackAdminGate below), which a normal user never
    // triggers and which leaves no button for a stranger to poke at.
    const manageBtn = document.getElementById("btnFeedbackManage");
    if (manageBtn) {
      manageBtn.addEventListener("click", () => {
        feedbackView = "admin";
        feedbackAdminState = { tickets: [], pending: 0, filter: "", loading: true, error: null };
        renderCurrentTab();
      });
    }
    // Every re-render replaced the header, so the back button had no listener
    // and the page could only be left through the dock. Bind it here, next to
    // the other controls this page owns.
    bindGoTabs(container);
    bindFeedbackAdminGate(container.querySelector(".page-title"));
    // The page is where the identity matters, so a pending registration retries here.
    ensureDeviceIdentity();

    // One quiet check per visit, so a reply shows up without anyone hunting for it.
    if (tickets.length) {
      refreshFeedbackTickets({ silent: true }).catch(() => {});
    }
  }

  // --- 10. Terms of Service & Privacy (More sub-page) ---
  function renderTerms(container) {
    const lang = getLang();
    const copy = lang === "fa" ? {
      summaryTitle: "خلاصه ساده",
      intro: "این صفحه درباره همین نسخه وب‌آیفون برنامه است و به زبان ساده توضیح می‌دهد چه داده‌ای ذخیره می‌شود، چه چیزی ممکن است از دستگاه خارج شود، هر رمز چه کاری انجام می‌دهد و چه مسئولیت‌هایی بر عهده شماست.",
      summary: [
        "برنامه محلی است: حساب کاربری، ورود، همگام‌سازی ابری یا سرور توسعه‌دهنده برای نگهداری سوابق مالی شما ندارد.",
        "تراکنش‌ها و سایر سوابق داخل همین مرورگر و روی همین دستگاه، به‌صورت رمزنگاری‌شده ذخیره می‌شوند و کد برنامه آن‌ها را برای تبلیغات یا تحلیل رفتار به سرویس‌های ردیابی نمی‌فرستد.",
        "پشتیبان‌گیری بر عهده شماست. اگر داده مرورگر یا کلید رمزنگاری روی دستگاه پاک شود، سوابق فقط از فایل پشتیبانی که قبلاً گرفته‌اید قابل بازگردانی است.",
        "هنگام بارگذاری فونت و فایل‌های برنامه یا وقتی خودتان نرخ ارز را به‌روز می‌کنید، سرویس‌های شبکه اطلاعات فنی معمول درخواست مانند نشانی IP و نوع مرورگر را می‌بینند؛ متن تراکنش‌ها، پیامک‌ها و اطلاعات کارت‌ها در این درخواست‌ها فرستاده نمی‌شود."
      ],
      sections: [
        {
          title: "چه اطلاعاتی در برنامه ذخیره می‌شود؟",
          paragraphs: ["برنامه فقط اطلاعاتی را نگه می‌دارد که برای قابلیت‌هایش وارد یا ایجاد می‌کنید. در نخستین اجرا ممکن است داده نمونه برای آشنایی با برنامه وجود داشته باشد."],
          bullets: [
            "تراکنش‌ها: مبلغ، عنوان، نوع، دسته‌بندی، حساب یا کارت، طرف حساب، تاریخ، اولویت، برچسب و یادداشت.",
            "هدف‌ها و مبالغ ثبت‌شده برای هر هدف، به‌همراه فهرست‌های سفارشی مانند دسته‌بندی‌ها، حساب‌ها، طرف حساب‌ها، برچسب‌ها و عنوان‌های آماده.",
            "مشخصات اختیاری کارت بانکی که خودتان وارد می‌کنید؛ مانند نام کارت، بانک، صاحب حساب، شماره کارت یا حساب، شبا و مانده‌ای که خودتان وارد می‌کنید یا از پیامک واردشده خوانده می‌شود.",
            "تنظیماتی مانند زبان، حالت روشنایی، پالت و پس‌زمینه، فونت، چیدمان خانه، پنهان‌سازی مبالغ، نرخ‌های ارز ذخیره‌شده و PIN اختیاری برنامه.",
            "هرگز رمز اینترنت‌بانک، رمز کارت، CVV2 یا تاریخ انقضای کارت را وارد نکنید؛ برنامه به آن‌ها نیاز ندارد."
          ]
        },
        {
          title: "داده‌ها کجا و چطور ذخیره می‌شوند؟",
          bullets: [
            "داده‌ها در حافظه مرورگر، برای همان نشانی دقیق وب‌سایت و همان نمایه مرورگر ذخیره می‌شوند. عوض‌کردن دستگاه، مرورگر یا نشانی سایت، داده‌ها را خودکار منتقل نمی‌کند.",
            "کل وضعیت برنامه پیش از نوشته‌شدن در localStorage با AES-256-GCM رمزنگاری می‌شود. کلید تصادفی دستگاه در IndexedDB و به‌صورت غیرقابل‌استخراج (non-extractable) نگهداری می‌شود.",
            "وقتی برنامه باز است، داده برای نمایش و ویرایش در حافظه رمزگشایی می‌شود. رمزنگاریِ ذخیره‌سازی، از داده‌ای که روی صفحه باز یا دستگاه آلوده دیده می‌شود محافظت نمی‌کند.",
            "پیش‌نویس ناتمام تراکنش جدید فقط در حافظه جاری برنامه و برای مدت انتخاب‌شده در تنظیمات نگه داشته می‌شود؛ در ذخیره رمزنگاری‌شده یا فایل پشتیبان نوشته نمی‌شود و با انقضا یا بارگذاری دوباره صفحه از بین می‌رود.",
            "برنامه به مرورگر امن (HTTPS یا localhost) و IndexedDB نیاز دارد. اگر کلید دستگاه گم شود یا داده رمزنگاری‌شده آسیب ببیند، برنامه نباید بی‌سروصدا آن را با داده نمونه جایگزین کند؛ برای بازیابی به فایل پشتیبان نیاز دارید."
          ]
        },
        {
          title: "پشتیبان‌گیری و بازیابی",
          bullets: [
            "از مسیر «بیشتر ← مدیریت داده» می‌توانید پشتیبان JSON بگیرید. برنامه برای فایل خروجی گذرواژه‌ای با حداقل ۸ نویسه می‌خواهد و فایل را با کلیدی برگرفته از همان گذرواژه، با PBKDF2-SHA256 و 600,000 تکرار، و با AES-256-GCM رمزنگاری می‌کند.",
            "گذرواژه پشتیبان در برنامه ذخیره نمی‌شود و راهی برای بازنشانی آن وجود ندارد. اگر گذرواژه را فراموش کنید یا فایل آسیب ببیند، آن پشتیبان قابل خواندن نیست. فایل و گذرواژه را جداگانه و امن نگه دارید.",
            "فایل پشتیبان شامل تراکنش‌ها، هدف‌ها، فهرست‌ها و کارت‌های ذخیره‌شده، نرخ‌های ارز و بعضی تنظیمات نمایشی است؛ بنابراین حتی در حالت رمزنگاری‌شده هم آن را فایل حساس بدانید و فقط در جای مورداعتماد نگه دارید.",
            "هنگام بازیابی، اگر فایل رمزنگاری‌شده باشد گذرواژه خواسته می‌شود. فایل‌های JSON قدیمیِ بدون رمز هم پذیرفته می‌شوند؛ با آن‌ها مانند سند مالی خوانا رفتار کنید و نسخه‌های قدیمی بدون رمز را امن نگه دارید یا حذف کنید.",
            "بازیابی در این نسخه «ادغام» است: رکورد هم‌شناسه به‌روز و رکورد تازه اضافه می‌شود و رکورد فعلی‌ای که در فایل نیست معمولاً باقی می‌ماند؛ فهرست هدف‌ها جایگزین می‌شود و تنظیمات، PIN و اطلاعات زیست‌سنجی این نسخه از فایل بازیابی نمی‌شوند. پیش از واردکردن هر فایل، از وضعیت فعلی پشتیبان بگیرید و نتیجه را بررسی کنید.",
            "خروجی CSV برای صفحه‌گسترده است، رمزنگاری نشده و پشتیبان کامل محسوب نمی‌شود. آن را فقط وقتی بسازید و نگه دارید که با خوانا بودن اطلاعات تراکنش‌ها مشکلی ندارید."
          ]
        },
        {
          title: "گذرواژه پشتیبان، PIN برنامه و پنهان‌سازی مبالغ چه فرقی دارند؟",
          bullets: [
            "گذرواژه پشتیبان: فقط فایل JSON صادرشده را رمزنگاری می‌کند تا نسخه‌ای که بیرون از دستگاه نگه می‌دارید بدون گذرواژه خوانده نشود. برنامه را قفل نمی‌کند و کلید ذخیره‌سازی روی دستگاه را تغییر نمی‌دهد.",
            "PIN برنامه: یک قفل نمایشی اختیاری با حداقل ۴ نویسه است که هنگام بازکردن برنامه یا قفل دستی خواسته می‌شود. اگر فعال کنید، Face ID یا اثر انگشت هم فقط همین قفل نمایشی را باز می‌کند؛ کلید خصوصی را احرازگر/سیستم‌عامل مدیریت می‌کند و برنامه فقط کلید عمومی را در تنظیمات رمزنگاری‌شده نگه می‌دارد. PIN و زیست‌سنجی برای ساخت کلید رمزنگاری دستگاه یا پشتیبان استفاده نمی‌شوند؛ پس در برابر دسترسی فنی به دستگاه یا نمایه مرورگر، به‌تنهایی کافی نیستند. در برنامه راه بازنشانی PIN وجود ندارد.",
            "پنهان‌سازی مبالغ: فقط عددها را روی صفحه با نقطه نشان می‌دهد تا دیگران با نگاه‌کردن به صفحه آن‌ها را نبینند. داده را رمزنگاری یا حذف نمی‌کند و عنوان‌ها، تاریخ‌ها یا جزئیات کارت را لزوماً پنهان نمی‌کند؛ مبلغ داخل فرم ویرایش ممکن است دیده شود.",
            "قفل خود گوشی، رمز دستگاه و قابلیت‌های زیست‌سنجی سیستم‌عامل جدا از برنامه‌اند و همچنان مهم‌ترین لایه محافظت از دستگاه گم‌شده یا در دست دیگران هستند."
          ]
        },
        {
          title: "کارت بانکی، پیامک و حافظه موقت (Clipboard)",
          bullets: [
            "برنامه به بانک شما وارد نمی‌شود، موجودی را از بانک نمی‌خواند و پول جابه‌جا نمی‌کند. بخش کارت فقط برای ثبت و نمایش اطلاعاتی است که خودتان وارد می‌کنید.",
            "متن پیامک بانکی روی همین دستگاه و داخل مرورگر تحلیل می‌شود. برنامه فقط وقتی دکمه جای‌گذاری از کلیپ‌بورد را می‌زنید و مرورگر اجازه می‌دهد، متن کلیپ‌بورد را می‌خواند.",
            "وقتی در جزئیات کارت دکمه کپی را می‌زنید، مقدار انتخاب‌شده در کلیپ‌بورد دستگاه قرار می‌گیرد. نحوه دسترسی برنامه‌های دیگر به کلیپ‌بورد، به سیستم‌عامل و تنظیمات شما بستگی دارد.",
            "اگر اطلاعات کارت را لازم ندارید، آن را وارد نکنید. هر داده‌ای که وارد نکنید، در پشتیبان هم نخواهد بود."
          ]
        },
        {
          title: "آیا سرویس‌های شخص ثالث داده جمع می‌کنند؟",
          paragraphs: ["پاسخ کوتاه: کد این برنامه حساب کاربری، تبلیغات، ابزار تحلیل رفتار یا ردیاب داخلی ندارد و تراکنش‌ها، هدف‌ها، کارت‌ها، پیامک‌ها و تنظیمات شما را به سرور توسعه‌دهنده یا سرویس تحلیل ارسال نمی‌کند؛ اما «هیچ داده‌ای هرگز به هیچ سرویس بیرونی نمی‌رسد» دقیق نیست، چون برای بارگذاری برنامه و نرخ ارز، درخواست‌های شبکه عادی انجام می‌شود."],
          bullets: [
            "میزبان وب‌سایت و شبکه تحویل فونت jsDelivr هنگام دریافت فایل‌های برنامه و فونت‌ها می‌توانند نشانی IP، زمان درخواست، نوع مرورگر و دستگاه و فایل درخواستی را ببینند و طبق سیاست خودشان ثبت کنند. این اطلاعات فنی است و شامل متن سوابق مالی شما نمی‌شود.",
            "فقط وقتی در مبدل ارز دکمه به‌روزرسانی نرخ را می‌زنید، برنامه برای نرخ عمومی USDT/ریال به Nobitex و در صورت نیاز Tetherland، و برای نسبت‌های جهانی دلار به currency-api روی jsDelivr و در صورت نیاز open.er-api.com درخواست HTTPS می‌فرستد. مبلغ واردشده در مبدل و هیچ رکورد مالی در این درخواست‌ها قرار نمی‌گیرد؛ بااین‌حال آن سرویس‌ها فراداده معمول شبکه را می‌بینند.",
            "Service Worker فایل‌های خود برنامه را برای استفاده آفلاین روی دستگاه نگه می‌دارد و ابزار جمع‌آوری داده نیست.",
            "اگر فایل پشتیبان یا CSV را در فضای ابری، ایمیل یا پیام‌رسان بفرستید، یا همگام‌سازی و پشتیبان‌گیری مرورگر و سیستم‌عامل را فعال کرده باشید، آن سرویس‌ها طبق تنظیمات و سیاست خودشان ممکن است نسخه‌ای از فایل یا داده مرورگر داشته باشند. این انتخاب‌ها بیرون از کنترل برنامه است."
          ]
        },
        {
          title: "امنیت چه چیزهایی را پوشش نمی‌دهد؟",
          bullets: [
            "هیچ نرم‌افزاری امنیت مطلق تضمین نمی‌کند. بدافزار، افزونه مخرب، مرورگر یا سیستم‌عامل آلوده، دستگاه باز و بدون قفل، یا نسخه جعلی برنامه می‌تواند داده نمایان‌شده را ببیند یا تغییر دهد.",
            "رمزنگاری روی دستگاه در برابر کپی‌شدن صرفِ متن localStorage بدون کلید جداگانه کمک می‌کند؛ اما اگر کسی به همان نمایه مرورگر و کلید روی دستگاه دسترسی اجرایی داشته باشد، مرورگر می‌تواند داده را برای برنامه رمزگشایی کند.",
            "برنامه را فقط از نشانی مورداعتماد باز کنید، دستگاه و مرورگر را به‌روز نگه دارید، قفل دستگاه را فعال کنید و گذرواژه پشتیبان را در اختیار دیگران یا صفحه‌های ناشناس نگذارید.",
            "برنامه حساب کاربری یا احراز هویتِ سروری ندارد. اگر زیست‌سنجی را فعال کنید، مرورگر و احرازگر دستگاه فقط قفل نمایشی را به‌صورت محلی تأیید می‌کنند؛ چون نسخه‌ای از داده‌ها روی سرور نیست، برنامه نمی‌تواند کلید دستگاه، PIN یا گذرواژه پشتیبان فراموش‌شده را بازیابی کند."
          ]
        },
        {
          title: "کنترل، حذف و از دست رفتن داده",
          bullets: [
            "رکوردها را می‌توانید داخل برنامه ویرایش یا حذف کنید. «پاک‌کردن همه داده‌ها» تراکنش‌ها و هدف‌های محلی را حذف می‌کند و «بارگذاری داده نمونه» آن‌ها را جایگزین می‌کند؛ پیش از هر دو، پشتیبان رمزنگاری‌شده بگیرید.",
            "حذف داخل برنامه، فایل‌های JSON و CSV صادرشده، تصویر صفحه، متن کلیپ‌بورد یا نسخه‌هایی را که جای دیگر فرستاده‌اید حذف نمی‌کند؛ آن‌ها را جداگانه پاک کنید.",
            "داده محلی تا وقتی آن را حذف نکنید یا مرورگر حافظه سایت را پاک نکند باقی می‌ماند. پاک‌کردن داده وب‌سایت در تنظیمات مرورگر، حذف نمایه مرورگر یا از دست رفتن کلید IndexedDB می‌تواند دسترسی به سوابق محلی را برای همیشه از بین ببرد.",
            "حذف نماد برنامه از صفحه اصلی لزوماً داده وب‌سایت را در مرورگر پاک نمی‌کند. برای حذف کامل، داده وب‌سایت همین نشانی را از تنظیمات مرورگر پاک کنید و فایل‌های پشتیبان را هم جداگانه مدیریت کنید."
          ]
        },
        {
          title: "شرایط استفاده و مسئولیت‌ها",
          bullets: [
            "این برنامه ابزار ثبت شخصی امور مالی است؛ بانک، سرویس پرداخت، حسابدار یا مشاور مالی، مالیاتی و حقوقی نیست و پول جابه‌جا نمی‌کند.",
            "درستی مبلغ‌ها، تاریخ‌ها، دسته‌بندی‌ها و نتیجه گزارش‌ها به داده‌ای که وارد می‌کنید بستگی دارد. ارقام مهم را با اسناد رسمی و حساب بانکی خودتان تطبیق دهید.",
            "نرخ‌های ارز از سرویس‌های بیرونی می‌آیند و ممکن است با تأخیر، ناقص، نادرست یا در دسترس نباشند. برای تصمیم مالی مهم فقط به نرخ نمایش‌داده‌شده تکیه نکنید.",
            "برنامه «همان‌طور که هست» ارائه می‌شود و تا حد مجاز قانون، تضمینی برای بی‌خطا یا همیشه در دسترس بودن آن وجود ندارد. نگه‌داشتن پشتیبان‌های منظم و امن، مسئولیت شماست.",
            "این شرایط ممکن است در نسخه‌های تازه به‌روز شود. تاریخ بالای همین صفحه را بررسی کنید؛ ادامه استفاده پس از به‌روزرسانی یعنی نسخه تازه برای استفاده بعدی شما اعمال می‌شود."
          ]
        }
      ]
    } : {
      summaryTitle: "The short version",
      intro: "This page applies to this iPhone web app. In plain language, it explains what is stored, what may leave your device, what each password does, and which responsibilities remain yours.",
      summary: [
        "The app is local-first: it has no account, sign-in, cloud sync or developer server holding your financial records.",
        "Your records are stored encrypted in this browser on this device. The app code does not send them to advertisers or analytics services.",
        "Backups are your responsibility. If browser data or the on-device encryption key is lost, records can only be recovered from a backup you exported earlier.",
        "When app files/fonts load, or when you refresh exchange rates, network services see ordinary technical request metadata such as IP address and browser type. Your transaction text, SMS text and card details are not included in those requests."
      ],
      sections: [
        {
          title: "What information is stored?",
          paragraphs: ["The app keeps only the information needed for its features and entered or created by you. Sample data may be present on first use so you can explore the app."],
          bullets: [
            "Transactions: amount, title, type, category, account/card, merchant or payee, date, priority, tags and notes.",
            "Goals and goal entries, plus custom lists such as categories, accounts, merchants, tags and quick titles.",
            "Optional bank-card details you type, such as card name, bank, holder, card/account number, Sheba/IBAN and a balance you enter or one read from an SMS you import.",
            "Preferences such as language, light/dark mode, palette and background, font, Home layout, amount masking, saved exchange rates and your optional app PIN.",
            "Never enter internet-bank passwords, card PINs, CVV2 values or card expiry dates. The app does not need them."
          ]
        },
        {
          title: "Where and how is data stored?",
          bullets: [
            "Data is stored in browser storage for this app's exact website origin and browser profile. Changing device, browser or website address does not copy it automatically.",
            "The full app state is encrypted with AES-256-GCM before it is written to localStorage. A random device key is kept in IndexedDB as a non-extractable Web Crypto key.",
            "While the app is open, data is decrypted in memory so it can be shown and edited. Storage encryption does not hide data that is already open on screen or exposed by a compromised device.",
            "An unfinished new-transaction draft is kept only in the app's current memory for the lifetime chosen in Settings; it is not written to encrypted storage or backups and disappears when it expires or the page reloads.",
            "A secure browser context (HTTPS or localhost) and IndexedDB are required. If the device key is lost or encrypted data is damaged, the app is designed not to silently replace it with sample data; you will need a backup to recover."
          ]
        },
        {
          title: "Backups and restoring",
          bullets: [
            "From More → Data Management you can export a JSON backup. The app asks for a passphrase of at least 8 characters and encrypts the file with a key derived through PBKDF2-SHA256 (600,000 iterations) and AES-256-GCM.",
            "The backup passphrase is not stored by the app and cannot be reset. If you forget it, or the file is damaged, that backup cannot be read. Keep the file and passphrase separately and safely.",
            "A backup includes transactions, goals, saved lists and cards, exchange rates and some display settings. Treat even an encrypted backup as a sensitive file and store it only somewhere you trust.",
            "When restoring, an encrypted file asks for its passphrase. Older plaintext JSON backups are also accepted; treat them as readable financial documents and secure or delete old plaintext copies.",
            "Restore in this version merges data: matching records are updated, new records are added, and existing records absent from the file usually remain. The goals list is replaced, while this app's preferences, PIN and biometric credential are not restored from the file. Export your current data before importing and review the result.",
            "CSV export is for spreadsheets. It is readable plain text, is not encrypted and is not a complete backup. Create or keep it only if you are comfortable with its transaction details being readable."
          ]
        },
        {
          title: "Backup passphrase vs. app PIN vs. hiding amounts",
          bullets: [
            "Backup passphrase: encrypts only the exported JSON file so a copy kept outside the device cannot be read without it. It does not lock the app or change the on-device storage key.",
            "App PIN: an optional interface lock of at least 4 characters shown when the app starts or when you lock it manually. If enabled, Face ID or fingerprint can also unlock only this interface lock; the platform authenticator manages the private key; the app stores only its public key in encrypted settings. Neither PIN nor biometrics derives the device or backup encryption keys, so this lock alone is not enough against technical access to the device or browser profile. There is no PIN reset inside the app.",
            "Hide Amounts: only replaces amounts on screen with bullets to reduce shoulder-surfing. It does not encrypt or delete data, may not hide titles, dates or card details, and an amount may be visible inside its edit form.",
            "Your phone passcode and operating-system protections are separate from the app and remain the most important protection if the device is lost or handled by someone else."
          ]
        },
        {
          title: "Bank cards, SMS and the clipboard",
          bullets: [
            "The app does not sign in to your bank, fetch your bank balance or move money. Card pages only record and display information you enter yourself.",
            "Bank SMS text is parsed locally in the browser on this device. The clipboard is read only after you tap the paste button and the browser grants access.",
            "When you tap copy in card details, the selected value is placed on the device clipboard. How other apps can access the clipboard depends on your operating system and settings.",
            "If you do not need card details in the app, do not enter them. Anything you never enter also will not be in a backup."
          ]
        },
        {
          title: "Do third-party services collect data?",
          paragraphs: ["Short answer: this app contains no account system, advertising, built-in behavioural analytics or trackers, and its code does not upload your transactions, goals, cards, SMS text or settings to a developer server or analytics service. It would not be accurate to say that no outside service ever receives any data, because ordinary network requests are needed to load the app and refresh rates."],
          bullets: [
            "The website host and the jsDelivr font CDN can see and may log your IP address, request time, browser/device information and the files requested when app code and fonts load. That is technical request metadata, not the contents of your financial records.",
            "Only when you tap refresh in the currency converter does the app request a public USDT/Rial rate from Nobitex, or Tetherland if needed, and global USD ratios from currency-api via jsDelivr, or open.er-api.com if needed. The amount typed into the converter and your financial records are not included; those providers still see ordinary network metadata.",
            "The service worker caches the app's own files on the device for offline use. It is not a data-collection tool.",
            "If you store a backup or CSV in cloud storage, email or a messenger, or enable browser/operating-system backup features, those services may hold copies under their own settings and policies. Those choices are outside the app's control."
          ]
        },
        {
          title: "What security cannot protect against",
          bullets: [
            "No software can guarantee absolute security. Malware, a malicious extension, a compromised browser or operating system, an unlocked device, or a fake copy of the app could view or change data shown on the device.",
            "On-device encryption helps if the localStorage text alone is copied without its separate browser key. If an attacker can run code in the same browser profile with access to that key, the browser can decrypt data for the app.",
            "Open the app only from a trusted address, keep the device and browser updated, use a device passcode, and do not enter your backup passphrase into copies or pages you do not trust.",
            "The app has no account or server-side identity check. If you enable biometrics, the browser and device authenticator verify only the local interface lock; because the app holds no server copy, it cannot recover a lost device key, PIN or backup passphrase for you."
          ]
        },
        {
          title: "Your control, deletion and data loss",
          bullets: [
            "You can edit or delete individual records in the app. Clear All removes local transactions and goals, while Restore Demo Data replaces them; export an encrypted backup before using either option.",
            "Deleting inside the app does not delete exported JSON or CSV files, screenshots, clipboard contents or copies you sent elsewhere. Delete those separately.",
            "Local data remains until you delete it or the browser clears website storage. Clearing website data, deleting the browser profile or losing the IndexedDB key can make local records permanently inaccessible.",
            "Removing the app icon from the Home Screen may not erase Safari website data. For complete removal, clear this website's data in the browser settings and manage backup files separately."
          ]
        },
        {
          title: "Terms of use and your responsibilities",
          bullets: [
            "This is a personal record-keeping tool. It is not a bank, payment service, accountant, or financial, tax or legal adviser, and it does not move money.",
            "The accuracy of amounts, dates, categories and reports depends on the data you enter. Check important figures against your official records and bank statements.",
            "Exchange rates come from external services and may be delayed, incomplete, wrong or unavailable. Do not rely only on a displayed rate for an important financial decision.",
            "The app is provided as-is, to the extent permitted by law, without a guarantee that it will be error-free or always available. Keeping regular, secure backups is your responsibility.",
            "These terms may be updated in future versions. Check the date at the top of this page; continuing to use the app after an update means the revised terms apply to your later use."
          ]
        }
      ]
    };

    const renderBullets = (items) => items && items.length
      ? `<ul class="terms-list">${items.map((item) => `<li>${item}</li>`).join("")}</ul>`
      : "";
    const renderParagraphs = (items) => (items || []).map((item) => `<p>${item}</p>`).join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("terms_title", lang), sub: tr("terms_subtitle", lang), backTo: "more", lang })}

      <section class="ios-card more-note-card terms-section" aria-label="${copy.summaryTitle}">
        <h3 class="card-title">${copy.summaryTitle}</h3>
        <p>${copy.intro}</p>
        ${renderBullets(copy.summary)}
        <p class="terms-updated">${tr("terms_updated", lang)}</p>
      </section>

      ${copy.sections.map((section, index) => `
        <section class="ios-card terms-section">
          <h3 class="card-title">${formatNumber(index + 1, lang)}. ${section.title}</h3>
          ${renderParagraphs(section.paragraphs)}
          ${renderBullets(section.bullets)}
        </section>`).join("")}
    `;

    bindGoTabs(container);
  }

  function openSmsImportModal() {
    const lang = getLang();
    const backdrop = document.getElementById("txModalBackdrop");
    const sheet = document.getElementById("txModalSheet");
    backdrop.classList.add("open", "sms-dialog-open");
    sheet.classList.remove("has-sticky-actions");
    sheet.innerHTML = `<div class="sheet-handle"></div>
      <div class="card-header"><h3 class="card-title">${lang === "fa" ? "ثبت سریع تراکنش از پیامک" : "Import transaction from SMS"}</h3><button type="button" class="icon-pill-btn" id="btnCloseSmsImport" aria-label="${lang === "fa" ? "بستن" : "Close"}">✕</button></div>
      <p class="words-preview">${lang === "fa" ? "متن کامل پیامک را جای‌گذاری کنید تا تراکنش و مانده کارت استخراج شود." : "Paste the complete bank SMS to extract the transaction and card balance."}</p>
      <textarea class="ios-input sms-input" id="bankSmsInput" rows="6" placeholder="${lang === "fa" ? "پیامک کامل را اینجا جای‌گذاری کنید…" : "Paste the complete SMS here…"}"></textarea>
      <details class="sms-templates">
        <summary>${tr("sms_templates_title", lang)}</summary>
        <ul>
          <li><strong>${tr("sms_template_bloom_name", lang)}</strong> ${tr("sms_template_bloom", lang)}</li>
          <li><strong>${tr("sms_template_melli_name", lang)}</strong> ${tr("sms_template_melli", lang)}</li>
          <li><strong>${tr("sms_template_numbered_name", lang)}</strong> ${tr("sms_template_numbered", lang)}</li>
          <li><strong>${tr("sms_template_generic_name", lang)}</strong> ${tr("sms_template_generic", lang)}</li>
        </ul>
      </details>
      <div class="sms-modal-actions"><button type="button" class="btn-secondary sms-paste-button" id="btnPasteBankSms">${lang === "fa" ? "جای‌گذاری از کلیپ‌بورد" : "Paste from clipboard"}</button><button type="button" class="btn-primary" id="btnImportBankSms">${lang === "fa" ? "تحلیل و ثبت تراکنش" : "Parse and save transaction"}</button>
        <button type="button" class="btn-secondary" id="btnImportBankSmsEdit">${tr("sms_save_and_edit", lang)}</button></div>
      <p class="words-preview">${tr("sms_save_and_edit_hint", lang)}</p>
      <div id="smsImportPreview" class="words-preview" aria-live="polite"></div>`;
    document.getElementById("btnCloseSmsImport").addEventListener("click", closeTransactionModal);
    const smsInput = document.getElementById("bankSmsInput");
    const smsPreview = document.getElementById("smsImportPreview");
    // The preview mirrors what the matched template understood, so it is
    // obvious when the right bank pattern was picked.
    const updateSmsPreview = () => {
      if (!smsInput.value.trim()) {
        smsPreview.textContent = "";
        return;
      }
      let parsed;
      try { parsed = parseBankSms(smsInput.value); }
      catch (_) {
        smsPreview.textContent = tr("sms_not_recognized", lang);
        return;
      }
      const jalali = parseDateInput(parsed.iso_date).jalali_date;
      const parts = [
        `${parsed.kind === "income" ? tr("type_income", lang) : tr("type_expense", lang)} • ${formatToman(parsed.amount_toman, lang)}`,
        parsed.bank_name ? `${tr("bank_name", lang)}: ${parsed.bank_name}` : "",
        parsed.account_name ? `${tr("sms_account_name", lang)}: ${parsed.account_name}` : "",
        parsed.account_number ? `${tr("account_number", lang)}: ${parsed.account_number}` : "",
        `${tr("card_balance", lang)}: ${formatNumber(parsed.balance_rial, lang)} ${tr("sms_rial_unit", lang)}`,
        [parsed.time, jalali].filter(Boolean).join(" · ")
      ].filter(Boolean);
      smsPreview.textContent = parts.join(" · ");
    };
    smsInput.addEventListener("input", updateSmsPreview);
    smsInput.addEventListener("paste", () => setTimeout(updateSmsPreview, 0));
    document.getElementById("btnPasteBankSms").addEventListener("click", async () => {
      try { smsInput.value = await navigator.clipboard.readText(); updateSmsPreview(); }
      catch (_) { smsInput.focus(); showToast(lang === "fa" ? "دسترسی کلیپ‌بورد ممکن نیست؛ متن را جای‌گذاری کنید." : "Clipboard access unavailable; paste the SMS into the field."); }
    });
    // The account the message belongs to: matched by account number, then the
    // holder name, then the bank, and only created when nothing matches.
    // Anything the card already knows is kept.
    const resolveSmsAccount = (parsed) => {
      const cards = Store.listCmsItems("account");
      let card = null;
      if (parsed.account_number) {
        card = cards.find((item) => String(item.account_number || "") === parsed.account_number) || null;
      }
      if (!card && parsed.account_name) {
        card = cards.find((item) => item.card_holder === parsed.account_name || item.name_fa === parsed.account_name) || null;
      }
      if (!card && parsed.bank_name) {
        card = cards.find((item) => item.bank_name === parsed.bank_name) || null;
      }
      if (card) {
        return Store.saveBankCard({
          ...card,
          bank_name: card.bank_name || parsed.bank_name,
          card_holder: card.card_holder || parsed.account_name,
          account_number: card.account_number || parsed.account_number,
          balance_rial: parsed.balance_rial
        });
      }
      // Templates without a bank name (account-number-only messages) leave the
      // bank blank instead of guessing one.
      const label = parsed.account_name || parsed.bank_name ||
        `${tr("card_generic_name", lang)} ${parsed.account_number.slice(-4)}`.trim();
      return Store.saveBankCard({
        name_fa: label,
        name_en: label,
        bank_name: parsed.bank_name,
        card_holder: parsed.account_name,
        account_number: parsed.account_number,
        card_number: "",
        balance_rial: parsed.balance_rial
      });
    };

    const readSms = () => {
      try { return parseBankSms(smsInput.value); }
      catch (_) { alert(tr("sms_invalid_alert", lang)); return null; }
    };

    // Quick path: store the transaction with sensible defaults and close.
    document.getElementById("btnImportBankSms").addEventListener("click", async () => {
      const parsed = readSms();
      if (!parsed) return;
      const card = resolveSmsAccount(parsed);
      Store.saveTransaction({
        tx_type: parsed.kind === "expense" && parsed.amount_toman < 100 ? "micro" : parsed.kind,
        amount_toman: parsed.amount_toman,
        account: card.code,
        date: parsed.iso_date,
        title: "",
        merchant: "",
        tags: "",
        notes: `SMS ${parsed.time}`,
        necessity: "essential"
      });
      await Store.flush();
      closeTransactionModal();
      showSmsSuccess();
      renderCurrentTab();
    });

    // Full path: only the facts the message actually carries are stored (amount,
    // account, date, type). Title, category, priority, merchant, tags and notes
    // stay blank, and the edit sheet opens straight away so they can be filled
    // in by hand instead of being guessed.
    document.getElementById("btnImportBankSmsEdit").addEventListener("click", async () => {
      const parsed = readSms();
      if (!parsed) return;
      const card = resolveSmsAccount(parsed);
      const saved = Store.saveTransaction({
        tx_type: parsed.kind === "expense" && parsed.amount_toman < 100 ? "micro" : parsed.kind,
        amount_toman: parsed.amount_toman,
        account: card.code,
        date: parsed.iso_date,
        title: "",
        category: "",
        necessity: "",
        merchant: "",
        tags: "",
        notes: ""
      });
      await Store.flush();
      closeTransactionModal();
      switchTab("transactions");
      openTransactionModal(saved.tx_type, saved.id);
      // The whole point of this button is typing the parts the message did not
      // carry, so the cursor starts in the title instead of the amount.
      const titleField = document.getElementById("fTitle");
      if (titleField) {
        try { titleField.focus(); } catch (_) {}
      }
      showToast(tr("sms_created_now_edit", lang));
    });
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

    const targetField = bindAmountEntry(sheet, { id: "gTarget", wordsId: "gTargetWords", lang });
    const targetEl = targetField ? targetField.input : document.getElementById("gTarget");
    const parseGoalAmt = () => (targetField ? targetField.readAmount() : 0);

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelGoal").addEventListener("click", closeTransactionModal);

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
        icon: document.getElementById("gIcon").value,
        deadline: document.getElementById("gDeadline").value.trim(),
        notes: document.getElementById("gNotes").value.trim()
      });
      const saveButton = document.getElementById("btnSaveGoal");
      setButtonLoading(saveButton, true);
      try { await Store.flush(); } catch (_) { setButtonLoading(saveButton, false); return; }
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
    sheet.classList.remove("has-sticky-actions");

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

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelGoalEntry").addEventListener("click", closeTransactionModal);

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

  const RECOVERY_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

  function normalizeRecoveryCode(value) {
    return String(value || "")
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, "");
  }

  function formatRecoveryCode(value) {
    return normalizeRecoveryCode(value).replace(/(.{4})(?=.)/g, "$1-");
  }

  function generateRecoveryCode() {
    const bytes = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    let out = "";
    for (let i = 0; i < bytes.length; i += 1) out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
    return formatRecoveryCode(out);
  }

  // --- Label (tag) matching -------------------------------------------------
  // Saved labels are matched leniently so a typed word never creates a second
  // copy of a label that already exists under a slightly different spelling:
  // آ/ا, ی/ي, ک/ك, ه/ة, Persian digits, ZWNJ, diacritics and spaces are all
  // folded away before comparing.
  function normalizeTagKey(value) {
    return toEnglishDigits(String(value || ""))
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ي/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[ۀة]/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ی")
      .replace(/\s+/g, "")
      .replace(/[.,،؛;:!?؟"'«»()\[\]\-–—_]/g, "");
  }

  // Two transactions count as duplicates when *both* the title and the amount
  // match - nothing else is compared. Titles are matched leniently (spelling,
  // spacing, digits) and amounts after rounding.
  function findDuplicateTransaction(title, amountToman, ignoreId) {
    const key = normalizeTagKey(title);
    if (!key) return null;
    const amount = Math.round(Number(amountToman) || 0);
    return (
      Store.listTransactions().find(
        (tx) =>
          tx.id !== ignoreId &&
          Math.round(Number(tx.amount_toman) || 0) === amount &&
          normalizeTagKey(tx.title) === key
      ) || null
    );
  }

  // Display name of a saved tag for the current language.
  function tagLabel(tag, lang) {
    return String((tag && (tag[lang] || tag.name_fa || tag.fa)) || "").trim();
  }

  // Returns the already saved tag that the typed word really means, if any.
  function findSavedTag(value) {
    const key = normalizeTagKey(value);
    if (!key) return null;
    const tags = Store.listCmsItems("tag");
    return (
      tags.find((tag) =>
        [tag.name_fa, tag.name_en].some((name) => normalizeTagKey(name) === key)
      ) || null
    );
  }

  // --- Shared item window (category / account / tag / any CMS list) ---------
  // Each list owns its own model: a category is just a name, icon and colour,
  // while an account also carries bank, holder, card, IBAN, account number and
  // balance. The window renders the fields for the type it is handed, so the
  // transaction form and the CMS manager both create full records.
  const QUICK_CREATE_GLYPHS = ["◍", "▤", "◈", "⌂", "⇄", "✚", "▷", "◆", "▥", "○", "▣", "▭"];
  const QUICK_CREATE_COLORS = ["#10B981", "#F59E0B", "#3B82F6", "#8B5CF6", "#EC4899", "#14B8A6", "#EF4444", "#64748B"];

  // Extra model fields, per list type. Kept declarative so adding a field to a
  // model is one entry here (rendered, filled, validated and saved generically).
  const CMS_MODEL_FIELDS = {
    account: [
      { key: "bank_name", labelKey: "bank_name", type: "text" },
      { key: "card_holder", labelKey: "card_holder", type: "text" },
      { key: "card_number", labelKey: "card_number", type: "text", ltr: true, numeric: true, maxlength: 16 },
      { key: "iban", labelKey: "iban", type: "text", ltr: true, maxlength: 26 },
      { key: "account_number", labelKey: "account_number", type: "text", ltr: true, numeric: true, maxlength: 34 },
      { key: "balance_rial", labelKey: "card_balance", type: "amount", hintKey: "card_balance_hint" }
    ],
    // Micro presets carry a label + amount (both required) and the optional
    // transaction fields a one-tap preset may fill in.
    micro_preset: [
      { key: "amount_toman", labelKey: "lbl_amount", type: "amount" },
      { key: "category", labelKey: "lbl_category", type: "select", source: "micro_category" },
      { key: "account", labelKey: "lbl_account", type: "select", source: "account" },
      { key: "necessity", labelKey: "lbl_necessity", type: "select", source: "necessity" },
      { key: "merchant", labelKey: "lbl_merchant", type: "text" },
      { key: "tags", labelKey: "lbl_tags", type: "text" },
      { key: "notes", labelKey: "lbl_notes", type: "text" }
    ]
  };

  // Per-type shape: tags and presets have no English title or glyph/colour.
  const CMS_MODEL_SHAPE = {
    tag: { englishTitle: false, visuals: false },
    micro_preset: { englishTitle: false, visuals: false }
  };

  function cmsModelShape(groupType) {
    return CMS_MODEL_SHAPE[groupType] || { englishTitle: true, visuals: true };
  }

  function cmsModelFields(groupType) {
    return CMS_MODEL_FIELDS[groupType] || [];
  }

  function cmsModelHasVisuals(groupType) {
    return cmsModelShape(groupType).visuals;
  }

  // Options for a select-type field inside the window.
  function cmsFieldOptions(source, lang) {
    if (source === "account") return ACCOUNTS.map((a) => ({ value: a.id, label: a[lang] || a.fa }));
    if (source === "necessity") return NECESSITY_LEVELS.map((n) => ({ value: n.id, label: n[lang] || n.fa }));
    return CATEGORIES.filter((c) => c.type === "micro").map((c) => ({ value: c.id, label: c[lang] || c.fa }));
  }

  let quickCreateState = {
    groupType: "expense_category",
    editing: null,
    icon: QUICK_CREATE_GLYPHS[0],
    color: QUICK_CREATE_COLORS[0],
    titleKey: "",
    onSaved: null
  };

  function quickCreateGroupType(kind) {
    return {
      category: modalState.tx_type === "micro" ? "micro_category" : modalState.tx_type === "income" ? "income_category" : "expense_category",
      account: "account",
      tag: "tag"
    }[kind] || "expense_category";
  }

  function quickCreateTitleKey(kind) {
    return kind === "account" ? "quick_create_account" : kind === "tag" ? "quick_create_tag" : "quick_create_category";
  }

  // Any "#rgb"/"#rrggbb"/"rrggbb" (optionally without the hash) becomes a real
  // colour; anything else returns "", so the form can say "not a colour" instead
  // of silently saving black. Lower-case, the one form the store keeps.
  function normalizeCmsHexColor(value) {
    const raw = toEnglishDigits(String(value || "")).trim().replace(/\s+/g, "").toLowerCase();
    if (!/^#?[0-9a-f]{3}([0-9a-f]{3})?$/.test(raw)) return "";
    return normalizeHexColor(raw.startsWith("#") ? raw : `#${raw}`, "");
  }

  // The icon may be a preset glyph or anything the user typed/pasted; it is kept
  // to a couple of grapheme-ish characters so a stray sentence cannot become a
  // category's "icon" and break every row that prints it.
  function normalizeCustomIcon(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    return Array.from(text).slice(0, 4).join("");
  }

  function renderQuickCreateChoices() {
    const lang = getLang();
    const icons = document.getElementById("quickCreateIcons");
    // A custom glyph is not in the grid, so it gets its own selected tile, first:
    // the picker then always shows the icon that will actually be saved.
    const customIcon = quickCreateState.icon && !QUICK_CREATE_GLYPHS.includes(quickCreateState.icon) ? quickCreateState.icon : "";
    if (icons) {
      icons.innerHTML = (customIcon
        ? `<button type="button" class="quick-create-swatch active is-custom" data-quick-icon="${escapeHtml(customIcon)}" aria-pressed="true">${escapeHtml(customIcon)}</button>`
        : "") + QUICK_CREATE_GLYPHS.map(
        (glyph) =>
          `<button type="button" class="quick-create-swatch${glyph === quickCreateState.icon ? " active" : ""}" data-quick-icon="${escapeHtml(glyph)}" aria-pressed="${glyph === quickCreateState.icon}">${glyph}</button>`
      ).join("");
      icons.querySelectorAll("[data-quick-icon]").forEach((btn) => {
        btn.addEventListener("click", () => {
          quickCreateState.icon = btn.getAttribute("data-quick-icon");
          const field = document.getElementById("quickCreateIconCustom");
          if (field) field.value = quickCreateState.icon;
          renderQuickCreateChoices();
        });
      });
    }
    const iconField = document.getElementById("quickCreateIconCustom");
    if (iconField && document.activeElement !== iconField) iconField.value = quickCreateState.icon || "";
    const iconClear = document.getElementById("btnQuickCreateIconClear");
    if (iconClear) iconClear.textContent = tr("quick_create_icon_clear", lang);

    const colors = document.getElementById("quickCreateColors");
    // Same for a hand-picked colour: it joins the swatch row so the chosen colour
    // is visible where the ready-made ones are.
    const customColor = quickCreateState.color && !QUICK_CREATE_COLORS.includes(quickCreateState.color) ? quickCreateState.color : "";
    if (colors) {
      colors.innerHTML = (customColor
        ? `<button type="button" class="quick-create-dot active is-custom" style="--dot:${escapeHtml(customColor)}" data-quick-color="${escapeHtml(customColor)}" aria-label="${escapeHtml(customColor)}" aria-pressed="true"></button>`
        : "") + QUICK_CREATE_COLORS.map(
        (color) =>
          `<button type="button" class="quick-create-dot${color === quickCreateState.color ? " active" : ""}" style="--dot:${color}" data-quick-color="${color}" aria-label="${color}" aria-pressed="${color === quickCreateState.color}"></button>`
      ).join("");
      colors.querySelectorAll("[data-quick-color]").forEach((btn) => {
        btn.addEventListener("click", () => {
          quickCreateState.color = btn.getAttribute("data-quick-color");
          syncColorInputs();
          renderQuickCreateChoices();
        });
      });
    }
    syncColorInputs();
  }

  // The wheel and the hex box both show the colour that is currently chosen, so
  // it is obvious what the item will look like before Save.
  function syncColorInputs() {
    const picker = document.getElementById("quickCreateColorPicker");
    const hex = document.getElementById("quickCreateColorHex");
    const color = quickCreateState.color || QUICK_CREATE_COLORS[0];
    if (picker && /^#[0-9a-f]{6}$/i.test(color)) picker.value = color.toLowerCase();
    if (hex && document.activeElement !== hex) hex.value = color.toUpperCase();
    const pickText = document.getElementById("quickCreateColorPickText");
    if (pickText) pickText.textContent = tr("quick_create_color_custom", getLang());
  }

  // Wire the wheel, the hex box and the "no icon" button once; they act on the
  // shared state, so re-rendering the grid never rebinds them.
  function bindQuickCreateCustomInputs() {
    const iconField = document.getElementById("quickCreateIconCustom");
    if (iconField && iconField.dataset.bound !== "1") {
      iconField.dataset.bound = "1";
      iconField.addEventListener("input", () => {
        const glyph = normalizeCustomIcon(iconField.value);
        quickCreateState.icon = glyph;
        renderQuickCreateChoices();
        // Typing kept the field focused, but the caret must stay at the end of
        // what was typed rather than jumping when the grid re-renders.
        if (document.activeElement !== iconField) iconField.focus({ preventScroll: true });
      });
    }
    const iconClear = document.getElementById("btnQuickCreateIconClear");
    if (iconClear && iconClear.dataset.bound !== "1") {
      iconClear.dataset.bound = "1";
      iconClear.addEventListener("click", () => {
        quickCreateState.icon = "";
        const field = document.getElementById("quickCreateIconCustom");
        if (field) field.value = "";
        renderQuickCreateChoices();
      });
    }
    const picker = document.getElementById("quickCreateColorPicker");
    if (picker && picker.dataset.bound !== "1") {
      picker.dataset.bound = "1";
      picker.addEventListener("input", () => {
        quickCreateState.color = String(picker.value || "").toLowerCase();
        const hex = document.getElementById("quickCreateColorHex");
        if (hex) hex.value = quickCreateState.color;
        hideQuickCreateColorError();
        renderQuickCreateChoices();
      });
    }
    const hex = document.getElementById("quickCreateColorHex");
    const applyHex = () => {
      const value = hex ? hex.value : "";
      if (!String(value).trim()) {
        hideQuickCreateColorError();
        return;
      }
      const color = normalizeCmsHexColor(value);
      if (!color) {
        showQuickCreateColorError(tr("quick_create_color_invalid", getLang()));
        return;
      }
      hideQuickCreateColorError();
      quickCreateState.color = color;
      renderQuickCreateChoices();
    };
    if (hex && hex.dataset.bound !== "1") {
      hex.dataset.bound = "1";
      hex.addEventListener("change", applyHex);
      hex.addEventListener("blur", applyHex);
      hex.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          applyHex();
        }
      });
    }
    const add = document.getElementById("btnQuickCreateColorAdd");
    if (add && add.dataset.bound !== "1") {
      add.dataset.bound = "1";
      add.addEventListener("click", () => {
        applyHex();
        if (quickCreateState.color) renderQuickCreateChoices();
      });
    }
  }

  function showQuickCreateColorError(message) {
    const error = document.getElementById("quickCreateColorError");
    if (!error) return;
    error.textContent = message;
    error.hidden = false;
  }

  function hideQuickCreateColorError() {
    const error = document.getElementById("quickCreateColorError");
    if (error) error.hidden = true;
  }

  // Renders the extra inputs that belong to the model being created/edited.
  function renderQuickCreateModelFields(values) {
    const lang = getLang();
    const host = document.getElementById("quickCreateExtraFields");
    if (!host) return;
    const fields = cmsModelFields(quickCreateState.groupType);
    host.innerHTML = fields
      .map((field) => {
        const label = tr(field.labelKey, lang);
        const attrs = [
          field.ltr ? 'dir="ltr"' : "",
          field.numeric ? 'inputmode="numeric"' : "",
          field.maxlength ? `maxlength="${field.maxlength}"` : ""
        ].filter(Boolean).join(" ");
        const raw = values && values[field.key] !== undefined && values[field.key] !== null ? String(values[field.key]) : "";
        if (field.type === "select") {
          const options = cmsFieldOptions(field.source, lang)
            .map((option) => `<option value="${escapeHtml(option.value)}" ${option.value === raw ? "selected" : ""}>${escapeHtml(option.label)}</option>`)
            .join("");
          const select = `<select class="ios-select" id="qc_${field.key}"><option value="">${tr("cms_field_any", lang)}</option>${options}</select>`;
          return `<div class="form-group quick-create-field"><label class="form-label" for="qc_${field.key}">${label}</label>${select}</div>`;
        }
        const shown = field.type === "amount" && raw !== "" ? Number(raw).toLocaleString("en-US") : raw;
        const input = `<input class="ios-input${field.type === "amount" ? " nazanin-num" : ""}" id="qc_${field.key}" type="text" autocomplete="off" value="${escapeHtml(shown)}" placeholder="${escapeHtml(label)}" ${attrs} />`;
        return `<div class="form-group quick-create-field"><label class="form-label" for="qc_${field.key}">${label}</label>${input}${
          field.hintKey ? `<div class="quick-create-hint">${tr(field.hintKey, lang)}</div>` : ""
        }</div>`;
      })
      .join("");
    host.querySelectorAll(".quick-create-field input.nazanin-num").forEach((input) => {
      input.addEventListener("input", () => formatAmountTyping(input));
    });
  }

  function closeQuickCreate() {
    const overlay = document.getElementById("quickCreateOverlay");
    if (overlay) overlay.hidden = true;
    const iconField = document.getElementById("quickCreateIconCustom");
    if (iconField) iconField.value = "";
    hideQuickCreateColorError();
    quickCreateState = {
      groupType: "expense_category",
      editing: null,
      icon: QUICK_CREATE_GLYPHS[0],
      color: QUICK_CREATE_COLORS[0],
      titleKey: "",
      onSaved: null
    };
  }

  // Opens the window. `item` fills it for editing; `onSaved` receives the saved
  // CMS item. Every caller (transaction form, CMS page) goes through here.
  function openCmsItemForm({ groupType, item = null, titleKey = "", onSaved = null }) {
    const overlay = document.getElementById("quickCreateOverlay");
    const nameInput = document.getElementById("quickCreateName");
    if (!overlay || !nameInput) return;
    const lang = getLang();
    const type = groupType || "expense_category";
    quickCreateState = {
      groupType: type,
      editing: item || null,
      // A new item starts on the first preset; an existing one keeps exactly
      // what it has, including "no icon" and a hand-picked colour.
      icon: item ? item.icon || "" : QUICK_CREATE_GLYPHS[0],
      color: normalizeCmsHexColor(item && item.color) || QUICK_CREATE_COLORS[0],
      titleKey,
      onSaved: typeof onSaved === "function" ? onSaved : null
    };
    const title = document.getElementById("quickCreateTitle");
    const hint = document.getElementById("quickCreateHint");
    const save = document.getElementById("btnQuickCreateSave");
    const cancel = document.getElementById("btnQuickCreateCancel");
    const error = document.getElementById("quickCreateError");
    if (title) {
      title.textContent = titleKey
        ? tr(titleKey, lang)
        : `${item ? tr("cms_form_edit_title", lang) : tr("cms_form_add_title", lang)} · ${getCmsGroupLabel(type, lang)}`;
    }
    if (hint) hint.textContent = item ? tr("cms_form_edit_hint", lang) : titleKey ? tr("quick_create_hint", lang) : tr("cms_form_add_hint", lang);
    if (save) save.textContent = tr("btn_save", lang);
    if (cancel) cancel.textContent = tr("btn_cancel", lang);
    if (error) {
      error.hidden = true;
      error.textContent = "";
    }
    nameInput.value = item ? item.name_fa || "" : "";
    nameInput.placeholder = tr("quick_create_name_ph", lang);
    const nameLabel = document.getElementById("quickCreateNameLabel");
    if (nameLabel) nameLabel.textContent = tr(item ? "cms_lbl_name_fa" : "quick_create_name", lang);
    const shape = cmsModelShape(type);
    const nameEnBlock = document.getElementById("quickCreateNameEnBlock");
    if (nameEnBlock) nameEnBlock.hidden = !shape.englishTitle;
    const nameEnInput = document.getElementById("quickCreateNameEn");
    if (nameEnInput) nameEnInput.value = item && shape.englishTitle ? item.name_en || "" : "";
    const nameEnLabel = document.getElementById("quickCreateNameEnLabel");
    if (nameEnLabel) nameEnLabel.textContent = tr("cms_lbl_name_en", lang);
    const iconLabel = document.getElementById("quickCreateIconLabel");
    if (iconLabel) iconLabel.textContent = tr("quick_create_icon", lang);
    const colorLabel = document.getElementById("quickCreateColorLabel");
    if (colorLabel) colorLabel.textContent = tr("quick_create_color", lang);
    const visuals = shape.visuals;
    ["quickCreateIconBlock", "quickCreateColorBlock"].forEach((id) => {
      const block = document.getElementById(id);
      if (block) block.hidden = !visuals;
    });
    const iconsRow = document.getElementById("quickCreateIcons");
    const colorsRow = document.getElementById("quickCreateColors");
    if (iconsRow) iconsRow.hidden = !visuals;
    if (colorsRow) colorsRow.hidden = !visuals;
    // The free-form controls live inside the two visual blocks, so they show and
    // hide with them, and their copy follows the current language.
    const iconCustom = document.getElementById("quickCreateIconCustom");
    if (iconCustom) iconCustom.placeholder = tr("quick_create_icon_custom_ph", lang);
    const iconHint = document.getElementById("quickCreateIconHint");
    if (iconHint) iconHint.textContent = tr("quick_create_icon_custom", lang);
    const picker = document.getElementById("quickCreateColorPicker");
    if (picker) picker.setAttribute("aria-label", tr("quick_create_color_pick", lang));
    const hexInput = document.getElementById("quickCreateColorHex");
    if (hexInput) hexInput.placeholder = tr("quick_create_color_hex_ph", lang);
    const colorAdd = document.getElementById("btnQuickCreateColorAdd");
    if (colorAdd) colorAdd.textContent = tr("quick_create_color_add", lang);
    hideQuickCreateColorError();
    renderQuickCreateModelFields(item || {});
    bindQuickCreateCustomInputs();
    renderQuickCreateChoices();
    overlay.hidden = false;
    setTimeout(() => nameInput.focus(), 60);
  }

  // Transaction form callers keep the small "new category/account/tag" entry.
  function openQuickCreate(kind, onSaved) {
    openCmsItemForm({
      groupType: quickCreateGroupType(kind),
      titleKey: quickCreateTitleKey(kind),
      onSaved
    });
  }

  function quickCreateError(message) {
    const error = document.getElementById("quickCreateError");
    if (error) {
      error.textContent = message;
      error.hidden = false;
    }
    showToast(message);
  }

  async function submitQuickCreate() {
    const lang = getLang();
    const nameInput = document.getElementById("quickCreateName");
    const nameFa = nameInput ? nameInput.value.trim() : "";
    const nameEnInput = document.getElementById("quickCreateNameEn");
    const nameEn = nameEnInput ? nameEnInput.value.trim() : "";
    const groupType = quickCreateState.groupType || "expense_category";
    if (!nameFa && !nameEn) {
      if (nameInput) {
        markFieldError(nameInput);
        nameInput.focus();
      }
      quickCreateError(tr(groupType === "micro_preset" ? "err_preset_label" : "err_quick_name", lang));
      return;
    }
    const label = nameFa || nameEn;
    const extra = {};
    for (const field of cmsModelFields(groupType)) {
      const el = document.getElementById(`qc_${field.key}`);
      extra[field.key] = el ? el.value.trim() : "";
    }
    if (groupType === "account") {
      const cardNumber = toEnglishDigits(extra.card_number || "").replace(/[\s-]/g, "").toUpperCase();
      const iban = toEnglishDigits(extra.iban || "").replace(/[\s-]/g, "").toUpperCase();
      const accountNumber = toEnglishDigits(extra.account_number || "").replace(/[\s-]/g, "").toUpperCase();
      if (
        (cardNumber && !/^\d{16}$/.test(cardNumber)) ||
        (iban && !/^IR\d{24}$/.test(iban)) ||
        (accountNumber && !/^\d{1,34}$/.test(accountNumber))
      ) {
        quickCreateError(tr("card_invalid", lang));
        return;
      }
      const rawBalance = toEnglishDigits(extra.balance_rial || "").replace(/,/g, "").trim();
      if (rawBalance !== "") {
        const balance = Number(rawBalance);
        if (!Number.isFinite(balance) || balance < 0) {
          quickCreateError(tr("card_balance_invalid", lang));
          return;
        }
        extra.balance_rial = Math.round(balance);
      } else {
        delete extra.balance_rial;
      }
      extra.card_number = cardNumber;
      extra.iban = iban;
      extra.account_number = accountNumber;
    }
    const editing = quickCreateState.editing;
    if (groupType === "micro_preset") {
      const rawAmount = toEnglishDigits(extra.amount_toman || "").replace(/,/g, "").trim();
      const amount = Number(rawAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        quickCreateError(tr("err_preset_amount", lang));
        return;
      }
      const presets = getMicroPresets();
      const id = editing && editing.id ? editing.id : `mp_${Date.now()}_${presets.length}`;
      const record = {
        // Only label + amount are required; the rest is optional and skipped
        // when empty, so the preset fills just what it stored.
        id,
        label,
        amount_toman: Math.round(amount),
        category: extra.category || "",
        account: extra.account || "",
        necessity: extra.necessity || "",
        merchant: extra.merchant || "",
        tags: extra.tags || "",
        notes: extra.notes || ""
      };
      const index = presets.findIndex((preset) => preset.id === id);
      if (index >= 0) presets[index] = record;
      else presets.push(record);
      saveMicroPresets(presets);
      const presetSavedHook = quickCreateState.onSaved;
      const presetButton = document.getElementById("btnQuickCreateSave");
      if (presetButton) setButtonLoading(presetButton, true);
      try { await Store.flush(); } catch (_) {}
      if (presetButton) setButtonLoading(presetButton, false);
      closeQuickCreate();
      showToast(tr(index >= 0 ? "micro_preset_updated_toast" : "micro_preset_saved_toast", lang));
      if (presetSavedHook) presetSavedHook(record);
      return;
    }
    const visuals = cmsModelHasVisuals(groupType);
    // A half-typed colour code is not silently replaced by a preset: the form
    // stays open and says what is wrong, so nothing is saved under a colour the
    // user did not ask for.
    const typedColor = String((document.getElementById("quickCreateColorHex") || {}).value || "").trim();
    const colorValue = visuals ? normalizeCmsHexColor(quickCreateState.color) || QUICK_CREATE_COLORS[0] : "#8B5CF6";
    if (visuals && typedColor && !normalizeCmsHexColor(typedColor)) {
      showQuickCreateColorError(tr("quick_create_color_invalid", lang));
      quickCreateError(tr("quick_create_color_invalid", lang));
      return;
    }
    const item = Store.saveCmsItem({
      ...extra,
      id: editing ? editing.id : undefined,
      code: editing ? editing.code : undefined,
      group_type: groupType,
      name_fa: nameFa || nameEn,
      name_en: nameEn || nameFa,
      icon: visuals ? normalizeCustomIcon(quickCreateState.icon) : "",
      color: colorValue
    });
    const onSaved = quickCreateState.onSaved;
    const saveButton = document.getElementById("btnQuickCreateSave");
    if (saveButton) setButtonLoading(saveButton, true);
    try { await Store.flush(); } catch (_) {}
    if (saveButton) setButtonLoading(saveButton, false);
    closeQuickCreate();
    showToast(tr("quick_create_saved", lang));
    if (onSaved) onSaved(item);
  }

  function bindQuickCreate() {
    const save = document.getElementById("btnQuickCreateSave");
    const cancel = document.getElementById("btnQuickCreateCancel");
    const inputs = [document.getElementById("quickCreateName"), document.getElementById("quickCreateNameEn")].filter(Boolean);
    const overlay = document.getElementById("quickCreateOverlay");
    if (save) save.addEventListener("click", submitQuickCreate);
    if (cancel) cancel.addEventListener("click", closeQuickCreate);
    for (const input of inputs) {
      input.addEventListener("input", () => {
        const error = document.getElementById("quickCreateError");
        if (error) error.hidden = true;
      });
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submitQuickCreate();
        }
      });
    }
    if (overlay) {
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay) closeQuickCreate();
      });
    }
  }

  // "Add new" row that sits at the end of a native <select>.
  function appendCreateOption(select, label) {
    if (!select) return;
    const option = document.createElement("option");
    option.value = "__create__";
    option.textContent = label;
    option.className = "select-create-option";
    select.append(option);
  }

  // Rebuilds a transaction-form <select>, optionally selecting a fresh code.
  function refreshTxSelect(kind, selectNewCode) {
    const lang = getLang();
    const select = document.getElementById(kind === "account" ? "fAccount" : "fCategory");
    if (!select) return;
    const current = selectNewCode || select.value;
    if (kind === "account") {
      select.innerHTML = ACCOUNTS.map(
        (account) => `<option value="${escapeHtml(account.id)}">${account.icon} ${escapeHtml(account[lang])}</option>`
      ).join("");
      if (!ACCOUNTS.length) {
        select.innerHTML = `<option value="" disabled>${tr("sel_empty_account", lang)}</option>`;
      }
      if ([...select.options].some((option) => option.value === current)) select.value = current;
      appendCreateOption(select, tr("sel_add_account", lang));
      return;
    }
    const relevant = CATEGORIES.filter((category) => category.type === modalState.tx_type);
    select.innerHTML = relevant
      .map((category) => `<option value="${escapeHtml(category.id)}">${category.icon} ${category[lang]}</option>`)
      .join("");
    if (!relevant.length) {
      select.innerHTML = `<option value="" disabled>${tr("sel_empty_category", lang)}</option>`;
    }
    if ([...select.options].some((option) => option.value === current)) select.value = current;
    appendCreateOption(select, tr("sel_add_category", lang));
  }

  // Selecting the trailing "add new" row opens the window and restores the
  // previous choice so the form never ends up on a fake value.
  function bindSelectCreate(select, kind) {
    if (!select) return;
    let previous = select.value;
    select.addEventListener("change", () => {
      if (select.value !== "__create__") {
        previous = select.value;
        return;
      }
      if ([...select.options].some((option) => option.value === previous)) select.value = previous;
      openQuickCreate(kind, (item) => {
        refreshTxSelect(kind, item.code);
        const refreshed = document.getElementById(kind === "account" ? "fAccount" : "fCategory");
        if (refreshed) {
          refreshed.value = item.code;
          refreshed.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
    });
  }

  // --- Recovery window ------------------------------------------------------
  // The lock screen's "forgot passcode" button opens this window. Methods are a
  // list so a new way back in is one entry plus its run() action.
  const RECOVERY_METHODS = [
    {
      id: "code",
      titleKey: "recovery_option_code",
      hintKey: "recovery_option_code_hint",
      icon:
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="12" r="4"/><path d="M12 12h9"/><path d="M17.5 12v3"/><path d="M20 12v2"/></svg>',
      isAvailable: () => Boolean(normalizeRecoveryCode(Store.getSettings().app_recovery_code)),
      unavailableKey: "recovery_not_set_hint",
      run: () => openRecoveryCodeView()
    },
    {
      id: "erase",
      titleKey: "recovery_option_erase",
      hintKey: "recovery_option_erase_hint",
      icon:
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/></svg>',
      danger: true,
      isAvailable: () => true,
      run: () => eraseEverythingFromLock()
    }
  ];

  // Set while the app is locked, so a recovered session can clear the lock UI.
  let onRecoveryUnlocked = null;

  const recoveryOverlay = document.getElementById("recoveryOptionsOverlay");
  const recoveryMethodList = document.getElementById("recoveryMethodList");
  const recoveryCodeView = document.getElementById("recoveryCodeView");
  const recoveryCodeInput = document.getElementById("recoveryCodeInput");
  const recoveryCodeStatus = document.getElementById("recoveryCodeStatus");
  const btnRecoveryUnlock = document.getElementById("btnRecoveryUnlock");
  const btnRecoveryCodeBack = document.getElementById("btnRecoveryCodeBack");
  const btnForgotPin = document.getElementById("btnForgotPin");
  const btnCloseRecoveryOptions = document.getElementById("btnCloseRecoveryOptions");

  function setRecoveryStatus(message) {
    if (!recoveryCodeStatus) return;
    recoveryCodeStatus.textContent = message || "";
    recoveryCodeStatus.hidden = !message;
  }

  function showRecoveryMethodList() {
    if (recoveryCodeView) recoveryCodeView.hidden = true;
    if (recoveryMethodList) recoveryMethodList.hidden = false;
    setRecoveryStatus("");
  }

  function renderRecoveryMethods() {
    if (!recoveryMethodList) return;
    const lang = getLang();
    recoveryMethodList.innerHTML = RECOVERY_METHODS.map((method) => {
      const available = method.isAvailable();
      return `<button type="button" class="recovery-option${method.danger ? " is-danger" : ""}" data-recovery-method="${method.id}" aria-disabled="${available ? "false" : "true"}">
        <span class="recovery-option-icon" aria-hidden="true">${method.icon}</span>
        <span class="recovery-option-text">
          <strong>${tr(method.titleKey, lang)}</strong>
          <small>${tr(available ? method.hintKey : method.unavailableKey || method.hintKey, lang)}</small>
        </span>
      </button>`;
    }).join("");
    recoveryMethodList.querySelectorAll("[data-recovery-method]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const method = RECOVERY_METHODS.find((m) => m.id === btn.getAttribute("data-recovery-method"));
        if (!method) return;
        if (!method.isAvailable()) {
          showToast(tr(method.unavailableKey || method.hintKey, getLang()));
          return;
        }
        method.run();
      });
    });
  }

  function openRecoveryWindow() {
    if (!recoveryOverlay) return;
    renderRecoveryMethods();
    showRecoveryMethodList();
    recoveryOverlay.hidden = false;
  }

  function closeRecoveryWindow() {
    if (!recoveryOverlay) return;
    recoveryOverlay.hidden = true;
    showRecoveryMethodList();
    if (recoveryCodeInput) recoveryCodeInput.value = "";
    setRecoveryStatus("");
  }

  function openRecoveryCodeView() {
    if (!recoveryCodeView) return;
    if (recoveryMethodList) recoveryMethodList.hidden = true;
    recoveryCodeView.hidden = false;
    setRecoveryStatus("");
    setTimeout(() => recoveryCodeInput && recoveryCodeInput.focus(), 40);
  }

  function tryRecoveryUnlock() {
    const lang = getLang();
    const saved = normalizeRecoveryCode(Store.getSettings().app_recovery_code);
    const entered = normalizeRecoveryCode(recoveryCodeInput ? recoveryCodeInput.value : "");
    if (!saved) {
      setRecoveryStatus(tr("recovery_not_set_hint", lang));
      return;
    }
    if (!entered || entered !== saved) {
      setRecoveryStatus(tr("recovery_code_wrong", lang));
      if (recoveryCodeInput) {
        markFieldError(recoveryCodeInput);
        recoveryCodeInput.select();
      }
      return;
    }
    // The recovery code only opens the app this time. The passcode, biometrics
    // and the code itself all stay exactly as they were; we just remember that
    // the code has been used so Settings can nudge the user to rotate it.
    Store.updateSetting("app_recovery_used_at", new Date().toISOString());
    Store.flush().catch(() => {});
    closeRecoveryWindow();
    if (typeof onRecoveryUnlocked === "function") onRecoveryUnlocked();
    showToast(tr("recovery_success_toast", lang));
    applyAppearance();
  }

  function eraseEverythingFromLock() {
    const lang = getLang();
    if (!window.confirm(tr("recovery_erase_confirm", lang))) return;
    if (!window.confirm(tr("recovery_erase_second_confirm", lang))) return;
    Store.eraseEverything();
    closeRecoveryWindow();
    showToast(tr("recovery_erase_toast", lang));
    window.location.reload();
  }

  function bindRecoveryWindow() {
    if (btnForgotPin) btnForgotPin.addEventListener("click", openRecoveryWindow);
    if (btnCloseRecoveryOptions) btnCloseRecoveryOptions.addEventListener("click", closeRecoveryWindow);
    if (btnRecoveryCodeBack) btnRecoveryCodeBack.addEventListener("click", showRecoveryMethodList);
    if (btnRecoveryUnlock) btnRecoveryUnlock.addEventListener("click", tryRecoveryUnlock);
    if (recoveryCodeInput) {
      recoveryCodeInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") tryRecoveryUnlock();
      });
    }
    if (recoveryOverlay) {
      recoveryOverlay.addEventListener("click", (e) => {
        if (e.target === recoveryOverlay) closeRecoveryWindow();
      });
    }
    const btnCopyRecovery = document.getElementById("btnCopyRecovery");
    if (btnCopyRecovery) {
      btnCopyRecovery.addEventListener("click", async () => {
        const value = document.getElementById("recoveryCodeValue");
        try {
          await navigator.clipboard.writeText(value ? value.textContent : "");
          showToast(tr("recovery_copied", getLang()));
        } catch (_) {
          showToast(tr("recovery_copy_failed", getLang()));
        }
      });
    }
    const btnCloseRecovery = document.getElementById("btnCloseRecovery");
    if (btnCloseRecovery) btnCloseRecovery.addEventListener("click", hideRecoveryCodeDialog);
  }

  // --- Passcode confirmation gate -------------------------------------------
  // Destructive security changes ask for the current passcode first.
  let pinConfirmResolver = null;

  function settlePinConfirmation(pin) {
    const resolve = pinConfirmResolver;
    pinConfirmResolver = null;
    const overlay = document.getElementById("pinConfirmOverlay");
    const input = document.getElementById("pinConfirmInput");
    const status = document.getElementById("pinConfirmStatus");
    if (overlay) overlay.hidden = true;
    if (input) input.value = "";
    if (status) {
      status.textContent = "";
      status.hidden = true;
    }
    if (resolve) resolve(pin);
  }

  // Resolves with the entered passcode once it matches, or null if cancelled.
  function requestPinConfirmation(options = {}) {
    const overlay = document.getElementById("pinConfirmOverlay");
    const input = document.getElementById("pinConfirmInput");
    if (!overlay || !input) return Promise.resolve(null);
    const lang = getLang();
    const title = document.getElementById("pinConfirmTitle");
    const body = document.getElementById("pinConfirmBody");
    const submit = document.getElementById("btnPinConfirmSubmit");
    const cancel = document.getElementById("btnPinConfirmCancel");
    const status = document.getElementById("pinConfirmStatus");
    if (title) title.textContent = tr(options.titleKey || "pin_confirm_title", lang);
    if (body) body.textContent = tr(options.bodyKey || "pin_confirm_body", lang);
    if (submit) submit.textContent = tr(options.confirmKey || "pin_confirm_cta", lang);
    if (cancel) cancel.textContent = tr("btn_cancel", lang);
    input.value = "";
    // Same as the lock screen: an older, longer passcode must still be typeable.
    const confirmedPinLength = String(Store.getSettings().app_pin || "").length;
    input.maxLength = confirmedPinLength > 6 ? confirmedPinLength : 6;
    if (status) {
      status.textContent = "";
      status.hidden = true;
    }
    overlay.hidden = false;
    setTimeout(() => input.focus(), 60);
    return new Promise((resolve) => {
      pinConfirmResolver = resolve;
    });
  }

  function submitPinConfirmation() {
    if (!pinConfirmResolver) return;
    const input = document.getElementById("pinConfirmInput");
    const status = document.getElementById("pinConfirmStatus");
    const lang = getLang();
    const saved = toEnglishDigits(String(Store.getSettings().app_pin || ""));
    const entered = toEnglishDigits(input ? input.value.trim() : "");
    if (!saved || entered !== saved) {
      if (status) {
        status.textContent = tr("pin_confirm_wrong", lang);
        status.hidden = false;
      }
      if (input) {
        markFieldError(input);
        input.select();
      }
      return;
    }
    settlePinConfirmation(entered);
  }

  function bindPinConfirmation() {
    const submit = document.getElementById("btnPinConfirmSubmit");
    const cancel = document.getElementById("btnPinConfirmCancel");
    const input = document.getElementById("pinConfirmInput");
    if (submit) submit.addEventListener("click", submitPinConfirmation);
    if (cancel) cancel.addEventListener("click", () => settlePinConfirmation(null));
    if (input) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") submitPinConfirmation();
      });
    }
  }

  function syncRecoveryLabels(lang) {
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setText("btnForgotPin", tr("lock_forgot_pin", lang));
    setText("recoveryOptionsTitle", tr("recovery_options_title", lang));
    setText("recoveryOptionsHint", tr("recovery_options_hint", lang));
    setText("recoveryCodeViewHint", tr("recovery_option_code_hint", lang));
    setText("btnRecoveryUnlock", tr("btn_recovery_unlock", lang));
    setText("btnRecoveryCodeBack", tr("btn_back", lang));
    setText("recoveryCodeTitle", tr("recovery_modal_title", lang));
    setText("recoveryCodeBody", tr("recovery_modal_body", lang));
    setText("btnCopyRecovery", tr("recovery_copy", lang));
    setText("btnCloseRecovery", tr("recovery_done", lang));
    setText("btnPinConfirmCancel", tr("btn_cancel", lang));
    const closeOptions = document.getElementById("btnCloseRecoveryOptions");
    if (closeOptions) closeOptions.setAttribute("aria-label", tr("btn_close", lang));
    const input = document.getElementById("recoveryCodeInput");
    if (input) input.placeholder = tr("recovery_code_placeholder", lang);
    const pinInput = document.getElementById("pinConfirmInput");
    if (pinInput) pinInput.placeholder = "••••";
  }

  function showRecoveryCodeDialog(code) {
    const overlay = document.getElementById("recoveryCodeOverlay");
    const value = document.getElementById("recoveryCodeValue");
    if (!overlay || !value) return;
    value.textContent = code;
    overlay.hidden = false;
  }

  function hideRecoveryCodeDialog() {
    const overlay = document.getElementById("recoveryCodeOverlay");
    if (overlay) overlay.hidden = true;
  }

  function openTransactionModal(defaultType = "expense", editId = null, prefillAmount = null, prefillNotes = "") {
    const lang = getLang();
    const existing = editId ? Store.getTransaction(editId) : null;
    const draft = !existing && prefillAmount === null && !prefillNotes ? getValidTxDraft() : null;
    modalState.editingId = editId;
    modalState.tx_type = existing ? existing.tx_type : draft ? draft.data.tx_type || defaultType : defaultType;

    const modal = document.getElementById("txModalBackdrop");
    modal.classList.add("open");
    modalState.draftBanner = Boolean(draft);
    renderModalForm(existing, prefillAmount, prefillNotes, lang, draft ? draft.data : null, { fromDraft: Boolean(draft) });
  }

  function closeTransactionModal() {
    if (!suppressTxDraftCapture) captureTxDraftFromForm();
    modalState.draftBanner = false;
    window.JalaliPicker.close();
    document.getElementById("txModalBackdrop").classList.remove("open", "sms-dialog-open");
    const sheet = document.getElementById("txModalSheet");
    if (sheet) sheet.classList.remove("has-sticky-actions", "is-stuck");
  }

  function renderModalForm(existing, prefillAmount, prefillNotes, lang, formData = null, options = {}) {
    const sheet = document.getElementById("txModalSheet");
    sheet.classList.add("has-sticky-actions");
    const txType = modalState.tx_type;
    const relevantCats = CATEGORIES.filter((c) => c.type === txType);
    const validDraft = !existing ? getValidTxDraft() : null;
    const draftMinutesLeft = validDraft
      ? Math.max(1, Math.ceil((validDraft.savedAt + getDraftTtlMinutes() * 60000 - Date.now()) / 60000))
      : 0;
    // The banner means "your previous draft came back". It is shown for the
    // moment the sheet is opened with a stored draft and disappears the first
    // time the form is touched - re-rendering (switching type, for example)
    // keeps it as it was instead of flashing it back on.
    const showDraftBanner = Boolean(modalState.draftBanner && validDraft && !existing);

    const fallbackCatId =
      txType === "micro" ? "other_micro" : txType === "income" ? "other_income" : "other_expense";
    const preferredCat = formData?.category || (existing ? existing.category : "");
    const selectedCat = relevantCats.some((c) => c.id === preferredCat)
      ? preferredCat
      : existing && !formData
      ? preferredCat
      : relevantCats.length > 0
      ? relevantCats[0].id
      : fallbackCatId;
    // A record saved without a category (an SMS import that only knew the
    // amount) starts on an explicit blank choice instead of silently adopting
    // the first category, so the user decides.
    const catIsBlank = Boolean(existing && !formData && !preferredCat);
    const catOptionsHtml = (() => {
      const options = relevantCats.map(
        (c) => `<option value="${c.id}" ${c.id === selectedCat ? "selected" : ""}>${c.icon} ${c[lang]}</option>`
      );
      if (catIsBlank) {
        options.unshift(`<option value="" selected>${tr("sel_no_category", lang)}</option>`);
      }
      if (!relevantCats.some((c) => c.id === selectedCat) && selectedCat) {
        const meta = getCategoryMeta(selectedCat);
        options.unshift(`<option value="${escapeHtml(selectedCat)}" selected>${meta.icon} ${meta[lang]}</option>`);
      }
      if (!options.length) {
        options.push(`<option value="" disabled selected>${tr("sel_empty_category", lang)}</option>`);
      }
      // Always last: a way to add a category without leaving the form.
      options.push(`<option value="__create__">${tr("sel_add_category", lang)}</option>`);
      return options.join("");
    })();
    const savedCard = Store.listCmsItems("account").find((item) => item.code.startsWith("card") || item.card_number || item.iban || item.account_number);
    const selectedAcc = formData?.account || (existing ? existing.account : savedCard ? savedCard.code : "main_card");
    const selectedNec = formData?.necessity || (existing ? existing.necessity : "essential");
    const initAmount = formData
      ? formData.amount_toman || ""
      : existing
      ? existing.amount_toman
      : prefillAmount !== null
      ? prefillAmount
      : "";
    const existingDate = existing
      ? existing.transaction_jalali_date ||
        existing.jalali_date ||
        parseDateInput(existing.iso_date || "").jalali_date
      : "";
    const initDate = formData?.date || (existing ? existingDate : todayJalaliStr());
    const initNotes = formData ? formData.notes || "" : existing ? existing.notes : prefillNotes || "";
    const microPresets = txType === "micro" ? getMicroPresets() : [];

    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="card-header" style="margin-bottom:12px;">
        <h3 class="card-title" style="font-size:16px;">
          ${existing ? tr("modal_edit_title", lang) : tr("modal_add_title", lang)}
        </h3>
        <button class="icon-pill-btn" id="btnCloseModal">✕</button>
      </div>

      ${showDraftBanner ? `<div class="draft-banner" id="txDraftBanner" role="status"><span>${tr("draft_restored", lang)} · ${tr("draft_expires_in", lang)} ${formatNumber(draftMinutesLeft, lang)} ${tr("draft_minute_unit", lang)}</span><button type="button" class="draft-discard-btn" id="btnDiscardDraft">${tr("draft_discard", lang)}</button></div>` : ""}

      <!-- Segmented Type Switcher -->
      <div class="segmented-control">
        <button type="button" class="seg-btn expense ${txType === "expense" ? "active" : ""}" id="segExpense">
          − ${tr("type_expense", lang)}
        </button>
        <button type="button" class="seg-btn income ${txType === "income" ? "active" : ""}" id="segIncome">
          + ${tr("type_income", lang)}
        </button>
        <button type="button" class="seg-btn micro ${txType === "micro" ? "active" : ""}" id="segMicro">
          ⚡ ${tr("type_micro", lang)}
        </button>
      </div>
      ${txType === "micro" ? `<div class="micro-hint">${tr("micro_hint", lang)}</div>` : ""}
      <!-- Amount first, then the title: the two things every transaction
           needs are the first two fields, above presets and labels. -->
      ${amountEntryHtml({
        id: "fAmount",
        wordsId: "fAmountWords",
        labelKey: "lbl_amount",
        value: initAmount,
        adders: txType === "micro" ? "micro" : "standard",
        lang
      })}

      <div class="form-group">
        <label class="form-label">${tr("lbl_title", lang)}</label>
        <input
          type="text"
          class="ios-input"
          id="fTitle"
          list="cmsQuickTitlesList"
          placeholder="${tr("ph_title", lang)}"
          value="${escapeHtml(formData ? formData.title || "" : existing ? existing.title : "")}"
        />
        <datalist id="cmsQuickTitlesList">
          ${CUSTOM_TITLES.map((qt) => `<option value="${escapeHtml(qt[lang] || qt.fa)}"></option>`).join("")}
        </datalist>
      </div>

      ${
        txType === "micro"
          ? `<div class="form-group micro-presets" id="microPresets">
        <div class="micro-presets-head">
          <span class="form-label">${tr("micro_presets_title", lang)}</span>
          <div class="micro-presets-tools">
            <button type="button" class="mini-link-btn" id="btnManageMicroPresets">${tr("micro_preset_manage", lang)}</button>
          </div>
        </div>
        <div class="chip-row micro-preset-chips" id="microPresetChips">
          ${microPresets
            .map(
              (preset) =>
                `<button type="button" class="chip-btn preset-chip" data-micro-preset="${escapeHtml(preset.id)}" title="${escapeHtml(preset.label)}">${escapeHtml(preset.label)}<span class="preset-amount">${formatNumber(preset.amount_toman, lang)}</span></button>`
            )
            .join("")}
          <button type="button" class="chip-btn preset-chip preset-chip-add" data-micro-preset-add="1">+ ${tr("micro_preset_add", lang)}</button>
        </div>
        <p class="micro-presets-empty" id="microPresetsEmpty" ${microPresets.length ? "hidden" : ""}>${tr("micro_presets_empty", lang)}</p>
        <div class="micro-preset-editor" id="microPresetEditor" hidden>
          <div class="micro-preset-row">
            <input type="text" class="ios-input" id="microPresetLabel" placeholder="${tr("micro_preset_label_ph", lang)}" autocomplete="off" />
            <input type="text" class="ios-input nazanin-num" id="microPresetAmount" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="${tr("micro_preset_amount_ph", lang)}" />
          </div>
          <details class="micro-preset-more" id="microPresetMore">
            <summary>${tr("micro_preset_more_fields", lang)}</summary>
            <div class="micro-preset-grid">
              <label class="micro-preset-field"><span>${tr("lbl_category", lang)}</span>
                <select class="ios-select" id="microPresetCategory">
                  <option value="">${tr("micro_preset_field_any", lang)}</option>
                  ${CATEGORIES.filter((c) => c.type === "micro")
                    .map((c) => `<option value="${escapeHtml(c.id)}">${c[lang]}</option>`)
                    .join("")}
                </select>
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_account", lang)}</span>
                <select class="ios-select" id="microPresetAccount">
                  <option value="">${tr("micro_preset_field_any", lang)}</option>
                  ${ACCOUNTS.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a[lang])}</option>`).join("")}
                </select>
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_necessity", lang)}</span>
                <select class="ios-select" id="microPresetNecessity">
                  <option value="">${tr("micro_preset_field_any", lang)}</option>
                  ${NECESSITY_LEVELS.map((n) => `<option value="${escapeHtml(n.id)}">${n[lang]}</option>`).join("")}
                </select>
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_merchant", lang)}</span>
                <input type="text" class="ios-input" id="microPresetMerchant" placeholder="${tr("ph_merchant", lang)}" autocomplete="off" />
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_tags", lang)}</span>
                <input type="text" class="ios-input" id="microPresetTags" placeholder="${tr("ph_tags", lang)}" autocomplete="off" />
              </label>
              <label class="micro-preset-field"><span>${tr("lbl_notes", lang)}</span>
                <input type="text" class="ios-input" id="microPresetNotes" placeholder="${tr("ph_notes", lang)}" autocomplete="off" />
              </label>
            </div>
          </details>
          <p class="micro-preset-error notice-inline" id="microPresetError" data-notice role="status" aria-live="polite" hidden></p>
          <p class="micro-preset-editing" id="microPresetEditingNote" hidden></p>
          <div class="micro-preset-editor-actions">
            <button type="button" class="btn-primary btn-compact" id="btnSaveMicroPreset">${tr("micro_preset_save", lang)}</button>
            <button type="button" class="btn-secondary btn-compact" id="btnCancelMicroPresetEdit" hidden>${tr("micro_preset_cancel_edit", lang)}</button>
            <button type="button" class="btn-secondary btn-compact" id="btnUseCurrentMicroPreset">${tr("micro_preset_use_current", lang)}</button>
          </div>
          <ul class="micro-preset-manage-list" id="microPresetManageList" ${microPresets.length ? "" : "hidden"}>
            ${microPresets
              .map(
                (preset) =>
                  `<li><span>${escapeHtml(preset.label)} · ${formatNumber(preset.amount_toman, lang)}</span>
                    <button type="button" class="micro-preset-edit" data-micro-preset-edit="${escapeHtml(preset.id)}">${tr("btn_edit", lang)}</button>
                    <button type="button" class="micro-preset-delete" data-micro-preset-delete="${escapeHtml(preset.id)}">${tr("micro_preset_delete", lang)}</button></li>`
              )
              .join("")}
          </ul>
        </div>
      </div>`
          : ""
      }

      <div class="filter-selects-row form-group">
        <div>
          <label class="form-label">${tr("lbl_category", lang)}</label>
          <select class="ios-select" id="fCategory">
            ${catOptionsHtml}
          </select>
        </div>
        <div>
          <label class="form-label">${tr("lbl_account", lang)}</label>
          <select class="ios-select" id="fAccount">
            ${ACCOUNTS.length
              ? ACCOUNTS.map(
                  (a) =>
                    `<option value="${escapeHtml(a.id)}" ${a.id === selectedAcc ? "selected" : ""}>${a.icon} ${escapeHtml(a[lang])}</option>`
                ).join("")
              : `<option value="" disabled selected>${tr("sel_empty_account", lang)}</option>`}
            <option value="__create__">${tr("sel_add_account", lang)}</option>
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
          value="${escapeHtml(formData ? formData.merchant || "" : existing ? existing.merchant : "")}"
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
            ${existing && !formData && !existing.necessity ? `<option value="" selected>${tr("sel_no_necessity", lang)}</option>` : ""}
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
          value="${escapeHtml(formData ? formData.tags || "" : existing ? existing.tags : "")}"
        />
        <p class="field-hint">${tr("tags_hint", lang)}</p>
        <div class="chip-row" id="fTagChips">
          ${CUSTOM_TAGS.map(
            (tg) =>
              `<button type="button" class="chip-btn tag-chip" aria-pressed="false" data-add-tag="${escapeHtml(tg[lang] || tg.fa)}">${tg.icon ? tg.icon + " " : ""}${escapeHtml(tg[lang] || tg.fa)}</button>`
          ).join("")}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">${tr("lbl_notes", lang)}</label>
        <textarea class="ios-textarea" id="fNotes" rows="2" placeholder="${tr("ph_notes", lang)}">${escapeHtml(initNotes)}</textarea>
      </div>

      <div class="sheet-warning notice-inline" id="txDuplicateWarning" data-notice role="alert" hidden>
        <strong class="sheet-warning-title">${tr("dup_warning_title", lang)}</strong>
        <p class="sheet-warning-text" id="txDuplicateWarningText"></p>
        <div class="sheet-warning-actions">
          <button type="button" class="btn-primary" id="btnSaveDuplicate">${tr("dup_save_anyway", lang)}</button>
          <button type="button" class="btn-secondary" id="btnDismissDuplicate">${tr("dup_dismiss", lang)}</button>
        </div>
      </div>

      <div class="sheet-footer">
        <div class="quick-actions-row sheet-actions">
          <button type="button" class="btn-primary" id="btnSubmitTx">${tr("btn_save", lang)}</button>
          <button type="button" class="btn-secondary" id="btnCancelTx">${tr("btn_cancel", lang)}</button>
        </div>
      </div>
    `;

    // Touching the form (typing, changing a select, switching type) means the
    // notice has done its job: hide it and keep it hidden for this session.
    const dismissDraftBanner = () => {
      modalState.draftBanner = false;
      const banner = document.getElementById("txDraftBanner");
      if (banner) banner.remove();
    };
    // Registered once: the sheet element survives the re-renders of its content.
    if (sheet.dataset.draftDismissBound !== "1") {
      sheet.dataset.draftDismissBound = "1";
      sheet.addEventListener("input", dismissDraftBanner);
      sheet.addEventListener("change", dismissDraftBanner);
    }
    sheet.querySelectorAll("[data-amount-add], [data-amount-multiply], .seg-btn").forEach((btn) => {
      btn.addEventListener("click", dismissDraftBanner);
    });

    window.JalaliPicker.attach(document.getElementById("fDate"), lang);
    const amountField = bindAmountEntry(sheet, { id: "fAmount", wordsId: "fAmountWords", lang });
    const parseModalAmount = () => (amountField ? amountField.readAmount() : 0);

    // ---- Tags: chips + implicit saving of anything newly typed ----
    const readTagParts = () => {
      const tagsEl = document.getElementById("fTags");
      return (tagsEl ? tagsEl.value : "")
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    };

    // Typed words are matched against the saved labels, leniently: آ/ا, ی/ي,
    // ک/ك, ZWNJ, diacritics and spacing differences all count as the same label,
    // so "قهوه صبح" and "قهوه‌صبح" never become two labels. Two spellings of one
    // label inside the field collapse to a single entry.
    const resolveTagParts = () => {
      const resolved = readTagParts().map((part) => {
        const saved = findSavedTag(part);
        return saved ? tagLabel(saved, lang) : part;
      });
      const unique = [];
      const seen = new Set();
      resolved.forEach((name) => {
        const key = normalizeTagKey(name);
        if (seen.has(key)) return;
        seen.add(key);
        unique.push(name);
      });
      return unique;
    };

    // A label is only added to the saved list once the transaction it belongs to
    // has actually been created: typing it in the field (or closing the sheet)
    // no longer registers it on its own.
    const persistNewTags = async () => {
      const labels = resolveTagParts();
      if (!labels.length) return;
      const tagsEl = document.getElementById("fTags");
      let changed = false;
      labels.forEach((name) => {
        if (findSavedTag(name)) return;
        Store.saveCmsItem({ group_type: "tag", name_fa: name, name_en: name, icon: "", color: QUICK_CREATE_COLORS[0] });
        changed = true;
      });
      const next = labels.join(", ");
      if (tagsEl && tagsEl.value.trim() !== next) {
        tagsEl.value = next;
        tagsEl.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (!changed) return;
      try { await Store.flush(); } catch (_) {}
      renderTagChips();
    };

    // The chip row shows every saved label plus a chip for each label typed in
    // the field that is not saved yet (marked as new: it joins the saved list
    // when the transaction is created).
    let tagChipSignature = "";

    const typedNewTags = () => {
      const seen = new Set();
      return readTagParts().filter((part) => {
        if (findSavedTag(part)) return false;
        const key = normalizeTagKey(part);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    const renderTagChips = () => {
      const row = document.getElementById("fTagChips");
      if (!row) return;
      const saved = CUSTOM_TAGS.map((tag) => tag[lang] || tag.fa);
      const fresh = typedNewTags();
      tagChipSignature = JSON.stringify([saved, fresh]);
      row.innerHTML =
        CUSTOM_TAGS.map(
          (tag) =>
            `<button type="button" class="chip-btn tag-chip" aria-pressed="false" data-add-tag="${escapeHtml(tag[lang] || tag.fa)}">${tag.icon ? tag.icon + " " : ""}${escapeHtml(tag[lang] || tag.fa)}</button>`
        ).join("") +
        fresh
          .map(
            (label) =>
              `<button type="button" class="chip-btn tag-chip tag-chip-new" aria-pressed="true" data-add-tag="${escapeHtml(label)}" title="${tr("tags_hint", lang)}">${escapeHtml(label)}</button>`
          )
          .join("");
      bindTagChipRow();
      syncTagChipState();
    };

    // A chip stays highlighted for as long as its label is inside the tags
    // field, so the form shows at a glance which labels are on the
    // transaction - whether they were tapped, typed or restored with a draft.
    const syncTagChipState = () => {
      const row = document.getElementById("fTagChips");
      if (!row) return;
      const savedLabels = CUSTOM_TAGS.map((tag) => tag[lang] || tag.fa);
      if (JSON.stringify([savedLabels, typedNewTags()]) !== tagChipSignature) {
        // A label was typed (or taken out) that has no chip yet.
        renderTagChips();
        return;
      }
      const selectedKeys = readTagParts().map((part) => normalizeTagKey(part));
      row.querySelectorAll("[data-add-tag]").forEach((btn) => {
        const isOn = selectedKeys.includes(normalizeTagKey(btn.getAttribute("data-add-tag")));
        btn.classList.toggle("active", isOn);
        btn.setAttribute("aria-pressed", String(isOn));
      });
    };

    const addTagToField = (tag) => {
      const tagsEl = document.getElementById("fTags");
      if (!tagsEl || !tag) return;
      const key = normalizeTagKey(tag);
      const parts = readTagParts();
      if (!parts.some((part) => normalizeTagKey(part) === key)) parts.push(tag);
      tagsEl.value = parts.join(", ");
      tagsEl.dispatchEvent(new Event("input", { bubbles: true }));
      syncTagChipState();
    };

    // Tapping a highlighted chip takes that label back out.
    const removeTagFromField = (tag) => {
      const tagsEl = document.getElementById("fTags");
      if (!tagsEl || !tag) return;
      const key = normalizeTagKey(tag);
      const parts = readTagParts().filter((part) => normalizeTagKey(part) !== key);
      tagsEl.value = parts.join(", ");
      tagsEl.dispatchEvent(new Event("input", { bubbles: true }));
      syncTagChipState();
    };

    function bindTagChipRow() {
      const row = document.getElementById("fTagChips");
      if (!row) return;
      row.querySelectorAll("[data-add-tag]").forEach((btn) => {
        const tag = btn.getAttribute("data-add-tag");
        btn.addEventListener("click", () => {
          if (btn.classList.contains("active")) removeTagFromField(tag);
          else addTagToField(tag);
        });
      });
    }
    bindTagChipRow();
    syncTagChipState();

    // Typing only refreshes the highlights: nothing is registered as a label
    // until the transaction is saved (see submitTransaction).
    const tagsField = document.getElementById("fTags");
    if (tagsField) {
      tagsField.addEventListener("input", syncTagChipState);
    }

    // ---- Dropdowns end with "add new" ----
    bindSelectCreate(document.getElementById("fCategory"), "category");
    bindSelectCreate(document.getElementById("fAccount"), "account");

    // --- Micro presets -----------------------------------------------------
    const microPresetEditor = document.getElementById("microPresetEditor");
    const microPresetLabel = document.getElementById("microPresetLabel");
    const microPresetAmount = document.getElementById("microPresetAmount");
    const microPresetError = document.getElementById("microPresetError");

    const showPresetError = (message) => {
      if (!microPresetError) return;
      microPresetError.textContent = message || "";
      microPresetError.hidden = !message;
    };

    // The preset box has two modes. Normal mode: a chip fills the form in one
    // tap. Editing mode (the box's Edit button): a chip loads that preset back
    // into the editor so it can be changed or deleted.
    let presetEditingId = null;
    let presetEditMode = false;

    const PRESET_EDITOR_TEXT_IDS = [
      "microPresetMerchant",
      "microPresetTags",
      "microPresetNotes"
    ];
    const PRESET_EDITOR_FIELD_IDS = [
      "microPresetLabel",
      "microPresetAmount",
      "microPresetCategory",
      "microPresetAccount",
      "microPresetNecessity",
      ...PRESET_EDITOR_TEXT_IDS
    ];

    const readPresetInput = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || "").trim() : "";
    };

    const clearPresetEditor = () => {
      PRESET_EDITOR_FIELD_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
      const moreBlock = document.getElementById("microPresetMore");
      if (moreBlock) moreBlock.open = false;
      showPresetError("");
    };

    const setPresetEditing = (preset) => {
      presetEditingId = preset ? preset.id : null;
      const saveBtn = document.getElementById("btnSaveMicroPreset");
      if (saveBtn) saveBtn.textContent = tr(preset ? "micro_preset_save_changes" : "micro_preset_save", lang);
      const cancelEdit = document.getElementById("btnCancelMicroPresetEdit");
      if (cancelEdit) cancelEdit.hidden = !preset;
      const note = document.getElementById("microPresetEditingNote");
      if (note) {
        note.hidden = !preset;
        note.textContent = preset ? `${tr("micro_preset_editing", lang)} ${preset.label}` : "";
      }
    };

    // Loads a saved preset into the editor (label, amount and optional fields).
    const startPresetEdit = (preset) => {
      if (!preset) return;
      setPresetEditorOpen(true);
      setPresetEditing(preset);
      if (microPresetLabel) microPresetLabel.value = preset.label || "";
      if (microPresetAmount) {
        microPresetAmount.value = preset.amount_toman ? Number(preset.amount_toman).toLocaleString("en-US") : "";
        formatAmountTyping(microPresetAmount);
      }
      const setValue = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.value = value || "";
      };
      setValue("microPresetCategory", preset.category);
      setValue("microPresetAccount", preset.account);
      setValue("microPresetNecessity", preset.necessity);
      setValue("microPresetMerchant", preset.merchant);
      setValue("microPresetTags", preset.tags);
      setValue("microPresetNotes", preset.notes);
      const moreBlock = document.getElementById("microPresetMore");
      if (moreBlock) moreBlock.open = Boolean(preset.category || preset.account || preset.necessity || preset.merchant || preset.tags || preset.notes);
      showPresetError("");
      microPresetEditor && microPresetEditor.scrollIntoView && microPresetEditor.scrollIntoView({ block: "nearest" });
      setTimeout(() => microPresetLabel && microPresetLabel.focus(), 40);
    };

    const setPresetEditorOpen = (open, editMode = false) => {
      if (!microPresetEditor) return;
      microPresetEditor.hidden = !open;
      presetEditMode = open ? editMode : false;
      const manageBtn = document.getElementById("btnManageMicroPresets");
      if (manageBtn) manageBtn.textContent = tr(open ? "micro_preset_done" : "micro_preset_manage", lang);
      if (open) {
        showPresetError("");
        if (microPresetAmount) formatAmountTyping(microPresetAmount);
        setTimeout(() => microPresetLabel && microPresetLabel.focus(), 40);
      } else {
        setPresetEditing(null);
        clearPresetEditor();
      }
    };

    // True while the box is open in editing mode.
    const presetEditorIsEditing = () => Boolean(microPresetEditor && !microPresetEditor.hidden && presetEditMode);

    // Fills the whole form from a preset. Amount and title always apply; the
    // rest only when the preset stored them and the control accepts the value.
    const applyMicroPreset = (preset) => {
      if (!preset || !amountField) return;
      amountField.applyAmount(Number(preset.amount_toman), false);
      const setInput = (id, value) => {
        if (!value) return;
        const el = document.getElementById(id);
        if (!el) return;
        el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const setSelect = (id, value) => {
        const el = document.getElementById(id);
        if (!el || !value) return;
        if (![...el.options].some((o) => o.value === value)) return;
        el.value = value;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      };
      setInput("fTitle", preset.label);
      setSelect("fCategory", preset.category);
      setSelect("fAccount", preset.account);
      setSelect("fNecessity", preset.necessity);
      setInput("fMerchant", preset.merchant);
      setInput("fTags", preset.tags);
      setInput("fNotes", preset.notes);
      showToast(tr("micro_preset_applied_toast", lang));
    };

    if (microPresetAmount) {
      microPresetAmount.addEventListener("input", () => formatAmountTyping(microPresetAmount));
    }

    // Redraw just the chips (and the manage list) after adding/removing, so the
    // rest of the half-filled form is left untouched.
    const renderMicroPresetChips = () => {
      const presets = getMicroPresets();
      const chips = document.getElementById("microPresetChips");
      if (chips) {
        chips.innerHTML =
          presets
            .map(
              (preset) =>
                `<button type="button" class="chip-btn preset-chip" data-micro-preset="${escapeHtml(preset.id)}">${escapeHtml(preset.label)}<span class="preset-amount">${formatNumber(preset.amount_toman, lang)}</span></button>`
            )
            .join("") +
          `<button type="button" class="chip-btn preset-chip preset-chip-add" data-micro-preset-add="1">+ ${tr("micro_preset_add", lang)}</button>`;
        chips.querySelectorAll("[data-micro-preset]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const preset = getMicroPresets().find((p) => p.id === btn.getAttribute("data-micro-preset"));
            // In editing mode a tap opens the preset for editing instead of
            // filling the half-written transaction.
            if (presetEditorIsEditing()) startPresetEdit(preset);
            else applyMicroPreset(preset);
          });
        });
        const addBtn = chips.querySelector("[data-micro-preset-add]");
        if (addBtn) {
          addBtn.addEventListener("click", () => {
            setPresetEditing(null);
            clearPresetEditor();
            setPresetEditorOpen(true, true);
            // Start from the title already typed in the transaction form.
            const titleEl = document.getElementById("fTitle");
            if (microPresetLabel && titleEl && titleEl.value.trim()) {
              microPresetLabel.value = titleEl.value.trim();
            }
          });
        }
      }
      const emptyHint = document.getElementById("microPresetsEmpty");
      if (emptyHint) emptyHint.hidden = presets.length > 0;
      const manageList = document.getElementById("microPresetManageList");
      if (manageList) {
        manageList.hidden = presets.length === 0;
        manageList.innerHTML = presets
          .map(
            (preset) =>
              `<li><span>${escapeHtml(preset.label)} · ${formatNumber(preset.amount_toman, lang)}</span>
                <button type="button" class="micro-preset-edit" data-micro-preset-edit="${escapeHtml(preset.id)}">${tr("btn_edit", lang)}</button>
                <button type="button" class="micro-preset-delete" data-micro-preset-delete="${escapeHtml(preset.id)}">${tr("micro_preset_delete", lang)}</button></li>`
          )
          .join("");
        manageList.querySelectorAll("[data-micro-preset-edit]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const preset = getMicroPresets().find((p) => p.id === btn.getAttribute("data-micro-preset-edit"));
            startPresetEdit(preset);
          });
        });
        manageList.querySelectorAll("[data-micro-preset-delete]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-micro-preset-delete");
            saveMicroPresets(getMicroPresets().filter((p) => p.id !== id));
            if (presetEditingId === id) {
              setPresetEditing(null);
              clearPresetEditor();
            }
            showToast(tr("micro_preset_removed_toast", lang));
            renderMicroPresetChips();
          });
        });
      }
    };

    if (document.getElementById("microPresetChips")) renderMicroPresetChips();

    // "Edit" puts the box into editing mode: chips and rows load a preset into
    // the editor instead of filling the form.
    const btnManageMicroPresets = document.getElementById("btnManageMicroPresets");
    if (btnManageMicroPresets) {
      btnManageMicroPresets.addEventListener("click", () => {
        const open = Boolean(microPresetEditor && !microPresetEditor.hidden);
        setPresetEditorOpen(!open, true);
      });
    }

    const btnCancelMicroPresetEdit = document.getElementById("btnCancelMicroPresetEdit");
    if (btnCancelMicroPresetEdit) {
      btnCancelMicroPresetEdit.addEventListener("click", () => {
        setPresetEditing(null);
        clearPresetEditor();
      });
    }

    const btnUseCurrentMicroPreset = document.getElementById("btnUseCurrentMicroPreset");
    if (btnUseCurrentMicroPreset) {
      btnUseCurrentMicroPreset.addEventListener("click", () => {
        const readCurrent = readTxFormData() || {};
        if (microPresetLabel) microPresetLabel.value = String(readCurrent.title || "").trim();
        if (microPresetAmount) {
          const current = parseModalAmount();
          microPresetAmount.value = current > 0 ? current.toLocaleString("en-US") : "";
        }
        const fill = (id, value) => {
          const el = document.getElementById(id);
          if (el) el.value = value || "";
        };
        fill("microPresetCategory", readCurrent.category);
        fill("microPresetAccount", readCurrent.account);
        fill("microPresetNecessity", readCurrent.necessity);
        fill("microPresetMerchant", readCurrent.merchant);
        fill("microPresetTags", readCurrent.tags);
        fill("microPresetNotes", readCurrent.notes);
        // Open the optional block so the copied fields are visible.
        const more = document.getElementById("microPresetMore");
        if (more) more.open = true;
        showPresetError("");
        microPresetLabel && microPresetLabel.focus();
      });
    }

    const btnSaveMicroPreset = document.getElementById("btnSaveMicroPreset");
    if (btnSaveMicroPreset) {
      btnSaveMicroPreset.addEventListener("click", async () => {
        const label = microPresetLabel ? microPresetLabel.value.trim() : "";
        const amount = microPresetAmount
          ? Number(toEnglishDigits(microPresetAmount.value).replace(/,/g, "").trim())
          : 0;
        if (!label) {
          markFieldError(microPresetLabel);
          showPresetError(tr("err_preset_label", lang));
          return;
        }
        if (!amount || amount <= 0) {
          markFieldError(microPresetAmount);
          showPresetError(tr("err_preset_amount", lang));
          return;
        }
        const readOptional = (id) => {
          const el = document.getElementById(id);
          return el ? String(el.value || "").trim() : "";
        };
        const presets = getMicroPresets();
        const editingId = presetEditingId;
        const record = {
          // Only label + amount are required; everything else is optional and
          // simply skipped when empty.
          id: editingId || `mp_${Date.now()}_${presets.length}`,
          label,
          amount_toman: Math.round(amount),
          category: readOptional("microPresetCategory"),
          account: readOptional("microPresetAccount"),
          necessity: readOptional("microPresetNecessity"),
          merchant: readOptional("microPresetMerchant"),
          tags: readOptional("microPresetTags"),
          notes: readOptional("microPresetNotes")
        };
        const existingIndex = editingId ? presets.findIndex((preset) => preset.id === editingId) : -1;
        if (existingIndex >= 0) presets[existingIndex] = record;
        else presets.push(record);
        saveMicroPresets(presets);
        try { await Store.flush(); } catch (_) {}
        showToast(tr(existingIndex >= 0 ? "micro_preset_updated_toast" : "micro_preset_saved_toast", lang));
        // Leave editing mode once the preset is stored, so a chip tap fills the
        // form again (re-open Edit to keep changing presets).
        setPresetEditorOpen(false);
        renderMicroPresetChips();
      });
    }

    const switchTxType = (nextType) => {
      const currentForm = readTxFormData();
      modalState.tx_type = nextType;
      if (currentForm) currentForm.tx_type = nextType;
      // Values carry over, but a type switch is not a draft: the draft is only
      // written when the sheet is closed, and the "draft restored" notice is
      // dropped because the user is now working in the form.
      modalState.draftBanner = false;
      renderModalForm(existing, null, "", lang, currentForm);
    };
    document.getElementById("segExpense").addEventListener("click", () => switchTxType("expense"));
    document.getElementById("segIncome").addEventListener("click", () => switchTxType("income"));
    document.getElementById("segMicro").addEventListener("click", () => switchTxType("micro"));

    document.getElementById("btnSetToday").addEventListener("click", () => {
      const dateEl = document.getElementById("fDate");
      dateEl.value = todayJalaliStr();
      dateEl.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const btnDiscardDraft = document.getElementById("btnDiscardDraft");
    if (btnDiscardDraft) {
      btnDiscardDraft.addEventListener("click", () => {
        clearTxDraft();
        modalState.draftBanner = false;
        renderModalForm(null, null, "", lang, null);
        showToast(tr("draft_discarded", lang));
      });
    }

    document.getElementById("btnCloseModal").addEventListener("click", closeTransactionModal);
    document.getElementById("btnCancelTx").addEventListener("click", closeTransactionModal);

    const duplicateWarning = document.getElementById("txDuplicateWarning");
    const duplicateWarningText = document.getElementById("txDuplicateWarningText");

    // Saving is the same for the button and for "save anyway". Title and amount
    // are required: an empty field sends the cursor back to it instead of being
    // stored as an untitled/zero row.
    const submitTransaction = async ({ skipDuplicateCheck = false } = {}) => {
      const titleField = document.getElementById("fTitle");
      const amountField = document.getElementById("fAmount");
      const title = titleField ? titleField.value.trim() : "";
      const amt = Math.round(parseModalAmount());

      if (!title) {
        if (duplicateWarning) duplicateWarning.hidden = true;
        markFieldError(titleField);
        if (titleField) titleField.focus();
        showToast(tr("err_title", lang));
        return;
      }
      if (!(amt > 0)) {
        if (duplicateWarning) duplicateWarning.hidden = true;
        markFieldError(amountField);
        if (amountField) amountField.focus();
        showToast(tr("err_amount", lang));
        return;
      }

      // Only new transactions are checked: editing an existing one is not a
      // duplicate of itself, and the user is already working on that record.
      if (!modalState.editingId && !skipDuplicateCheck) {
        const duplicate = findDuplicateTransaction(title, amt, modalState.editingId);
        if (duplicate && duplicateWarning && duplicateWarningText) {
          duplicateWarningText.textContent = `${tr("dup_warning", lang)}\n«${title}» · ${money(amt, lang)}`;
          duplicateWarning.hidden = false;
          try { duplicateWarning.scrollIntoView({ block: "nearest" }); } catch (_) {}
          return;
        }
      }
      if (duplicateWarning) duplicateWarning.hidden = true;

      const dateField = document.getElementById("fDate");
      const dateValue = (dateField ? dateField.value : "").trim() || initDate || existingDate;
      const savedTx = Store.saveTransaction({
        id: modalState.editingId,
        tx_type: modalState.tx_type,
        title,
        amount_toman: amt,
        category: document.getElementById("fCategory").value,
        account: document.getElementById("fAccount").value,
        merchant: document.getElementById("fMerchant").value.trim(),
        date: dateValue,
        necessity: document.getElementById("fNecessity").value,
        tags: resolveTagParts().join(", "),
        notes: document.getElementById("fNotes").value.trim()
      });
      // The transaction exists now, so its brand-new labels may join the saved
      // list. Not awaited on purpose: the CMS writes happen synchronously.
      persistNewTags();

      const saveButton = document.getElementById("btnSubmitTx");
      setButtonLoading(saveButton, true);
      try { await Store.flush(); } catch (_) { setButtonLoading(saveButton, false); return; }
      suppressTxDraftCapture = true;
      clearTxDraft();
      closeTransactionModal();
      suppressTxDraftCapture = false;
      showToast(tr("toast_saved", lang));
      txFilters = { tx_type: "all", category: "all", account: "all", search: "" };
      if (savedTx && savedTx.id) expandedTxIds.add(savedTx.id);
      switchTab("transactions");
      const savedTxEl = savedTx ? document.querySelector(`[data-tx-card="${savedTx.id}"]`) : null;
      try { savedTxEl?.scrollIntoView({ block: "center" }); } catch (_) {}
    };

    document.getElementById("btnSubmitTx").addEventListener("click", () => submitTransaction());
    const btnSaveDuplicate = document.getElementById("btnSaveDuplicate");
    if (btnSaveDuplicate) {
      btnSaveDuplicate.addEventListener("click", () => submitTransaction({ skipDuplicateCheck: true }));
    }
    const btnDismissDuplicate = document.getElementById("btnDismissDuplicate");
    if (btnDismissDuplicate) {
      btnDismissDuplicate.addEventListener("click", () => {
        if (duplicateWarning) duplicateWarning.hidden = true;
        document.getElementById("fTitle").focus();
      });
    }
    // Editing the two fields that define a duplicate clears the warning, so it
    // never lingers next to values it no longer describes.
    ["fTitle", "fAmount"].forEach((id) => {
      const el = document.getElementById(id);
      if (el && duplicateWarning) el.addEventListener("input", () => { duplicateWarning.hidden = true; });
    });
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // --- Keyboard-aware layout ----------------------------------------------
  // On a phone the on-screen keyboard does not resize the layout viewport: it
  // shrinks the *visual* viewport (and, on iOS, pans it). The shell is pinned to
  // the layout viewport, so before this ran, a focused field kept its position
  // underneath the keyboard and the sticky Save bar sat below it, out of reach -
  // you could not see what you were typing.
  //
  // So the shell (and an open sheet) are bound to the visual viewport while a
  // keyboard is up, and the dock steps aside to give the form the room. The
  // numbers come from visualViewport, which every browser the app targets
  // exposes; without it nothing changes and the old fixed layout stands.
  function initKeyboardViewport() {
    const vv = window.visualViewport;
    const root = document.documentElement;
    if (!vv || !root) return null;
    let frame = 0;
    let wasOpen = false;

    const measure = () => {
      frame = 0;
      const layoutHeight = window.innerHeight || root.clientHeight || 0;
      const visible = Math.round(vv.height || layoutHeight);
      const top = Math.max(0, Math.round(vv.offsetTop || 0));
      const keyboard = Math.max(0, Math.round(layoutHeight - visible - top));
      // 90px is the line between "the browser's own chrome moved" and "a
      // keyboard is covering the screen" - every phone keyboard is far taller.
      const open = keyboard > 90;
      root.style.setProperty("--vv-height", `${visible}px`);
      root.style.setProperty("--vv-top", `${top}px`);
      root.style.setProperty("--kb-height", open ? `${keyboard}px` : "0px");
      document.body.classList.toggle("kb-open", open);
      if (open && !wasOpen) {
        // The field that opened the keyboard must be brought into the smaller
        // viewport by the scroller it lives in, not by the browser.
        keepFocusedFieldVisible();
      }
      wasOpen = open;
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame ? window.requestAnimationFrame(measure) : setTimeout(measure, 16);
    };

    measure();
    vv.addEventListener("resize", schedule, { passive: true });
    vv.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("orientationchange", () => { wasOpen = false; setTimeout(measure, 250); }, { passive: true });
    return { measure, schedule };
  }

  // Scrolls the focused control into the middle of whatever scrolls it (the
  // sheet or the page), so the caret is never just under the keyboard edge.
  function keepFocusedFieldVisible() {
    const active = document.activeElement;
    if (!active || !/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    const scroller = active.closest(".ios-sheet") || active.closest(".ios-content");
    if (!scroller) return;
    const viewport = window.visualViewport;
    const box = active.getBoundingClientRect();
    const top = viewport ? viewport.offsetTop : 0;
    const height = viewport ? viewport.height : window.innerHeight;
    // Leaves room for a label above and the field's own height below.
    const margin = 24;
    if (box.top >= top + margin && box.bottom <= top + height - margin) return;
    const target = Math.max(0, scroller.scrollTop + (box.top - top) - height / 2 + box.height / 2);
    try {
      scroller.scrollTo({ top: target, behavior: "smooth" });
    } catch (_) {
      scroller.scrollTop = target;
    }
  }

  // While a field has focus, everything that can move it (the keyboard sliding
  // in, the user scrolling, the form re-rendering) goes through this one check.
  function installKeyboardFieldTracking() {
    let timer = 0;
    const refocus = () => {
      clearTimeout(timer);
      timer = setTimeout(keepFocusedFieldVisible, 120);
    };
    document.addEventListener("focusin", (event) => {
      if (!event.target || !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      // The keyboard is still animating in when focus arrives, so check once now
      // and again after it has finished taking the space.
      refocus();
      setTimeout(keepFocusedFieldVisible, 350);
      setTimeout(keepFocusedFieldVisible, 700);
    });
    document.addEventListener("focusout", () => clearTimeout(timer), { passive: true });
    const vv = window.visualViewport;
    if (vv) vv.addEventListener("resize", refocus, { passive: true });
  }

  // --- Initialization ---
  // The document itself must never scroll: only .ios-content does. When a
  // browser (iOS especially) nudges the page - focused input, collapsing chrome,
  // scroll anchoring - the painted app drifts a few pixels from its hit areas
  // and every tap lands slightly off. Snap it back.
  function lockDocumentScroll() {
    const reset = () => {
      // With a keyboard up the visual viewport is panned on purpose; snapping it
      // back would drag the focused field out of sight.
      if (document.body.classList.contains("kb-open")) return;
      const scrolled = window.scrollY || window.pageYOffset || 0;
      const docEl = document.documentElement;
      if (scrolled || (docEl && docEl.scrollTop) || (document.body && document.body.scrollTop)) {
        window.scrollTo(0, 0);
        if (docEl) docEl.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
      }
    };
    reset();
    window.addEventListener("scroll", reset, { passive: true });
    document.addEventListener("focusout", () => setTimeout(reset, 60), { passive: true });
    document.addEventListener("orientationchange", () => setTimeout(reset, 200), { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("scroll", reset, { passive: true });
    }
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
  window.AppDevice = { ensure: ensureDeviceIdentity, read: readDeviceIdentity };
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
    // The toast's own ✕ is static markup, so it is bound here rather than by
    // the observer: pressing it takes the message away at once.
    const toastClose = document.getElementById("btnDismissToast");
    if (toastClose) {
      toastClose.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        hideToast();
      });
      const paintToastClose = () => {
        toastClose.setAttribute("aria-label", tr("btn_close", getLang()));
        toastClose.title = tr("btn_close", getLang());
        toastClose.innerHTML = clearGlyph();
      };
      paintToastClose();
      // The language button re-renders the page; re-letter the × with it.
      document.getElementById("btnLangToggle").addEventListener("click", () => setTimeout(paintToastClose, 0));
    }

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

    onRecoveryUnlocked = finishUnlock;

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
    const btnTop = document.getElementById("btnGoToTop");
    if (btnTop) {
      const updateGoToTop = () => {
        const y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
        if (y > 100) btnTop.classList.add("visible");
        else btnTop.classList.remove("visible");
      };
      btnTop.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      window.addEventListener("scroll", updateGoToTop, { passive: true });
      updateGoToTop();
    }
    Store.ready.then(initApp).catch((error) => {
      const message = document.createElement("p");
      message.className = "app-error";
      message.setAttribute("role", "alert");
      message.textContent = "Could not unlock encrypted storage. Your data was not reset. " + error.message;
      document.getElementById("iosContent").replaceChildren(message);
    });
  }
  window.addEventListener("storage-error", () => alert(tr("storage_error", getLang())));
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, {once:true});
  } else { boot(); }
})();
