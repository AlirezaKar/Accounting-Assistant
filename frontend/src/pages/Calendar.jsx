import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../store/useAppStore";
import { transactionApi } from "../services/api";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Minimize2,
} from "lucide-react";

const GREGORIAN_WEEKDAYS_EN = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
const JALALI_WEEKDAYS_FA = ["\u0634\u0646\u0628\u0647", "\u06cc\u06a9\u0634\u0646\u0628\u0647", "\u062f\u0648\u0634\u0646\u0628\u0647", "\u0633\u0647\u200c\u0634\u0646\u0628\u0647", "\u0686\u0647\u0627\u0631\u0634\u0646\u0628\u0647", "\u067e\u0646\u0634\u0646\u0628\u0647", "\u062c\u0645\u0639\u0647"];

const JALALI_MONTHS_FA = [
  "", "\u0641\u0631\u0648\u0631\u062f\u06cc\u0646", "\u0627\u0631\u062f\u06cc\u0628\u0647\u0634\u062a", "\u062e\u0631\u062f\u0627\u062f", "\u062a\u06cc\u0631", "\u0645\u0631\u062f\u0627\u062f", "\u0634\u0647\u0631\u06cc\u0648\u0631",
  "\u0645\u0647\u0631", "\u0622\u0628\u0627\u0646", "\u0622\u0630\u0631", "\u062f\u06cc", "\u0628\u0647\u0645\u0646", "\u0627\u0633\u0641\u0646\u062f",
];
const JALALI_MONTHS_EN = [
  "", "Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar",
  "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand",
];

function getModeClass(mode, active) {
  const base = "px-3 py-1.5 rounded-md text-xs font-medium transition-colors";
  if (mode === active) {
    return base + " bg-accent text-white";
  }
  return base + " text-text-secondary hover:bg-white/10 hover:text-text-primary";
}

