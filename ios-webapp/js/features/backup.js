"use strict";

(window.AccountingFeatures ??= {}).backup = function ({
  bindGoTabs, closeSheet, downloadBlob, getLang, openSheet, pageHeadHtml, showToast,
}) {

  const Store = window.AppStore;
  const {
    tr,
  } = window.AppI18n;

  function askBackupPassword(confirmPassword = false) {
    const lang = getLang();
    const sheet = document.getElementById("txModalSheet");
    return new Promise(resolve => {
      openSheet({ onDismiss: () => finish(null) });
      sheet.innerHTML = `<div class="sheet-handle"></div><h3>${tr("backup_password", lang)}</h3>
        <p>${tr("backup_password_hint", lang)}</p>
        <label for="backupPassword">${tr("backup_password", lang)}</label><input type="password" class="ios-input" autocomplete="off" id="backupPassword" />
        ${confirmPassword ? `<label for="backupConfirm">${tr("backup_confirm", lang)}</label><input type="password" class="ios-input" autocomplete="off" id="backupConfirm" />` : ""}
        <div class="quick-actions-row"><button class="btn-primary" id="backupProceed">${tr("btn_save", lang)}</button><button class="btn-secondary" id="backupCancel">${tr("btn_cancel", lang)}</button></div>`;
      function finish(value) {
        closeSheet();
        resolve(value);
      }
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

  return {
    renderBackup,
  };
};
