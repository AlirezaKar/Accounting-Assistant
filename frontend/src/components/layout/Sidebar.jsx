import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../../store/useAppStore";
import {
  LayoutDashboard,
  FileText,
  List,
  Calendar,
  Target,
  Settings,
  Save,
  LogOut,
  Sun,
  Moon,
  Globe,
  ChevronLeft,
} from "lucide-react";

const navItems = [
  { path: "/dashboard", icon: LayoutDashboard, label: "nav_dashboard" },
  { path: "/transactions", icon: List, label: "nav_transactions" },
  { path: "/calendar", icon: Calendar, label: "nav_calendar" },
  { path: "/sms", icon: FileText, label: "nav_sms" },
  { path: "/goals", icon: Target, label: "nav_goals" },
  { path: "/settings", icon: Settings, label: "nav_settings" },
  { path: "/backup", icon: Save, label: "nav_backup" },
];

export default function Sidebar() {
  const { t } = useTranslation();
  const { sidebarOpen, setSidebarOpen, theme, setLanguage, language } = useAppStore();
  const navigate = useNavigate();

  const isDark = theme === "dark";

  return (
    <>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-bg-card border-r border-border-color transition-transform duration-300 transform ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } md:relative md:top-16 md:h-auto md:inset-y-auto md:translate-x-0 md:w-64`}
      >
        <div className="flex items-center justify-between p-4 border-b border-border-color">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-xs">A</span>
            </div>
            <span className="font-bold text-text-primary text-sm hidden md:block">
              {t("app_title")}
            </span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-2 hover:bg-white/10 rounded-lg text-text-secondary"
            aria-label="Close sidebar"
          >
            <ChevronLeft size={20} />
          </button>
        </div>

        <nav className="p-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                onClick={() => {
                  navigate(item.path);
                  setSidebarOpen(false);
                }}
                className={`flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm transition-colors ${
                  window.location.pathname === item.path
                    ? "bg-accent text-white"
                    : "text-text-secondary hover:bg-white/10 hover:text-text-primary"
                }`}
              >
                <Icon size={18} />
                <span>{t(item.label)}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-border-color mt-4">
          <div className="flex items-center gap-3 mb-4">
            <button
              onClick={() => setLanguage(language === "fa" ? "en" : "fa")}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm bg-white/5 border border-border-color"
            >
              <Globe size={16} />
              <span>{language === "fa" ? t("lang_en") : t("lang_fa")}</span>
            </button>
            <button
              onClick={() => setLanguage(isDark ? "light" : "dark")}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm bg-white/5 border border-border-color"
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
              <span>{isDark ? t("theme_light") : t("theme_dark")}</span>
            </button>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => navigate("/backup")}
              className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-white/10 hover:text-text-primary transition-colors"
            >
              <Save size={16} />
              <span>{t("nav_backup")}</span>
            </button>
            <button
              onClick={() => navigate("/exit")}
              className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-white/10 hover:text-text-primary transition-colors"
            >
              <LogOut size={16} />
              <span>{t("nav_exit")}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile hamburger button */}
      <button
        className="md:hidden fixed left-4 top-4 z-50 p-2 bg-accent text-white rounded-lg shadow-lg"
        onClick={() => setSidebarOpen(true)}
        aria-label="Open menu"
      >
        <div className="flex flex-col gap-1.5">
          <div className="w-5 h-0.5 bg-white" />
          <div className="w-5 h-0.5 bg-white" />
          <div className="w-5 h-0.5 bg-white" />
        </div>
      </button>
    </>
  );
}