"use strict";

(window.AccountingFeatures ??= {}).profiles = function ({
  applyAppearance, bindGoTabs, escapeHtml, getLang, getThemeMode, navigateToTab,
  normalizeCustomIcon, pageHeadHtml, renderCurrentTab, showToast, switchTab,
}) {

  const Store = window.AppStore;
  const {
    toEnglishDigits, tr,
  } = window.AppI18n;

  // --- Profiles -------------------------------------------------------------
  // The box at the top of More names the open profile and the dropdown under it
  // lists every profile plus "New profile" at the end of the list. An emoji and
  // palette colour make each profile recognisable at a glance.
  function profileBoxHtml(activeProfile, profileName, profileList, lang) {
    const color = activeProfile.color || "classic";
    return `
      <section class="ios-card profile-box" aria-label="${escapeHtml(tr("profile_title", lang))}">
        <button type="button" class="profile-box-main" id="btnProfileMenu" aria-expanded="false" aria-controls="profileMenu" aria-haspopup="listbox">
          <span class="profile-dot" data-profile-color="${color}" aria-hidden="true">${escapeHtml(activeProfile.icon || "👤")}</span>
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
              <span class="profile-dot" data-profile-color="${profile.color}" aria-hidden="true">${escapeHtml(profile.icon || "👤")}</span>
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
            <span class="profile-menu-plus" aria-hidden="true">${window.AppIcons.svg("settings")}</span>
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
          <div class="setting-block-head"><strong>${escapeHtml(tr("profile_icon", lang))}</strong></div>
          <div class="profile-icon-row" id="profileSettingsIcons" role="group" aria-label="${escapeHtml(tr("profile_icon", lang))}">
            ${PROFILE_ICONS.map((icon) => `<button type="button" class="profile-icon-choice${icon === (profile.icon || "👤") ? " active" : ""}" data-profile-icon="${escapeHtml(icon)}" aria-label="${escapeHtml(icon)}" aria-pressed="${icon === (profile.icon || "👤")}">${escapeHtml(icon)}</button>`).join("")}
          </div>
          <input type="text" id="profileIconInput" class="text-input profile-icon-input" maxlength="16" value="${escapeHtml(profile.icon || "👤")}" aria-label="${escapeHtml(tr("profile_icon", lang))}" />
        </div>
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
          <span class="setting-icon" aria-hidden="true">${window.AppIcons.svg("archive")}</span>
          <span class="setting-info"><strong>${escapeHtml(tr("profile_duplicate", lang))}</strong><small>${escapeHtml(
            tr("profile_duplicate_sub", lang)
          )}</small></span>
        </button>
        <button type="button" class="setting-row setting-row-danger" id="btnProfileDelete"${
          Store.listProfiles().length <= 1 ? " disabled" : ""
        }>
          <span class="setting-icon" aria-hidden="true">${window.AppIcons.svg("trash")}</span>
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
    const iconInput = container.querySelector("#profileIconInput");
    const commitIcon = (icon) => {
      const cleaned = normalizeCustomIcon(icon) || "👤";
      Store.updateProfileAppearance(id, { icon: cleaned });
      if (iconInput) iconInput.value = cleaned;
      container.querySelectorAll("[data-profile-icon]").forEach((button) => {
        const active = button.getAttribute("data-profile-icon") === cleaned;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      const dot = document.querySelector("#btnProfileMenu .profile-dot");
      if (dot) dot.textContent = cleaned;
      container.querySelectorAll("#profileSettingsIcons [data-profile-icon]").forEach((button) => button.classList.toggle("active", button.dataset.profileIcon === cleaned));
    };
    if (iconInput) {
      iconInput.addEventListener("change", () => commitIcon(iconInput.value));
      iconInput.addEventListener("blur", () => commitIcon(iconInput.value));
    }
    container.querySelectorAll("[data-profile-icon]").forEach((button) => button.addEventListener("click", () => commitIcon(button.dataset.profileIcon)));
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
        switchTab("more");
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
    switchTab("more");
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
        navigateToTab("profile");
      });
    }
  }

  // A small sheet for naming a new profile and choosing its emoji and colour.
  function openProfileCreateSheet() {
    const lang = getLang();
    const overlay = document.getElementById("profileSheet");
    const list = document.getElementById("profileSheetColors");
    if (!overlay || !list) return;
    const nameInput = document.getElementById("profileSheetName");
    nameInput.value = "";
    overlay.dataset.picked = Store.PROFILE_COLORS[Store.listProfiles().length % Store.PROFILE_COLORS.length];
    overlay.dataset.icon = "👤";
    const iconInput = document.getElementById("profileSheetIcon");
    const iconList = document.getElementById("profileSheetIcons");
    if (iconInput) iconInput.value = overlay.dataset.icon;
    if (iconList) iconList.innerHTML = PROFILE_ICONS.map((icon) => `<button type="button" class="profile-icon-choice${icon === overlay.dataset.icon ? " active" : ""}" data-profile-sheet-icon="${escapeHtml(icon)}" aria-label="${escapeHtml(icon)}" aria-pressed="${icon === overlay.dataset.icon}">${escapeHtml(icon)}</button>`).join("");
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
    const icons = document.getElementById("profileSheetIcons");
    const iconInput = document.getElementById("profileSheetIcon");
    if (icons) icons.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-profile-sheet-icon]");
      if (!btn) return;
      overlay.dataset.icon = btn.dataset.profileSheetIcon;
      if (iconInput) iconInput.value = overlay.dataset.icon;
      icons.querySelectorAll("[data-profile-sheet-icon]").forEach((option) => {
        const active = option === btn;
        option.classList.toggle("active", active);
        option.setAttribute("aria-pressed", String(active));
      });
    });
    if (iconInput) iconInput.addEventListener("input", () => { overlay.dataset.icon = normalizeCustomIcon(iconInput.value) || "👤"; });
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
      const created = Store.createProfile(name, { color: overlay.dataset.picked || "classic", icon: normalizeCustomIcon(iconInput && iconInput.value) || overlay.dataset.icon || "👤" });
      closeProfileCreateSheet();
      if (!created) return;
      // A new profile is empty by design; land on More so the box shows it.
      switchTab("more");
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
  const PROFILE_ICONS = ["👤", "🏠", "💼", "🎓", "💰", "🚗", "✈️", "🎯", "🐱", "🌟"];

  return {
    bindProfileBox, bindProfileSheet, profileBoxHtml, renderProfileSettings,
  };
};
