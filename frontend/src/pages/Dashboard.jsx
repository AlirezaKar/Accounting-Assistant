import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../store/useAppStore";
import { currencyApi } from "../services/api";
import {
  Plus,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Calendar,
  PieChart,
} from "lucide-react";

export default function Dashboard() {
  const { t } = useTranslation();
  const {
    transactions,
    goals,
    getSummary,
    setLoading,
    dbReady,
  } = useAppStore();
  const [summary, setSummary] = useState(null);
  const [loading, setLoadingState] = useState(true);

  useEffect(() => {
    if (dbReady) {
      setSummary(getSummary());
      setLoadingState(false);
      setLoading(false);
    }
  }, [dbReady, setLoading, setSummary]);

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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-2 animate-pulse">
          <div className="w-12 h-12 bg-accent rounded-full" />
          <p className="text-text-muted text-sm">{t("loading")}</p>
        </div>
      </div>
    );
  }

  const s = summary || { totalIncome: 0, totalExpense: 0, netBalance: 0, txCount: 0 };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-text-primary">{t("nav_dashboard")}</h2>
          <p className="text-text-muted text-sm">{t("app_subtitle")}</p>
        </div>
        <button className="btn-primary">
          <Plus size={18} /> {t("btn_add")}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
        <KPICard
          title={t("tx_type_income")}
          value={new Intl.NumberFormat("fa-IR").format(s.totalIncome)}
          change="+12%"
          icon={TrendingUp}
          color="bg-green-500/10 text-green-400"
        />
        <KPICard
          title={t("tx_type_expense")}
          value={new Intl.NumberFormat("fa-IR").format(s.totalExpense)}
          change="-5%"
          icon={TrendingDown}
          color="bg-red-500/10 text-red-400"
        />
        <KPICard
          title="Net Balance"
          value={new Intl.NumberFormat("fa-IR").format(Math.abs(s.netBalance))}
          change={s.netBalance >= 0 ? "+8%" : "-3%"}
          icon={CreditCard}
          color="bg-blue-500/10 text-blue-400"
        />
        <KPICard
          title="Transactions"
          value={s.txCount}
          change="24 this week"
          icon={Calendar}
          color="bg-purple-500/10 text-purple-400"
        />
      </div>

      {/* Recent Transactions */}
      <div className="bg-bg-card border border-border-color rounded-xl">
        <div className="p-4 border-b border-border-color flex justify-between items-center">
          <h3 className="font-medium text-text-primary">{t("tx_list_empty")}</h3>
          <a href="/transactions" className="text-sm text-accent hover:underline">
            {t("tx_list_empty")} →
          </a>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th>{t("tx_date")}</th>
                <th>{t("tx_title")}</th>
                <th className="text-right">{t("tx_category")}</th>
                <th className="text-right">{t("tx_amount")}</th>
              </tr>
            </thead>
            <tbody>
              {transactions.slice(0, 5).map((tx) => (
                <tr key={tx.id} className="border-b border-border-color/50 last:border-0">
                  <td className="py-3 text-text-secondary text-sm">{tx.iso_date}</td>
                  <td className="py-3 text-text-primary text-sm">{tx.title}</td>
                  <td className="py-3 text-text-secondary text-sm text-right">{tx.category}</td>
                  <td className="py-3 text-right text-sm font-medium">
                    {new Intl.NumberFormat("fa-IR").format(tx.amount_toman)}
                  </td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan="4" className="py-8 text-center text-text-muted">
                    {t("tx_list_empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Goals Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-bg-card border border-border-color rounded-xl p-4">
          <h3 className="font-medium text-text-primary mb-4">{t("goal_entries")}</h3>
          <div className="space-y-3">
            {goals.slice(0, 2).map((goal, i) => (
              <div key={i} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-text-secondary">{goal.title}</span>
                  <span className="text-text-primary font-medium">
                    {goal.progress}%
                  </span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-2">
                  <div
                    className="bg-accent h-2 rounded-full transition-all duration-500"
                    style={{ width: `${goal.progress}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-text-muted">
                  <span>{new Intl.NumberFormat("fa-IR").format(goal.saved)}</span>
                  <span>{new Intl.NumberFormat("fa-IR").format(goal.target)}</span>
                </div>
              </div>
            ))}
            {goals.length === 0 && (
              <div className="py-4 text-center text-text-muted text-sm">
                {t("tx_list_empty")}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KPICard({ title, value, change, icon: Icon, color }) {
  return (
    <div className="bg-bg-card border border-border-color rounded-xl p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color}`}>
          <Icon size={18} />
        </div>
        <span className="text-xs text-text-muted">{change}</span>
      </div>
      <p className="text-text-primary text-2xl font-bold">{value}</p>
      <p className="text-xs text-text-secondary mt-1">{title}</p>
    </div>
  );
}
