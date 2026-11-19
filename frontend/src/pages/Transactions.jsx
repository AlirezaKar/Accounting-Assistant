import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../store/useAppStore";
import { transactionApi, cmsApi } from "../services/api";
import { Plus, Search, Filter, PlusCircle, Trash2, Edit3 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

const txSchema = z.object({
  tx_type: z.string(),
  title: z.string().min(1, "Title required"),
  amount_toman: z.coerce.number().positive(),
  category: z.string().min(1),
  account: z.string(),
  merchant: z.string().optional(),
  iso_date: z.string().min(1),
  jalali_date: z.string().min(1),
  necessity: z.string(),
  tags: z.string().optional(),
  notes: z.string().optional(),
});

export default function Transactions() {
  const { t } = useTranslation();
  const {
    transactions,
    setTransactions,
    addTransaction,
    updateTransaction,
    removeTransaction,
    activeProfileId,
    setLoading,
  } = useAppStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [txType, setTxType] = useState("all");
  const [search, setSearch] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(txSchema),
    defaultValues: {
      tx_type: "expense",
      title: "",
      amount_toman: "",
      category: "groceries",
      account: "main_card",
      merchant: "",
      iso_date: new Date().toISOString().split("T")[0],
      jalali_date: "",
      necessity: "essential",
      tags: "",
      notes: "",
    },
  });

  useEffect(() => {
    loadTransactions();
  }, [txType, search, activeProfileId]);

  const loadTransactions = async () => {
    try {
      setLoading(true);
      const res = await transactionApi.list({
        tx_type: txType === "all" ? undefined : txType,
        search: search || undefined,
        profile_id: activeProfileId,
      });
      setTransactions(res.data);
    } catch (err) {
      console.error("Load transactions error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitTx = async (data) => {
    try {
      const profileId = activeProfileId || "";
      if (editing) {
        await transactionApi.update(editing.id, { ...data, profile_id: profileId });
        setEditing(null);
      } else {
        const res = await transactionApi.create({ ...data, profile_id: profileId });
        addTransaction(res.data);
      }
      reset();
      setOpen(false);
      await loadTransactions();
    } catch (err) {
      console.error("Save transaction error:", err);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t("tx_reset_confirm"))) return;
    try {
      await transactionApi.delete(id);
      removeTransaction(id);
      await loadTransactions();
    } catch (err) {
      console.error("Delete error:", err);
    }
  };

  const filtered = transactions.filter((tx) => {
    const matchSearch =
      tx.title.toLowerCase().includes(search.toLowerCase()) ||
      tx.merchant.toLowerCase().includes(search.toLowerCase());
    const matchType =
      txType === "all" ||
      (txType === "expense" && (tx.tx_type === "expense" || tx.tx_type === "micro")) ||
      tx.tx_type === txType;
    return matchSearch && matchType;
  });

  const totalIncome = filtered
    .filter((t) => t.tx_type === "income")
    .reduce((s, t) => s + t.amount_toman, 0);
  const totalExpense = filtered
    .filter((t) => t.tx_type !== "income")
    .reduce((s, t) => s + t.amount_toman, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-text-primary">{t("nav_transactions")}</h2>
          <p className="text-text-muted text-sm">
            Income: {new Intl.NumberFormat("fa-IR").format(totalIncome)} | Expense: {new Intl.NumberFormat("fa-IR").format(totalExpense)}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => { setEditing(null); reset(); setOpen(true); }}
            className="btn-primary flex items-center gap-2"
          >
            <PlusCircle size={18} /> {t("btn_add")}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-bg-card border border-border-color rounded-xl p-4 flex flex-col md:flex-row gap-4 items-end">
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-3 h-4 w-4 text-text-muted" />
          <input
            type="text"
            placeholder={t("tx_search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-9"
          />
        </div>
        <div className="flex gap-2">
          {["all", "income", "expense", "micro"].map((type) => (
            <button
              key={type}
              onClick={() => setTxType(type)}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${
                txType === type
                  ? "bg-accent text-white"
                  : "bg-white/5 border border-border-color text-text-secondary hover:bg-white/10"
              }`}
            >
              {t(`tx_type_${type}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Transaction List */}
      <div className="bg-bg-card border border-border-color rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-white/5 border-b border-border-color">
                <th className="px-4 py-3 text-xs font-medium text-text-muted">{t("tx_date")}</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted">{t("tx_title")}</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted">{t("tx_category")}</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted">{t("tx_account")}</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted">{t("tx_merchant")}</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted text-right">{t("tx_amount")}</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-color/50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-text-muted">
                    {t("tx_list_empty")}
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/5 transition-colors">
                    <td className="px-4 py-3 text-text-secondary text-sm">{tx.iso_date}</td>
                    <td className="px-4 py-3 text-text-primary text-sm">{tx.title}</td>
                    <td className="px-4 py-3 text-text-secondary text-sm">{tx.category}</td>
                    <td className="px-4 py-3 text-text-secondary text-sm">{tx.account}</td>
                    <td className="px-4 py-3 text-text-secondary text-sm">{tx.merchant || "-"}</td>
                    <td className="px-4 py-3 text-right text-sm font-medium">
                      {tx.tx_type === "income" ? "+" : "-"}
                      {new Intl.NumberFormat("fa-IR").format(tx.amount_toman)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          reset({
                            tx_type: tx.tx_type,
                            title: tx.title,
                            amount_toman: tx.amount_toman,
                            category: tx.category,
                            account: tx.account,
                            merchant: tx.merchant,
                            iso_date: tx.iso_date,
                            jalali_date: tx.jalali_date,
                            necessity: tx.necessity,
                            tags: tx.tags,
                            notes: tx.notes,
                          });
                          setEditing(tx);
                          setOpen(true);
                        }}
                        className="p-1.5 hover:bg-white/10 rounded text-text-secondary"
                        title={t("btn_edit")}
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(tx.id)}
                        className="p-1.5 hover:bg-white/10 rounded text-text-secondary"
                        title={t("btn_delete")}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction Form Modal */}
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none transition-opacity duration-300"
        }`}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
        <div className="bg-bg-card border border-border-color rounded-xl p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto relative z-10">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-text-primary">
              {editing ? t("btn_edit") : t("btn_add")} {t("nav_transactions")}
            </h3>
            <button
              onClick={() => { setOpen(false); setEditing(null); reset(); }}
              className="p-2 hover:bg-white/10 rounded-lg text-text-secondary"
            >
              ✕
            </button>
          </div>
          <form onSubmit={handleSubmitTx} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="label">{t("tx_type_income")}/{t("tx_type_expense")}</label>
                <select
                  {...register("tx_type")}
                  className="input"
                >
                  <option value="income">{t("tx_type_income")}</option>
                  <option value="expense">{t("tx_type_expense")}</option>
                  <option value="micro">{t("tx_type_micro")}</option>
                </select>
                {errors.tx_type && <span className="text-xs text-red-500">{errors.tx_type.message}</span>}
              </div>
              <div className="space-y-2">
                <label className="label">{t("tx_amount")}</label>
                <input
                  type="number"
                  {...register("amount_toman")}
                  className="input"
                />
                {errors.amount_toman && <span className="text-xs text-red-500">{errors.amount_toman.message}</span>}
              </div>
            </div>
            <div className="space-y-2">
              <label className="label">{t("tx_title")}</label>
              <input {...register("title")} className="input" />
              {errors.title && <span className="text-xs text-red-500">{errors.title.message}</span>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="label">{t("tx_category")}</label>
                <input {...register("category")} className="input" />
                {errors.category && <span className="text-xs text-red-500">{errors.category.message}</span>}
              </div>
              <div className="space-y-2">
                <label className="label">{t("tx_account")}</label>
                <input {...register("account")} className="input" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="label">{t("tx_merchant")}</label>
              <input {...register("merchant")} className="input" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="label">{t("tx_date")}</label>
                <input type="date" {...register("iso_date")} className="input" />
                {errors.iso_date && <span className="text-xs text-red-500">{errors.iso_date.message}</span>}
              </div>
              <div className="space-y-2">
                <label className="label">{t("tx_necessity")}</label>
                <select {...register("necessity")} className="input">
                  <option value="essential">{t("tx_necessity_essential")}</option>
                  <option value="savings">{t("tx_necessity_savings")}</option>
                  <option value="optional">{t("tx_necessity_optional")}</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="label">{t("tx_tags")}</label>
              <input {...register("tags")} className="input" placeholder="tag1, tag2" />
            </div>
            <div className="space-y-2">
              <label className="label">{t("tx_notes")}</label>
              <textarea {...register("notes")} rows={3} className="input" />
            </div>
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => { setOpen(false); setEditing(null); reset(); }}
                className="btn-ghost flex-1"
              >
                {t("btn_cancel")}
              </button>
              <button
                type="submit"
                className="btn-primary flex-1"
              >
                {t("btn_save")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}