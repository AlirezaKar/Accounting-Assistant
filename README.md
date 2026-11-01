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
    ├── api/                         # Vercel functions: feedback tickets → Neon Postgres
    ├── db/migrations/               # Schema as code (npm run db:migrate)
    ├── css/styles.css               # iOS calm flat light/dark design, dock & sheet modals
    ├── js/i18n.js                   # Bilingual FA/EN dictionary, Jalali dates & Toman words
    ├── js/store.js                  # Offline persistence & compatible JSON/CSV backup engine
    └── js/app.js                    # Interactive UI controller
```

---

## ✨ Features Included in Both Versions

- **🇮🇷 Toman-First Personal Accounting (`تومان`)**:
  - Live Persian and English number-to-words previews, in Toman only.
  - Additive shortcuts (`+ هزار`, `+ میلیون`, `+100k`, `+500k`, `+1M`) add to the current amount, and the zero multipliers (`× ۱٬۰۰۰` / `× ۱٬۰۰۰٬۰۰۰`) append three or six zeros. The transaction, goal and goal-entry forms all share this exact amount block, so they can never drift apart.
  - Every text field carries a small one-tap clear (`×`) button that empties just that field. It is placed with logical (direction-aware) properties, so it sits on the left in the Persian RTL layout, on the right in English LTR, and on the right for values that are written LTR (card number, IBAN, colour code) even inside the RTL layout.
- **🌐 Bilingual UI (`فارسی` RTL & `English` LTR)**:
  - Defaults to **Persian (`فارسی`)** with full Right-to-Left layout and Solar Hijri / Shamsi (`شمسی`) dates (`۱۴۰۵/۰۷/۲۳`), switchable to **English** at any time with a single click.
- **🔄 Self-Updating Install**: The iPhone app checks for a new build when you return to it (and every 15 minutes), swaps the service worker in immediately and reopens once with the new version. Settings → About shows the running build and a "Check for updates" button, so "am I on the latest version?" is one glance — no need to clear site data (which would make encrypted data unrecoverable).
- **🌙 Dark Mode & ☀️ Light Mode**:
  - Instant theme switching with persistent preferences.
- **🧾 Rich Purchase & Income Tracking**:
  - Record **Type** (`خرید / هزینه` Purchase/Expense, `درآمد` Income, or `میکروتراکنش` Micro), **Title**, **Amount (Toman)**, **Category**, **Bank Card / Wallet**, **Merchant / Payee**, **Jalali Date Picker**, **Priority / Necessity** (`ضروری` Essential Need vs. `غیرضروری` Optional Want vs. `پس‌انداز` Savings), **Tags**, and **Notes**.
  - Live search, filtering by Type / Category / Card, editing, and deletion.
- **⚡ Micro-transactions (`میکروتراکنش`)**:
  - A third type next to Purchase and Income for small, routine & repeatable daily costs — daily commute, coffee and snacks, tickets and fares, parking and tolls.
  - Picked from the same type selector as `خرید` / `درآمد` (segmented control on iPhone, type dropdown on Windows), so no extra buttons are needed on the Transactions page.
  - Uses its own quick amount steps (`+ ۵ هزار` / `+ ۲۰ هزار` on Windows, `+ ۵k` … `+ ۵۰k` on iPhone) and its own micro categories, editable in the CMS.
  - Counts as an expense everywhere (totals, balance, budget, category & priority charts, card balances), while a dedicated **⚡ Micro** filter isolates these rows in the Transactions list.
- **🗂️ Content-Type CMS Subpages**: Separate pages for expense categories, income categories, micro categories, accounts, priorities, merchants, tags, and saved titles. Each page scopes both its editor and list to that content type.
- **💳 Multiple Bank Cards**: In Settings, add/edit cards with a name, bank, holder, card number, Iranian Sheba/IBAN, and account number. Saved cards are selectable for transactions; their labels show only the last four card digits. Existing transactions keep their account links when a card is renamed, and referenced cards cannot be deleted.
  - No PIN, CVV2, or expiry fields. Local storage is encrypted, and the UI exports password-protected JSON backups compatible across both platforms.
- **📅 Layered Jalali Calendar**: Open a transaction's date field for the full month calendar. Tap the heading for all 12 months, then again for a six-year grid. Arrows navigate at the current layer; Today remains available.
- **⚙️ Read-Only Overview**: Dashboard configuration and budget assignment are available from Settings → سفارشی‌سازی (on iPhone: More → Settings), leaving the Overview focused on data.
- **💱 Currency ⇄ Currency Converter**:
  - Two sides, any pair: pick the currency you have and the one you want (Toman is just another currency in both lists), type an amount, and the converted value updates as you type — `100 JPY → 116,000 IRT` or `100 JPY → 0.5943 EUR`.
  - A **swap** button between the two sides flips them and carries the amount with it, so the number on screen keeps its meaning; picking in a list the currency already on the other side turns the pair around instead of showing it twice.
  - Under the pair, the same amount in every other currency (Toman and the dollar first) — tap a row to make that currency the target. A unit with no saved rate stays listed, says so, and shows a dash rather than a wrong number.
  - Live rate line (`1 JPY = 1,160 IRT`), Persian/English number formatting, Toman words preview when the target is Toman, precision that fits the number (whole Toman, 2–6 decimals for small figures), and long amounts step the type down instead of clipping.
  - API-only refresh; no manual rate controls or “record as transaction” action.
- **📈 Analytics & Monthly Budget**:
  - Category Donut Chart & percentage bars, Essential vs. Optional Wants breakdown, Bank Card balances, and Monthly Expense Budget progress tracker.
- **🔄 Cross-Device Backup & Excel Export**:
  - Export/Import `.json` backups compatible between Windows and iPhone, plus UTF-8 BOM `.csv` export for Microsoft Excel.

---

## 🚀 Quick Start

### 1. Windows Desktop App (`windows-desktop/`)
On Windows (Python 3.11+ when running from source):
- **Run directly**: Double-click `windows-desktop\run_windows.bat` (or run `pip install -r requirements.txt && python main.py`).
- **Build standalone `.exe`**: Double-click `windows-desktop\build_exe.bat` to generate `windows-desktop\dist\AccountingAssistant.exe`.

### 2. iOS / iPhone Web App (`ios-webapp/`)
- Deploy `ios-webapp/` on HTTPS (for example, Vercel). Local testing on the same computer can use `npm run dev` in `ios-webapp/` (or `npm run dev:demo` for a throwaway database) at `http://localhost:8080`. Plain HTTP over a Wi-Fi IP is not supported by the encrypted browser vault.
- In iPhone Safari, tap **Share → Add to Home Screen** to install it as a full-screen offline iOS app.

