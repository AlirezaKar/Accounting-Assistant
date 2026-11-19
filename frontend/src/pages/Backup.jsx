import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Save, Download, Upload, Shield } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { backupApi } from "../services/api";

export default function Backup() {
  const { t } = useTranslation();
  const { activeProfileId } = useAppStore();
  const [password, setPassword] = useState("");
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await backupApi.export(activeProfileId || "", password || null);
      const result = res.data;
      let content;
      let isEncrypted = false;

      if (result.encrypted) {
        content = result.data;
        isEncrypted = true;
      } else {
        content = JSON.stringify(result.data, null, 2);
      }

      const blob = new Blob([content], { type: "application/json" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `accounting-backup-${new Date().toISOString().split("T")[0]}${isEncrypted ? ".enc" : ".json"}`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Export error:", err);
      alert("Export failed");
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImporting(true);
    try {
      await backupApi.import(file, password || null, activeProfileId || "", true);
      alert(t("success_saved"));
      window.location.reload();
    } catch (err) {
      console.error("Import error:", err);
      alert("Import failed - check password or file format");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-text-primary">{t("nav_backup")}</h2>
        <p className="text-text-muted text-sm">Export and import your accounting data</p>
      </div>

      <div className="bg-bg-card border border-border-color rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center">
            <Shield size={20} />
          </div>
          <div>
            <h3 className="font-medium text-text-primary">{t("backup_title")}</h3>
            <p className="text-xs text-text-muted">
              Your data is encrypted with AES-256-GCM before transmission.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <label className="label">{t("backup_password")}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
              placeholder="Min 8 characters"
            />
            <p className="text-xs text-text-muted">
              Required to encrypt/decrypt your backup file.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleExport}
              disabled={exporting}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              <Download size={18} />
              {exporting ? "Loading..." : t("backup_export")}
            </button>
            <button
              onClick={() => document.getElementById("import-file").click()}
              className="btn-ghost flex-1"
            >
              <Upload size={18} />
              {t("backup_import")}
            </button>
            <input
              id="import-file"
              type="file"
              accept=".json"
              onChange={handleImport}
              className="hidden"
            />
          </div>

          {importing && (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <span>Importing...</span>
            </div>
          )}
        </div>
      </div>

      <div className="bg-bg-card border border-border-color rounded-xl p-6">
        <h3 className="font-medium text-text-primary mb-4">Security Notes</h3>
        <ul className="space-y-2 text-sm text-text-secondary list-disc list-inside">
          <li>Backups are encrypted with AES-256-GCM before transmission</li>
          <li>Without the password, backup files cannot be decrypted</li>
          <li>Store your password safely - it cannot be reset</li>
          <li>Export regularly to avoid data loss</li>
          <li>Use import to migrate data from the iOS web app</li>
        </ul>
      </div>
    </div>
  );
}