export default function Calendar() {
  const { t } = useTranslation();
  const { language, transactions, activeProfileId, setLoading } = useAppStore();
  const [view, setView] = useState("month");
  const [mode, setMode] = useState("detailed");
  const [cursor, setCursor] = useState(new Date());
  const [monthTransactions, setMonthTransactions] = useState({});

  useEffect(() => {
    loadMonthData();
  }, [cursor, activeProfileId, view, mode]);

  const loadMonthData = async () => {
    try {
      setLoading(true);
      const y = cursor.getFullYear();
      const m = cursor.getMonth();
      const start = new Date(y, m, 1).toISOString().split("T")[0];
      const end = new Date(y, m + 1, 0).toISOString().split("T")[0];

      const res = await transactionApi.list({
        profile_id: activeProfileId,
        limit: 1000,
      });
      const txs = res.data.filter(
        (tx) => tx.iso_date >= start && tx.iso_date <= end
      );

      const byDate = {};
      txs.forEach((tx) => {
        if (!byDate[tx.iso_date]) byDate[tx.iso_date] = [];
        byDate[tx.iso_date].push(tx);
      });
      setMonthTransactions(byDate);
    } catch (err) {
      console.error("Load calendar error:", err);
    } finally {
      setLoading(false);
    }
  };

  const y = cursor.getFullYear();
  const m = cursor.getMonth();
  const firstDay = new Date(y, m, 1);
  const lastDay = new Date(y, m + 1, 0);
  const daysInMonth = lastDay.getDate();
  const startOffset = (firstDay.getDay() + 1) % 7;
  const today = new Date().toISOString().split("T")[0];

  const [jy, jm] = gregorianToJalali(y, m + 1, 1);
  const monthName =
    language === "fa" ? JALALI_MONTHS_FA[jm] : JALALI_MONTHS_EN[jm];
  const weekdays =
    language === "fa" ? JALALI_WEEKDAYS_FA : GREGORIAN_WEEKDAYS_EN;

  const isGridMode = mode === "grid";

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-text-primary">
            {monthName} {jy}
          </h2>
          <p className="text-text-muted text-sm">
            {language === "fa" ? "\u062a\u0642\u0648\u06cc\u0645 \u062a\u0631\u0627\u0643\u062a\u0634-\u0647\u0627" : "Transaction Calendar"}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              const d = new Date(cursor);
              d.setMonth(d.getMonth() - 1);
              setCursor(d);
            }}
            className="btn-ghost"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            onClick={() => {
              const d = new Date(cursor);
              d.setMonth(d.getMonth() + 1);
              setCursor(d);
            }}
            className="btn-ghost"
          >
            <ChevronRight size={18} />
          </button>
          <button
            onClick={() => setView(view === "month" ? "grid" : "month")}
            className="btn-ghost"
          >
            {view === "month" ? <Maximize2 size={18} /> : <Minimize2 size={18} />}
          </button>
        </div>
      </div>

      {view === "month" && (
        <div className="bg-bg-card border border-border-color rounded-xl p-2 flex gap-1">
          {["compact", "list", "detailed", "grid"].map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={getModeClass(m, mode)}
            >
              {t(`cal_${m}`)}
            </button>
          ))}
        </div>
      )}

      {view === "month" ? (
        <>
          <div className="grid grid-cols-7 text-center">
            {weekdays.map((wd, i) => (
              <div key={i} className="px-2 py-2 text-xs font-medium text-text-muted">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0">
            {[...Array(startOffset)].map((_, i) => (
              <div key={`empty-${i}`} className="h-[96px]" />
            ))}

            {[...Array(daysInMonth)].map((_, i) => {
              const day = i + 1;
              const date = new Date(y, m, day);
              const iso = date.toISOString().split("T")[0];
              const [jd] = gregorianToJalali(y, m + 1, day);
              const dayTx = monthTransactions[iso] || [];
              const isToday = iso === today;

              return (
                <div
                  key={day}
                  className={`h-[96px] border border-border-color rounded-lg p-2 flex flex-col gap-1 ${isToday ? "border-accent bg-accent/10" : ""}`}
                >
                  <div className="flex justify-between items-start">
                    <span className="text-xs font-nazanin font-medium">
                      {language === "fa" ? jd.toLocaleString("fa-IR") : jd}
                    </span>
                    {isToday && <Clock size={12} className="text-accent" />}
                  </div>
                  <div className="flex flex-col gap-0.5 max-h-[60px] overflow-hidden">
                    {dayTx.slice(0, 4).map((tx) => (
                      <div
                        key={tx.id}
                        className={`flex items-center gap-1.5 text-[10px] truncate ${tx.tx_type === "income" ? "text-green-400" : "text-text-secondary"}`}
                      >
                        <div
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            backgroundColor:
                              tx.tx_color || (tx.tx_type === "income" ? "#10b981" : "#94a3b8"),
                          }}
                        />
                        <span title={tx.title}>{tx.title}</span>
                      </div>
                    ))}
                    {dayTx.length > 4 && (
                      <div className="text-[9px] text-text-muted italic">
                        +{dayTx.length - 4} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="bg-bg-card border border-border-color rounded-xl p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {[...Array(daysInMonth)].map((_, i) => {
              const day = i + 1;
              const date = new Date(y, m, day);
              const iso = date.toISOString().split("T")[0];
              const [jd] = gregorianToJalali(y, m + 1, day);
              const dayTx = monthTransactions[iso] || [];
              const isToday = iso === today;

              return (
                <button
                  key={day}
                  className={`border rounded-lg p-3 flex flex-col gap-2 transition-colors ${isToday ? "border-accent bg-accent/10" : "border-border-color hover:border-accent hover:bg-white/5"}`}
                  onClick={() => {}}
                >
                  <div className="text-center">
                    <span className={`text-lg font-nazanin font-medium ${isToday ? "text-accent" : "text-text-primary"}`}>
                      {language === "fa" ? jd.toLocaleString("fa-IR") : jd}
                    </span>
                    {isToday && <span className="text-[10px] text-accent">am</span>}
                  </div>
                  <div className="flex flex-col gap-1">
                    {dayTx.slice(0, 6).map((tx) => (
                      <div
                        key={tx.id}
                        className={`flex items-center gap-2 text-[10px] truncate ${tx.tx_type === "income" ? "text-green-400" : "text-text-secondary"}`}
                      >
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: "#94a3b8" }} />
                        <span title={tx.title}>{tx.title}</span>
                      </div>
                    ))}
                    {dayTx.length > 6 && (
                      <div className="text-[9px] text-text-muted italic">
                        +{dayTx.length - 6} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function gregorianToJalali(gy, gm, gd) {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let gy2 = gy > 1600 ? gy - 1600 : gy - 979;
  let g_day_no = 365 * gy2 + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
  let j_day_no = g_day_no - 79;
  let j_np = Math.floor(j_day_no / 12053);
  j_day_no = j_day_no % 12053;
  let jy = 979 + 33 * j_np + 4 * Math.floor(j_day_no / 1461);
  j_day_no %= 1461;
  if (j_day_no >= 366) {
    jy += Math.floor((j_day_no - 1) / 365);
    j_day_no = (j_day_no - 1) % 365;
  }
  let jm;
  if (j_day_no < 186) {
    jm = 1 + Math.floor(j_day_no / 31);
  } else {
    jm = 7 + Math.floor((j_day_no - 186) / 30);
  }
  let jd = 1 + (j_day_no % (jm <= 6 ? 31 : 30));
  return [jy, jm, jd];
}