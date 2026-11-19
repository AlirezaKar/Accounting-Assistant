import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../store/useAppStore";
import { Sun, Moon, Globe, Palette, Save } from "lucide-react";

export default function Settings() {
  const { t } = useTranslation();
  const {
    language,
    theme,
    setLanguage,
    setTheme,
    settings,
    setSettings,
    activeProfileId,
    setLoading,
    dbReady,
  } = useAppStore();
  const [saving, setSaving] = useState(false);

  // Settings are loaded from IndexedDB via the store (initDB in main.jsx)
  useEffect(() => {
    setLoading(false);
  }, [dbReady, setLoading]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Save language and theme to IndexedDB via store
      const newSettings = {
        ...settings,
        language,
        theme,
      };
      await setSettings(newSettings);

      // Apply to document
      document.documentElement.dir = language === "fa" ? "rtl" : "ltr";
      document.documentElement.lang = language;
      document.body.className = theme === "dark" ? "dark" : "light";

      alert(t("success_saved"));
    } catch (err) {
      console.error("Save settings error:", err);
    } finally {
      setSaving(false);
    }
  };

  if (!dbReady) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-2 animate-pulse">
          <div className="w-12 h-12 bg-accent rounded-full" />
          <p className="text-text-muted text-sm">Loading storage...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-text-primary">{t("nav_settings")}</h2>
        <p className="text-text-muted text-sm">Application preferences</p>
      </div>

      <div className="bg-bg-card border border-border-color rounded-xl p-6">
        <form onSubmit={handleSave} className="space-y-6">
          <div className="space-y-4">
            <label className="block text-sm font-medium text-text-primary">{t("setting_language")}</label>
            <div className="flex gap-3 mt-2">
              <button
                onClick={() => setLanguage("fa")}
                className={`flex-1 py-3 rounded-lg border transition-colors ${
                  language === "fa"
                    ? "bg-accent border-accent text-white"
                    : "border-border-color text-text-secondary hover:border-accent"
                }`}
              >
                <Globe size={16} className="mr-2" />
                {t("lang_fa")}
              </button>
              <button
                onClick={() => setLanguage("en")}
                className={`flex-1 py-3 rounded-lg border transition-colors ${
                  language === "en"
                    ? "bg-accent border-accent text-white"
                    : "border-border-color text-text-secondary hover:border-accent"
                }`}
              >
                <Globe size={16} className="mr-2" />
                {t("lang_en")}
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <label className="block text-sm font-medium text-text-primary">{t("setting_theme")}</label>
            <div className="flex gap-3 mt-2">
              <button
                onClick={() => setTheme("dark")}
                className={`flex-1 py-3 rounded-lg border transition-colors ${
                  theme === "dark"
                    ? "bg-accent border-accent text-white"
                    : "border-border-color text-text-secondary hover:border-accent"
                }`}
              >
                <Moon size={16} className="mr-2" />
                {t("theme_dark")}
              </button>
              <button
                onClick={() => setTheme("light")}
                className={`flex-1 py-3 rounded-lg border transition-colors ${
                  theme === "light"
                    ? "bg-accent border-accent text-white"
                    : "border-border-color text-text-secondary hover:border-accent"
                }`}
              >
                <Sun size={16} className="mr-2" />
                {t("theme_light")}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-primary w-auto"
          >
            <Save size={18} className="mr-2" />
            {saving ? t("loading") : t("btn_save")}
          </button>
        </form>
      </div>

      <div className="bg-bg-card border border-border-color rounded-xl p-6">
        <h3 className="font-medium text-text-primary mb-4">Current Settings</h3>
        <div className="space-y-2 text-sm text-text-secondary">
          <div className="flex justify-between">
            <span>Language</span>
            <span>{language === "fa" ? "Persian" : "English"}</span>
          </div>
          <div className="flex justify-between">
            <span>Theme</span>
            <span>{theme === "dark" ? "Dark" : "Light"}</span>
          </div>
          <div className="flex justify-between">
            <span>Profile</span>
            <span>{activeProfileId || "Default"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
