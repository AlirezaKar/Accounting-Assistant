"use strict";

(window.AccountingFeatures ??= {}).appearance = function () {

  const Store = window.AppStore;
  const {
    tr,
  } = window.AppI18n;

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
  let refreshAccentStudio;

  function registerAccentStudio(refresh) {
    refreshAccentStudio = refresh;
  }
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

  function getTheme() {
    return getResolvedTheme();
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

    refreshAccentStudio?.();
  }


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

  return {
    CUSTOM_PALETTE_ID, UI_BACKGROUND_IDS, UI_PALETTE_OPTIONS, backgroundSwatchColors,
    colorStudioHtml, contrastTextFor, getAppliedAccentColor,
    getCustomAccentColor, getCustomBackgroundColor, getPaletteById, getResolvedTheme, getTheme,
    getThemeMode, getUiBackgroundId, getUiPaletteId, hexToHsl, hexToRgba, hslToHex,
    isCustomPalette, isLightHex, mixHexColors, normalizeHexColor, parseColorCode,
    registerAccentStudio, resolveUiBackground, scheduleColorWheel, syncAppearanceControls,
  };
};
