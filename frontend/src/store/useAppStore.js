import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export const useAppStore = create(
  persist(
    (set, get) => ({
      // UI State
      sidebarOpen: false,
      currentView: "dashboard",
      language: "fa",
      theme: "dark",
      isMobile: window.innerWidth < 768,

      // Data State
      transactions: [],
      goals: [],
      cmsItems: [],
      currencies: [],
      settings: {},
      profiles: [],
      activeProfileId: "",
      smsFormats: [
        {
          id: "default-1",
          name: "Default Format",
          pattern: "{amount} {currency} {date}",
          description: "Parses amount, currency and date from SMS",
          isCustom: false,
        },
      ],

      // Loading states
      loading: false,
      error: null,

      // Actions
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      setCurrentView: (view) => set({ currentView: view }),
      setLanguage: (lang) => set({ language: lang }),
      setTheme: (theme) => set({ theme: theme }),
      setIsMobile: (isMobile) => set({ isMobile }),

      setTransactions: (txs) => set({ transactions: txs }),
      addTransaction: (tx) =>
        set((state) => ({ transactions: [tx, ...state.transactions] })),
      updateTransaction: (id, updated) =>
        set((state) => ({
          transactions: state.transactions.map((t) =>
            t.id === id ? { ...t, ...updated } : t
          ),
        })),
      removeTransaction: (id) =>
        set((state) => ({
          transactions: state.transactions.filter((t) => t.id !== id),
        })),

      setGoals: (goals) => set({ goals }),
      addGoal: (goal) => set((state) => ({ goals: [goal, ...state.goals] })),
      updateGoal: (id, updated) =>
        set((state) => ({
          goals: state.goals.map((g) => (g.id === id ? { ...g, ...updated } : g)),
        })),
      removeGoal: (id) =>
        set((state) => ({ goals: state.goals.filter((g) => g.id !== id) })),

      setCmsItems: (items) => set({ cmsItems: items }),
      setCurrencies: (currencies) => set({ currencies }),
      setSettings: (settings) => set({ settings }),

      // SMS Formats (client-side database)
      setSmsFormats: (formats) => set({ smsFormats: formats }),
      addSmsFormat: (format) =>
        set((state) => ({ smsFormats: [...state.smsFormats, format] })),
      updateSmsFormat: (id, updated) =>
        set((state) => ({
          smsFormats: state.smsFormats.map((f) =>
            f.id === id ? { ...f, ...updated } : f
          ),
        })),
      deleteSmsFormat: (id) =>
        set((state) => ({
          smsFormats: state.smsFormats.filter((f) => f.id !== id),
        })),
      setProfiles: (profiles) => set({ profiles }),
      setActiveProfileId: (id) => set({ activeProfileId: id }),

      setLoading: (loading) => set({ loading }),
      setError: (error) => set({ error }),

      // Computed
      getTransactionsByType: (type) => {
        const { transactions } = get();
        if (type === "expense") {
          return transactions.filter((t) => t.tx_type === "expense" || t.tx_type === "micro");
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
        smsFormats: state.smsFormats,
      }),
    }
  )
);