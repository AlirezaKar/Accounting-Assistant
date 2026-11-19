import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useTranslation, Trans } from "react-i18next";
import { useEffect, useState } from "react";
import i18n from "./i18n";
import { useAppStore } from "./store/useAppStore";
import Sidebar from "./components/layout/Sidebar";
import Header from "./components/layout/Header";
import GoToTop from "./components/common/GoToTop";
import Dashboard from "./pages/Dashboard";
import Transactions from "./pages/Transactions";
import Calendar from "./pages/Calendar";
import Goals from "./pages/Goals";
import Settings from "./pages/Settings";
import Backup from "./pages/Backup";
import SMS from "./pages/SMS";

function App() {
  const { t } = useTranslation();
  const { language, theme, sidebarOpen, setSidebarOpen } = useAppStore();
  const location = useLocation();
  const [mounted, setMounted] = useState(false);

  // Apply theme and language on mount
  useEffect(() => {
    setMounted(true);
    document.documentElement.dir = language === "fa" ? "rtl" : "ltr";
    document.documentElement.lang = language;
    document.body.className = theme === "dark" ? "dark" : "light";
  }, [language, theme]);

  // Close sidebar on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, setSidebarOpen]);

  if (!mounted) return null;

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-bg-app text-text-primary transition-colors duration-300">
        {/* Top header: fixed on all screen sizes */}
        <Header />

        {/* Sidebar: overlay on mobile, persistent on desktop */}
        <Sidebar />

        {/* Main content area */}
        <main className="pt-16 pb-20 px-4 md:pl-64 md:pr-6 md:pt-20">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/sms" element={<SMS />} />
            <Route path="/goals" element={<Goals />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/backup" element={<Backup />} />
          </Routes>
        </main>

        <GoToTop />
      </div>
    </BrowserRouter>
  );
}

export default App;