## 🔐 Storage, Migration & Recovery

- **Windows:** The entire database is persisted with AES-256-GCM. SQLite operates in RAM, not in plaintext database or temporary files. The random device key is wrapped with Windows DPAPI for the current Windows user and stored in a separate `.key` file. Source development on non-Windows uses an owner-readable key file; use full-disk encryption there. Do not separate a database from its device key or move it to another Windows user; use an encrypted backup for transfers. Python 3.11+ and `cryptography` are required.
- **Browser:** The entire app state is encrypted with Web Crypto AES-256-GCM before being written to localStorage. A non-extractable device key is held in IndexedDB, per origin/browser profile. HTTPS (or localhost) and IndexedDB are required. Clearing browser data, deleting that key, or changing origins can make local data inaccessible.
- Existing plaintext local data is migrated automatically. Incorrect/missing keys or damaged encrypted storage are not silently replaced with demo data. Existing plaintext backup files are **not** changed; remove or secure old copies yourself.
- JSON backups exported by the UI require a passphrase of at least eight characters. They use AES-256-GCM with a PBKDF2-SHA256 key (600,000 iterations) and are portable between the updated apps. Legacy plaintext JSON imports are still accepted and saved into the encrypted local store. CSV exports remain plaintext, with an explicit warning.
- Keep encrypted backups **and their passphrase**. If local keys are lost, preserve the inaccessible files, initialize a fresh app database/browser profile, and import a backup. There is no passphrase recovery. Encryption protects storage at rest, not data displayed in an unlocked app, a malicious script, or a compromised OS/browser.

## Tests

```bash
python -m pip install -r windows-desktop/requirements.txt
python -m unittest discover -s windows-desktop/tests -v
npm --prefix ios-webapp/tests ci
npm --prefix ios-webapp/tests test
```

The JavaScript suite includes DOM-level calendar/navigation/converter checks, not a native Safari visual test. The Windows core suite tests encrypted persistence, migration, backup authentication and Jalali leap days; native Windows/DPAPI behavior requires Windows testing.
