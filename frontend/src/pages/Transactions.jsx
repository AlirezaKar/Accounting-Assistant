import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../store/useAppStore";
import { transactionApi } from "../services/api";
import {
  Plus,
  Search,
  Filter,
  PlusCircle,
  Trash2,
  Edit3,
  Move,
  RefreshCw,
  Calendar,
} from "lucide-react";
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
  const [sortMode, setSortMode] = useState("date"); // "date" | "manual"
  const [draggedId, setDraggedId] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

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
  }, [txType, search, activeProfileId, sortMode]);

  const loadTransactions = async () => {
    try {
      setLoading(true);
      const res = await transactionApi.list({
        tx_type: txType === "all" ? undefined : txType,
        search: search || undefined,
        profile_id: activeProfileId,
        order_by_sort: sortMode === "manual",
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

  const handleResetOrder = async () => {
    setSortMode("date");
    await loadTransactions();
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

  // Drag and drop handlers
  const handleDragStart = (e, id) => {
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
    setDraggedId(id);
    setIsDragging(true);
    // Prevent page scroll during drag
    document.body.style.overflow = "hidden";
    // Create custom drag image: shadow copy with tilt + lower opacity
    const card = e.currentTarget.closest("[data-tx-id]");
    if (card) {
      const rect = card.getBoundingClientRect();
      const ghost = card.cloneNode(true);
      ghost.style.opacity = "0.55";
      ghost.style.transform = "rotate(3deg) scale(0.96)";
      ghost.style.position = "fixed";
      ghost.style.top = rect.top + "px";
      ghost.style.left = rect.left + "px";
      ghost.style.width = rect.width + "px";
      ghost.style.pointerEvents = "none";
      ghost.style.zIndex = "9999";
      ghost.style.boxShadow = "0 20px 40px -10px rgba(0, 0, 0, 0.4)";
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, rect.width / 2, rect.height / 2);
      // Browser captures the drag image immediately; remove the DOM node
      setTimeout(() => {
        if (document.body.contains(ghost)) {
          document.body.removeChild(ghost);
        }
      }, 0);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDragEnter = (e, targetId) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) return;
    // Move dragged item to target position in local state
    setTransactions((prev) => {
      const draggedIdx = prev.findIndex((t) => t.id === draggedId);
      const targetIdx = prev.findIndex((t) => t.id === targetId);
      if (draggedIdx === -1 || targetIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(draggedIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    document.body.style.overflow = "";
    const id = e.dataTransfer.getData("text/plain");
    setDraggedId(null);

    if (!id) return;

    // Persist new order to backend
    const orderedIds = filtered.map((tx) => tx.id);
    try {
      await transactionApi.reorder(orderedIds, activeProfileId || "");
    } catch (err) {
      console.error("Reorder error:", err);
      await loadTransactions();
    }
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setIsDragging(false);
    document.body.style.overflow = "";
  };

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

      {/* Sort buttons (below filter buttons) */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSortMode("date")}
          className={`px-4 py-2 rounded-lg text-sm transition-colors ${
            sortMode === "date"
              ? "bg-accent text-white"
              : "btn-ghost"
          }`}
        >
          <Calendar size={16} className="mr-1.5" /> {t("tx_sort_date")}
        </button>
        <button
          onClick={() => setSortMode("manual")}
          className={`px-4 py-2 rounded-lg text-sm transition-colors ${
            sortMode === "manual"
              ? "bg-accent text-white"
              : "btn-ghost"
          }`}
        >
          <Move size={16} className="mr-1.5" /> {t("tx_sort_manual")}
        </button>
        {sortMode === "manual" && (
          <button
            onClick={handleResetOrder}
            className="btn-ghost px-4 py-2 rounded-lg text-sm"
          >
            <RefreshCw size={16} className="mr-1.5" /> {t("btn_reset_order")}
          </button>
        )}
      </div>

      {/* Transaction List (Cards) */}
      <div
        className="bg-bg-card border border-border-color rounded-xl overflow-hidden"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="space-y-3 p-4">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-text-muted">
              {t("tx_list_empty")}
            </div>
          ) : (
            filtered.map((tx) => (
              <div
                key={tx.id}
                data-tx-id={tx.id}
                onDragStart={(e) => handleDragStart(e, tx.id)}
                onDragEnter={(e) => handleDragEnter(e, tx.id)}
                className={`tx-card flex items-center gap-4 p-4 rounded-lg border transition-all duration-200 cursor-default ${
                  draggedId === tx.id
                    ? "opacity-50 border-transparent shadow-lg"
                    : "border-border-color bg-white/5 hover:bg-white/10"
                }`}
              >
                {/* 6-dot drag handle (only drag source) */}
                <div
                  draggable="true"
                  onDragStart={(e) => handleDragStart(e, tx.id)}
                  className="drag-handle flex items-center gap-1 text-text-muted cursor-grab active:cursor-grabbing shrink-0"
                  title={t("tx_drag_handle") || "Drag to reorder"}
                >
                  <div className="w-1 h-1 bg-current rounded-full" />
                  <div className="w-1 h-1 bg-current rounded-full" />
                  <div className="w-1 h-1 bg-current rounded-full" />
                  <div className="w-1 h-1 bg-current rounded-full" />
                  <div className="w-1 h-1 bg-current rounded-full" />
                  <div className="w-1 h-1 bg-current rounded-full" />
                </div>

                {/* Card body - clickable for edit, scrolls page */}
                <div
                  className="flex flex-1 min-w-0 gap-4"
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
                >
                  <div className="text-text-muted text-xs text-right">
                    {tx.iso_date}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-text-primary text-sm font-medium truncate">
                        {tx.title}
                      </h3>
                      {tx.tx_type === "income" ? (
                        <span className="px-2 py-0.5 rounded text-xs bg-green-500/10 text-green-400">
                          {t("tx_type_income")}
                        </span>
                      ) : tx.tx_type === "micro" ? (
                        <span className="px-2 py-0.5 rounded text-xs bg-orange-500/10 text-orange-400">
                          {t("tx_type_micro")}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-xs bg-red-500/10 text-red-400">
                          {t("tx_type_expense")}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-text-secondary text-xs mt-1">
                      {tx.category && <span className="truncate">{tx.category}</span>}
                      {tx.account && <span className="truncate">• {tx.account}</span>}
                      {tx.merchant && <span className="truncate">• {tx.merchant}</span>}
                    </div>
                  </div>
                  <div className="text-right text-sm font-medium">
                    {tx.tx_type === "income" ? "+" : "-"}
                    {new Intl.NumberFormat("fa-IR").format(tx.amount_toman)}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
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
                    className="p-2 hover:bg-white/10 rounded text-text-secondary"
                    title={t("btn_edit")}
                  >
                    <Edit3 size={16} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(tx.id);
                    }}
                    className="p-2 hover:bg-white/10 rounded text-text-secondary"
                    title={t("btn_delete")}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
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
