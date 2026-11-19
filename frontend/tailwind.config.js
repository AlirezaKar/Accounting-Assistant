/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        accent: "#3b82f6",
        "bg-app": "#0f172a",
        "bg-card": "#1e293b",
        "bg-glass": "rgba(30, 41, 59, 0.7)",
        "text-primary": "#f8fafc",
        "text-secondary": "#94a3b8",
        "text-muted": "#64748b",
        "border-color": "#334155",
        "device-frame": "#1e293b",
      },
      fontFamily: {
        nazanin: ["Vazirmatn", "sans-serif"],
        numbers: ["Vazirmatn", "sans-serif"],
      },
    },
  },
  plugins: [],
}