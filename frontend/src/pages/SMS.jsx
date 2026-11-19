import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../store/useAppStore";
import { transactionApi } from "../services/api";
import {
  Plus,
  Search,
  Trash2,
  Edit3,
  Save,
  Play,
  Copy,
  Check,
  ArrowRight,
  FileText,
  PlusCircle,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { v4 as uuidv4 } from "uuid";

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

const formatSchema = z.object({
  name: z.string().min(1, "Name required"),
  pattern: z.string().min(1, "Pattern required"),
  description: z.string().optional(),
});

export default function SMS() {
  const { t } = useTranslation();
  const {
    transactions,
    setTransactions,
    addTransaction,
    activeProfileId,
    setLoading,
    smsFormats,
    addSmsFormat,
    updateSmsFormat,
    deleteSmsFormat,
  } = useAppStore();

  const [smsText, setSmsText] = useState("");
  const [parsed, setParsed] = useState(null);
  const [showFormatEditor, setShowFormatEditor] = useState(false);
  const [editingFormatId, setEditingFormatId] = useState(null);
  const [formatName, setFormatName] = useState("");
  const [formatPattern, setFormatPattern] = useState("");
  const [formatDescription, setFormatDescription] = useState("");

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

  const handleParseSms = async () => {
    if (!smsText.trim()) return;
    try {
      setLoading(true);
      // Simple parsing: extract amounts, dates, and keywords from SMS
      const normalized = smsText.replace(/[,\u066B\u066C]/g, ",");
      const amountMatch = normalized.match(/([0-9][0-9,]*)/);
      const amount = amountMatch
        ? Number(amountMatch[1].replace(/,/g, ""))
        : 0;

      const txTypeMatch = normalized.match(
        /( برداشت | واریز | وایز | withdrawal | deposit | income | expense )/i
      );
      const tx_type = txTypeMatch
        ? /( برداشت | withdrawal | expense )/i.test(txTypeMatch[0])
          ? "expense"
          : "income"
        : "expense";

      const dateMatch = normalized.match(/([0-9]{4})[./-]([0-9]{1,2})[./-]([0-9]{1,2})/);
      const iso_date = dateMatch ? dateMatch[0] : new Date().toISOString().split("T")[0];

      // Try to match against saved custom formats
      let matchedFormat = null;
      for (const fmt of smsFormats) {
        if (fmt.pattern && new RegExp(fmt.pattern, "i").test(normalized)) {
          matchedFormat = fmt;
          break;
        }
      }

      setParsed({
        tx_type,
        amount_toman: amount || 0,
        iso_date,
        jalali_date: "",
        title: "SMS Transaction",
        category: "",
        account: "",
        merchant: "",
        necessity: "essential",
        tags: "",
        notes: `Parsed via${matchedFormat ? ` format: ${matchedFormat.name}` : " default"}`,
        matchedFormat,
      });
    } catch (err) {
      console.error("SMS parse error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyParsed = () => {
    if (!parsed) return;
    reset({
      tx_type: parsed.tx_type,
      title: parsed.title,
      amount_toman: parsed.amount_toman,
      category: parsed.category || "groceries",
      account: parsed.account || "main_card",
      merchant: parsed.merchant,
      iso_date: parsed.iso_date,
      jalali_date: parsed.jalali_date,
      necessity: parsed.necessity,
      tags: parsed.tags,
      notes: parsed.notes,
    });
    setParsed(null);
    setSmsText("");
    setOpen(true);
  };

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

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
      setParsed(null);
    } catch (err) {
      console.error("Save transaction error:", err);
    }
  };

  const handleDeleteTx = async (id) => {
    if (!window.confirm(t("tx_reset_confirm"))) return;
    try {
      await transactionApi.delete(id);
      await loadTransactions();
    } catch (err) {
      console.error("Delete error:", err);
    }
  };

  const handleSaveFormat = (e) => {
    e.preventDefault();
    try {
      formatSchema.parse({ name: formatName, pattern: formatPattern });
      const format = {
        id: editingFormatId || uuidv4(),
        name: formatName,
        pattern: formatPattern,
        description: formatDescription || "",
        isCustom: true,
      };
      if (editingFormatId) {
        updateSmsFormat(editingFormatId, format);
      } else {
        addSmsFormat(format);
      }
      setShowFormatEditor(false);
      setEditingFormatId(null);
      setFormatName("");
      setFormatPattern("");
      setFormatDescription("");
    } catch (err) {
      console.error("Invalid format:", err);
    }
  };

  const handleEditFormat = (fmt) => {
    setEditingFormatId(fmt.id);
    setFormatName(fmt.name);
    setFormatPattern(fmt.pattern);
    setFormatDescription(fmt.description);
    setShowFormatEditor(true);
  };

  const handleDeleteFormat = (id) => {
    if (!window.confirm("Delete this SMS format?")) return;
    deleteSmsFormat(id);
  };

  const defaultFormats = smsFormats.filter((f) => !f.isCustom);
  const customFormats = smsFormats.filter((f) => f.isCustom);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-text-primary">{t("nav_backup")}</h2>
          <p className="text-text-muted text-sm">
            Quick transaction creation from SMS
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

      {/* SMS Input Section */}
      <div className="bg-bg-card border border-border-color rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium text-text-primary">{t("sms_input")}</h3>
          <button
            onClick={handleParseSms}
            disabled={!smsText.trim()}
            className="btn-ghost px-3 py-1.5 rounded text-sm"
          >
            <Play size={16} className="mr-1.5" /> {t("btn_parse")}
          </button>
        </div>
        <textarea
          value={smsText}
          onChange={(e) => setSmsText(e.target.value)}
          placeholder={t("sms_placeholder")}
          rows={4}
          className="input w-full mb-3 font-mono text-sm"
        />
        {parsed && (
          <div className="bg-green-500/5 border border-green-500/20 rounded-lg p-3 mb-3">
            <div className="flex items-center gap-2 mb-2">
              <Check size={14} className="text-green-500" />
              <span className="text-sm text-green-700 font-medium">
                {t("sms_parsed")}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-text-secondary">
              <div>
                <span className="font-medium text-text-primary">Type:</span>{" "}
                {parsed.tx_type}
              </div>
              <div>
                <span className="font-medium text-text-primary">Amount:</span>{" "}
                {new Intl.NumberFormat("fa-IR").format(parsed.amount_toman)}
              </div>
              <div>
                <span className="font-medium text-text-primary">Date:</span>{" "}
                {parsed.iso_date}
              </div>
              <div>
                <span className="font-medium text-text-primary">Title:</span>{" "}
                {parsed.title}
              </div>
            </div>
            <button
              onClick={handleApplyParsed}
              className="mt-3 btn-primary px-4 py-2 rounded text-sm"
            >
              <ArrowRight size={16} className="mr-1.5" /> {t("sms_create_tx")}
            </button>
          </div>
        )}
      </div>

      {/* SMS Format Management Section */}
      <div className="bg-bg-card border border-border-color rounded-xl p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium text-text-primary">{t("sms_formats")}</h3>
          {/* Small button to add new format - not prominent like main form buttons */}
          <button
            onClick={() => {
              setEditingFormatId(null);
              setFormatName("");
              setFormatPattern("");
              setFormatDescription("");
              setShowFormatEditor(true);
            }}
            className="text-xs text-text-secondary hover:text-text-primary underline underline-offset-2 px-2 py-1"
          >
            <Plus size={14} className="mr-1" /> {t("sms_add_format")}
          </button>
        </div>

        {/* Default formats (read-only info) */}
        {defaultFormats.length > 0 && (
          <div className="mb-4">
            <p className="text-xs text-text-muted mb-2">{t("sms_default_formats")}</p>
            <div className="space-y-1">
              {defaultFormats.map((fmt) => (
                <div
                  key={fmt.id}
                  className="flex items-center justify-between px-3 py-2 bg-white/5 rounded text-xs"
                >
                  <span className="text-text-secondary">{fmt.name}</span>
                  <span className="text-text-muted truncate max-w-xs">
                    "{fmt.pattern}"
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Custom formats (with edit/delete) */}
        {customFormats.length > 0 && (
          <div className="mb-4">
            <p className="text-xs text-text-muted mb-2">{t("sms_custom_formats")}</p>
            <div className="space-y-1">
              {customFormats.map((fmt) => (
                <div
                  key={fmt.id}
                  className="flex items-center justify-between px-3 py-2 bg-white/5 rounded border border-border-color/50"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-text-primary text-xs truncate max-w-[120px]">
                      {fmt.name}
                    </span>
                    {fmt.description && (
                      <span className="text-text-muted text-xs truncate max-w-[150px]">
                        — {fmt.description}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => handleEditFormat(fmt)}
                      className="p-1 hover:bg-white/10 rounded text-text-secondary"
                      title={t("btn_edit")}
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      onClick={() => handleDeleteFormat(fmt.id)}
                      className="p-1 hover:bg-white/10 rounded text-text-secondary"
                      title={t("btn_delete")}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {customFormats.length === 0 && (
          <div className="text-center py-4 text-text-muted text-sm">
            {t("sms_no_custom_formats")}
          </div>
        )}
      </div>

      {/* Format Editor (small inline editor, not a modal) */}
      {showFormatEditor && (
        <div className="bg-bg-card border border-border-color rounded-xl p-4">
          <h4 className="font-medium text-text-primary mb-3">
            {editingFormatId ? t("sms_edit_format") : t("sms_add_format")}
          </h4>
          <form onSubmit={handleSaveFormat} className="space-y-3">
            <div className="space-y-1">
              <label className="label text-xs">{t("sms_format_name")}</label>
              <input
                value={formatName}
                onChange={(e) => setFormatName(e.target.value)}
                className="input w-full text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="label text-xs">{t("sms_format_pattern")}</label>
              <input
                value={formatPattern}
                onChange={(e) => setFormatPattern(e.target.value)}
                placeholder="e.g. {amount} {currency} {date}"
                className="input w-full text-sm font-mono"
              />
              <p className="text-[10px] text-text-muted">
                {t("sms_pattern_hint")}
              </p>
            </div>
            <div className="space-y-1">
              <label className="label text-xs">{t("sms_format_desc")}</label>
              <input
                value={formatDescription}
                onChange={(e) => setFormatDescription(e.target.value)}
                className="input w-full text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="btn-primary px-4 py-2 rounded text-sm"
              >
                <Save size={16} className="mr-1.5" /> {t("btn_save")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFormatEditor(false);
                  setEditingFormatId(null);
                  setFormatName("");
                  setFormatPattern("");
                  setFormatDescription("");
                }}
                className="btn-ghost px-4 py-2 rounded text-sm"
              >
                {t("btn_cancel")}
              </button>
            </div>
          </form>
        </div>
      )}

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
