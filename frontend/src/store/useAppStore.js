import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import {
  txDb,
  goalDb,
  profileDb,
  settingsDb,
  smsFormatDb,
  exportAllData,
  importAllData,
  isIndexedDBAvailable,
} from "../db/indexeddb";

// Default SMS format (built-in, not user-customizable)
const DEFAULT_SMS_FORMAT = {
  id: "default-1",
  name: "Default Format",
  pattern: "{amount} {currency} {date}",
  description: "Parses amount, currency and date from SMS",
  isCustom: false,
};

export const useAppStore = create(
  persist(
    (set, get) => ({
      // UI State (persisted to localStorage)
      sidebarOpen: false,
      currentView: "dashboard",
      language: "fa",
      theme: "dark",
      isMobile: window.innerWidth < 768,

      // Data State (stored in IndexedDB — never leaves the device)
      transactions: [],
      goals: [],
      cmsItems: [],
      currencies: [],
      settings: {},
      profiles: [],
      activeProfileId: "",
      smsFormats: [DEFAULT_SMS_FORMAT],

      // Loading states
      loading: false,
      error: null,

      dbReady: false,

      // --- IndexedDB initialization ---

      initDB: async () => {
        if (!isIndexedDBAvailable()) {
          set({ dbReady: true });
          return;
        }

        try {
          const [transactions, goals, profiles, settings, smsFormats] =
            await Promise.all([
              txDb.getAll(),
              goalDb.getAll(),
              profileDb.getAll(),
              settingsDb.getAll(),
              smsFormatDb.getAll(),
            ]);

          set({
            transactions: transactions || [],
            goals: goals || [],
            profiles: profiles || [],
            settings: settings || {},
            smsFormats: smsFormats.length > 0 ? smsFormats : [DEFAULT_SMS_FORMAT],
            dbReady: true,
          });
        } catch (err) {
          console.error("IndexedDB init error:", err);
          set({ dbReady: true });
        }
      },

      // --- UI State Actions ---

      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      setCurrentView: (view) => set({ currentView: view }),
      setLanguage: (lang) => set({ language: lang }),
      setTheme: (theme) => set({ theme: theme }),
      setIsMobile: (isMobile) => set({ isMobile: isMobile }),

      // --- Transaction Actions (IndexedDB) ---

      setTransactions: async (txs) => {
        set({ transactions: txs });
        if (isIndexedDBAvailable()) {
          await Promise.all(txs.map((tx) => txDb.put(tx)));
        }
      },

      addTransaction: async (tx) => {
        set((state) => ({ transactions: [tx, ...state.transactions] }));
        if (isIndexedDBAvailable()) {
          await txDb.put(tx);
        }
      },

      updateTransaction: async (id, updated) => {
        set((state) => ({
          transactions: state.transactions.map((t) =>
            t.id === id ? { ...t, ...updated } : t
          ),
        }));
        if (isIndexedDBAvailable()) {
          const existing = get().transactions.find((t) => t.id === id);
          if (existing) {
            await txDb.put({ ...existing, ...updated });
          }
        }
      },

      removeTransaction: async (id) => {
        set((state) => ({
          transactions: state.transactions.filter((t) => t.id !== id),
        }));
        if (isIndexedDBAvailable()) {
          await txDb.delete(id);
        }
      },

      // --- Goal Actions (IndexedDB) ---

      setGoals: async (goals) => {
        set({ goals });
        if (isIndexedDBAvailable()) {
          await Promise.all(goals.map((g) => goalDb.put(g)));
        }
      },

      addGoal: async (goal) => {
        set((state) => ({ goals: [goal, ...state.goals] }));
        if (isIndexedDBAvailable()) {
          await goalDb.put(goal);
        }
      },

      updateGoal: async (id, updated) => {
        set((state) => ({
          goals: state.goals.map((g) =>
            g.id === id ? { ...g, ...updated } : g
          ),
        }));
        if (isIndexedDBAvailable()) {
          const existing = get().goals.find((g) => g.id === id);
          if (existing) {
            await goalDb.put({ ...existing, ...updated });
          }
        }
      },

      removeGoal: async (id) => {
        set((state) => ({
          goals: state.goals.filter((g) => g.id !== id),
        }));
        if (isIndexedDBAvailable()) {
          await goalDb.delete(id);
        }
      },

      // --- Profile Actions (IndexedDB) ---

      setProfiles: async (profiles) => {
        set({ profiles });
        if (isIndexedDBAvailable()) {
          await Promise.all(profiles.map((p) => profileDb.put(p)));
        }
      },

      setActiveProfileId: (id) => set({ activeProfileId: id }),

      // --- Settings Actions (IndexedDB) ---

      setSettings: async (settings) => {
        set({ settings });
        if (isIndexedDBAvailable()) {
          await Promise.all(
            Object.entries(settings).map(([key, value]) =>
              settingsDb.put({ key, value, profile_id: get().activeProfileId || "" })
            )
          );
        }
      },

      // --- SMS Formats Actions (IndexedDB) ---

      setSmsFormats: async (formats) => {
        set({ smsFormats: formats });
        if (isIndexedDBAvailable()) {
          await Promise.all(formats.map((f) => smsFormatDb.put(f)));
        }
      },

      addSmsFormat: async (format) => {
        set((state) => ({ smsFormats: [...state.smsFormats, format] }));
        if (isIndexedDBAvailable()) {
          await smsFormatDb.put(format);
        }
      },

      updateSmsFormat: async (id, updated) => {
        set((state) => ({
          smsFormats: state.smsFormats.map((f) =>
            f.id === id ? { ...f, ...updated } : f
          ),
        }));
        if (isIndexedDBAvailable()) {
          const existing = get().smsFormats.find((f) => f.id === id);
          if (existing) {
            await smsFormatDb.put({ ...existing, ...updated });
          }
        }
      },

      deleteSmsFormat: async (id) => {
        set((state) => ({
          smsFormats: state.smsFormats.filter((f) => f.id !== id),
        }));
        if (isIndexedDBAvailable()) {
          await smsFormatDb.delete(id);
        }
      },

      // --- CMS Items (server-side, shared data) ---

      setCmsItems: (items) => set({ cmsItems: items }),

      // --- Currencies (server-side, shared data) ---

      setCurrencies: (currencies) => set({ currencies: currencies }),

      // --- Loading / Error ---

      setLoading: (loading) => set({ loading }),
      setError: (error) => set({ error }),

      // --- Export / Import ---

      exportData: async () => {
        return await exportAllData();
      },

      importData: async (data, merge = true) => {
        const result = await importAllData(data, merge);

        // Refresh in-memory state from IndexedDB
        const [transactions, goals, profiles, settings, smsFormats] =
          await Promise.all([
            txDb.getAll(),
            goalDb.getAll(),
            profileDb.getAll(),
            settingsDb.getAll(),
            smsFormatDb.getAll(),
          ]);

        set({
          transactions: transactions || [],
          goals: goals || [],
          profiles: profiles || [],
          settings: settings || {},
          smsFormats: smsFormats.length > 0 ? smsFormats : [DEFAULT_SMS_FORMAT],
        });

        return result;
      },

      // --- Computed ---

      getTransactionsByType: (type) => {
        const { transactions } = get();
        if (type === "expense") {
          return transactions.filter(
            (t) => t.tx_type === "expense" || t.tx_type === "micro"
          );
        }
        if (type === "income" || type === "micro") {
          return transactions.filter((t) => t.tx_type === type);
        }
        return transactions;
      },

      getSummary: () => {
        const { transactions } = get();
        const totalIncome = transactions
          .filter((t) => t.tx_type === "income")
          .reduce((sum, t) => sum + t.amount_toman, 0);
        const totalExpense = transactions
          .filter((t) => t.tx_type !== "income")
          .reduce((sum, t) => sum + t.amount_toman, 0);
        return {
          totalIncome,
          totalExpense,
          netBalance: totalIncome - totalExpense,
          txCount: transactions.length,
        };
      },
    }),
    {
      name: "accounting-app-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        language: state.language,
        theme: state.theme,
        currentView: state.currentView,
      }),
    }
  )
);
