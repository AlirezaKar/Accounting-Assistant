import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../store/useAppStore";
import { Plus, Target, Trash2, Edit3 } from "lucide-react";

export default function Goals() {
  const { t } = useTranslation();
  const {
    goals,
    setGoals,
    addGoal,
    removeGoal,
    setLoading,
    dbReady,
  } = useAppStore();
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    target_toman: "",
    icon: "\uD83D\uDD10",
    deadline: "",
    notes: "",
  });

  // Goals are loaded from IndexedDB via the store (initDB in main.jsx)
  useEffect(() => {
    setLoading(false);
  }, [dbReady, setLoading]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const goal = {
        id: crypto.randomUUID(),
        title: formData.title,
        target_toman: parseFloat(formData.target_toman) || 0,
        icon: formData.icon,
        deadline: formData.deadline,
        notes: formData.notes,
        entries: [],
        profile_id: "",
      };
      await addGoal(goal);
      setOpen(false);
      setFormData({ title: "", target_toman: "", icon: "\uD83D\uDD10", deadline: "", notes: "" });
    } catch (err) {
      console.error("Save goal error:", err);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this goal?")) return;
    try {
      await removeGoal(id);
    } catch (err) {
      console.error("Delete goal error:", err);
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
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-text-primary">{t("nav_goals")}</h2>
          <p className="text-text-muted text-sm">Savings goals and projects</p>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="btn-primary flex items-center gap-2"
        >
          <Plus size={18} /> {t("btn_add")}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {goals.length === 0 ? (
          <div className="col-span-full bg-bg-card border border-border-color rounded-xl p-12 text-center text-text-muted">
            No goals yet. Add your first savings goal.
          </div>
        ) : (
          goals.map((goal) => {
            const saved = (goal.entries || []).reduce((sum, e) => sum + e.amount_toman, 0);
            const progress = Math.min((saved / goal.target_toman) * 100, 100);
            return (
              <div key={goal.id} className="bg-bg-card border border-border-color rounded-xl p-4 flex flex-col">
                <div className="flex justify-between items-start mb-3">
                  <h3 className="font-medium text-text-primary">{goal.title}</h3>
                  <span className="text-xs bg-accent/10 text-accent px-2 py-1 rounded">{Math.round(progress)}%</span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-2 mb-3">
                  <div className="bg-accent h-2 rounded-full transition-all duration-500" style={{ width: progress + "%" }} />
                </div>
                <div className="flex justify-between text-xs text-text-muted mb-3">
                  <span>{new Intl.NumberFormat("fa-IR").format(saved)}</span>
                  <span>{new Intl.NumberFormat("fa-IR").format(goal.target_toman)}</span>
                </div>
                <div className="flex gap-2 mt-auto">
                  <button
                    onClick={() => handleDelete(goal.id)}
                    className="flex-1 btn-ghost text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 size={16} /> {t("btn_delete")}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className={`fixed inset-0 z-50 flex items-center justify-center ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none transition-opacity"}`}>
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
        <div className="bg-bg-card border border-border-color rounded-xl p-6 w-full max-w-md mx-4 relative z-10">
          <h3 className="text-lg font-bold text-text-primary mb-6">Add Goal</h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <label className="label">{t("goal_title")}</label>
              <input
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="input"
                placeholder="e.g. Laptop Fund"
              />
            </div>
            <div className="space-y-2">
              <label className="label">{t("goal_target")}</label>
              <input
                type="number"
                value={formData.target_toman}
                onChange={(e) => setFormData({ ...formData, target_toman: e.target.value })}
                className="input"
                placeholder="65000000"
              />
            </div>
            <div className="space-y-2">
              <label className="label">{t("goal_deadline")}</label>
              <input
                type="date"
                value={formData.deadline}
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                className="input"
              />
            </div>
            <div className="space-y-2">
              <label className="label">Icon</label>
              <input
                value={formData.icon}
                onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                className="input"
                placeholder="\uD83D\uDD10"
              />
            </div>
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn-ghost flex-1"
              >
                {t("btn_cancel")}
              </button>
              <button type="submit" className="btn-primary flex-1">
                {t("btn_save")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
