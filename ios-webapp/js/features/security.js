"use strict";

(window.AccountingFeatures ??= {}).security = function ({
  applyAppearance, bindGoTabs, escapeHtml, getLang, markFieldError, pageHeadHtml,
  setButtonLoading, showToast,
}) {

  const Store = window.AppStore;
  const {
    toEnglishDigits, tr,
  } = window.AppI18n;

  function getBiometricCredential() {
    const credential = Store.getSettings().app_biometric;
    if (!credential || typeof credential !== "object" || credential.version !== 1 || !credential.id || !credential.publicKey) return null;
    return credential;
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

  // --- Recovery window ------------------------------------------------------
  // The lock screen's "forgot passcode" button opens this window. Methods are a
  // list so a new way back in is one entry plus its run() action.
  const RECOVERY_METHODS = [
    {
      id: "code",
      titleKey: "recovery_option_code",
      hintKey: "recovery_option_code_hint",
      icon:
        "key",
      isAvailable: () => Boolean(normalizeRecoveryCode(Store.getSettings().app_recovery_code)),
      unavailableKey: "recovery_not_set_hint",
      run: () => openRecoveryCodeView()
    },
    {
      id: "erase",
      titleKey: "recovery_option_erase",
      hintKey: "recovery_option_erase_hint",
      icon:
        "trash",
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
        <span class="recovery-option-icon" aria-hidden="true">${window.AppIcons.svg(method.icon)}</span>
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

  function setRecoveryUnlockHandler(handler) {
    onRecoveryUnlocked = handler;
  }

  return {
    bindPinConfirmation, bindRecoveryWindow, closeRecoveryWindow, getBiometricCredential,
    renderSecurity, setRecoveryUnlockHandler, syncRecoveryLabels,
  };
};
