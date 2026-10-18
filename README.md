# 💎 Personal Accounting Assistant — دستیار حسابداری شخصی

A complete personal accounting solution built around **Iranian Toman (`تومان`)**, featuring **two separate, full-featured applications** in dedicated folders:

1. 🖥️ **`windows-desktop/`** — **Windows Desktop Application** built with **Python + PySide6 (Qt 6)** and packaged into a standalone Windows `.exe` via PyInstaller (no Electron, no CustomTkinter).
2. 📱 **`ios-webapp/`** — **iOS / iPhone Progressive Web App (PWA)** designed specifically for iPhone Safari & Home Screen installation (`Add to Home Screen`), working 100% offline.

Both versions share a **100% compatible JSON Backup & Restore format** (plus Excel `.csv` export), so you can transfer your transactions, budgets, and custom exchange rates between your Windows PC and your iPhone at any time.

---

## 📂 Project Structure

```text
Accounting-Assistant/
├── windows-desktop/                 # 1) Native Windows Desktop App (PySide6 / Qt6 -> .exe)
│   ├── main.py                      # Application entry point
│   ├── run_windows.bat              # 1-click Windows launcher (auto-setup venv + PySide6)
│   ├── build_exe.bat                # 1-click standalone Windows .exe builder (PyInstaller)
│   ├── AccountingAssistant.spec     # PyInstaller single-file .exe specification
│   ├── requirements.txt             # Python dependencies (PySide6, pyinstaller)
│   ├── core/                        # SQLite DB, Jalali calendar, Toman words, i18n, QSS themes
│   ├── ui/                          # MainWindow, Dashboard, Transactions, Converter, Analytics, Settings
│   └── tests/                       # Automated unit test suite
│
└── ios-webapp/                      # 2) iOS / iPhone Web App (Standalone Offline PWA)
    ├── index.html                   # iOS-optimized PWA shell with Safe Area Insets
    ├── manifest.json                # Web App Manifest for "Add to Home Screen"
    ├── sw.js                        # Offline Service Worker
    ├── server.py                    # Local HTTP server (0.0.0.0:8080) for Wi-Fi / preview
    ├── css/styles.css               # iOS Dark/Light glassmorphic design & sheet modals
    ├── js/i18n.js                   # Bilingual FA/EN dictionary, Jalali dates & Toman words
    ├── js/store.js                  # Offline persistence & compatible JSON/CSV backup engine
    └── js/app.js                    # Interactive UI controller
```

---

## ✨ Features Included in Both Versions

- **🇮🇷 Toman-First Personal Accounting (`تومان`)**:
  - Live **Persian & English Number-to-Words (`حروفی`)** + Rial (`ریال`) equivalent as you type (e.g., `1,250,000` → `یک میلیون و دویست و پنجاه هزار تومان (معادل ۱۲,۵۰۰,۰۰۰ ریال)`).
  - Quick multiplier buttons (`× هزار (+000)` and `× میلیون (+000,000)`) so you never miss a zero.
- **🌐 Bilingual UI (`فارسی` RTL & `English` LTR)**:
  - Defaults to **Persian (`فارسی`)** with full Right-to-Left layout and Solar Hijri / Shamsi (`شمسی`) dates (`۱۴۰۵/۰۷/۲۳`), switchable to **English** at any time with a single click.
- **🌙 Dark Mode & ☀️ Light Mode**:
  - Instant theme switching with persistent preferences.
- **🧾 Rich Purchase & Income Tracking**:
  - Record **Type** (`خرید / هزینه` Purchase/Expense or `درآمد` Income), **Title**, **Amount (Toman)**, **Category**, **Bank Card / Wallet**, **Merchant / Payee**, **Shamsi / Gregorian Date**, **Priority / Necessity** (`ضروری` Essential Need vs. `غیرضروری` Optional Want vs. `پس‌انداز` Savings), **Tags**, and **Notes**.
  - Live search, filtering by Type / Category / Card, editing, and deletion.
- **🗂️ Content-Type CMS Subpages**: Separate pages for expense categories, income categories, accounts, priorities, merchants, tags, and saved titles. Each page scopes both its editor and list to that content type.
- **💳 Multiple Bank Cards**: In Settings, add/edit cards with a name, bank, holder, card number, Iranian Sheba/IBAN, and account number. Saved cards are selectable for transactions; their labels show only the last four card digits. Existing transactions keep their account links when a card is renamed, and referenced cards cannot be deleted.
  - No PIN, CVV2, or expiry fields. Card metadata is stored locally **without encryption** and included in JSON backups—keep backup files private. Updated Windows and web versions preserve this metadata when transferring backups.
- **💱 Toman ↔ Popular World Currencies & Gold Converter**:
  - Convert **Toman** to **USD ($), EUR (€), GBP (£), TRY (₺), AED (د.إ), CAD (C$), JPY (¥), CNY (¥), and 18K Gold Gram** simultaneously, OR convert any foreign currency back into Toman & Rial.
  - **Editable Exchange Rates**: Update rates anytime to match daily open-market rates (`نرخ روز بازار آزاد`).
  - **1-Click Record as Transaction**: Turn any converted currency amount directly into a purchase or income entry.
- **📈 Analytics & Monthly Budget**:
  - Category Donut Chart & percentage bars, Essential vs. Optional Wants breakdown, Bank Card balances, and Monthly Expense Budget progress tracker.
- **🔄 Cross-Device Backup & Excel Export**:
  - Export/Import `.json` backups compatible between Windows and iPhone, plus UTF-8 BOM `.csv` export for Microsoft Excel.

---

## 🚀 Quick Start

### 1. Windows Desktop App (`windows-desktop/`)
On Windows:
- **Run directly**: Double-click `windows-desktop\run_windows.bat` (or run `pip install -r requirements.txt && python main.py`).
- **Build standalone `.exe`**: Double-click `windows-desktop\build_exe.bat` to generate `windows-desktop\dist\AccountingAssistant.exe`.

### 2. iOS / iPhone Web App (`ios-webapp/`)
- Run `python ios-webapp/server.py` and open the URL in Safari on your iPhone (or deploy the `ios-webapp/` folder to GitHub Pages).
- In iPhone Safari, tap **Share → Add to Home Screen** to install it as a full-screen offline iOS app.
