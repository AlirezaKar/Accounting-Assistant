import { useTranslation } from "react-i18next";
import { useAppStore } from "../../store/useAppStore";
import { Menu, Bell, User, Plus } from "lucide-react";

export default function Header() {
  const { t } = useTranslation();
  const { sidebarOpen, setSidebarOpen } = useAppStore();

  return (
    <header className="fixed top-0 right-0 left-0 z-40 h-16 bg-bg-app border-b border-border-color flex items-center justify-between px-4">
      <div className="flex items-center gap-3">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-2 hover:bg-white/10 rounded-lg text-text-secondary md:hidden"
          aria-label="Menu"
        >
          <Menu size={20} />
        </button>
        <h1 className="text-sm font-semibold text-text-primary hidden md:block">
          {t("app_title")}
        </h1>
      </div>

      <div className="flex items-center gap-2">
        <button className="p-2 hover:bg-white/10 rounded-lg text-text-secondary relative">
          <Bell size={20} />
          <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
        </button>
        <button className="p-2 hover:bg-white/10 rounded-lg text-text-secondary">
          <User size={20} />
        </button>
        <button className="bg-accent text-white p-2 rounded-lg hover:bg-blue-600 transition-colors">
          <Plus size={18} />
        </button>
      </div>
    </header>
  );
}