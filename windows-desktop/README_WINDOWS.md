# Windows Desktop Accounting Assistant (PySide6 / Qt6)

A fast, native Windows Desktop personal accounting application built with **Python & PySide6 (Qt 6)** — no Electron, no CustomTkinter.

## ✨ Key Features
- **Toman-First Accounting (`تومان`)**:
  - Designed specifically around **Iranian Toman** with automatic thousand-separator formatting and live **Persian/English words readout (`حروفی`)** in Toman only.
  - Additive shortcuts (`+ هزار` and `+ میلیون`) increase the current amount.
- **Bilingual UI (Persian RTL `فارسی` + English LTR)**:
  - Defaults to Persian (`فارسی`) with full Right-to-Left layout and Shamsi (Jalali) calendar (`۱۴۰۵/۰۷/۲۳`).
  - Switch to **English** (Left-to-Right) at any time with 1 click.
- **Dark Mode & Light Mode**:
  - Instant switching between sleek Dark Mode and crisp Light Mode.
- **Detailed Purchase & Income Tracking**:
  - Record Title, Amount (Toman), Category, Bank Card / Wallet, Merchant / Store, Date (Shamsi or Gregorian), Necessity/Priority (`ضروری` Essential vs `غیرضروری` Want vs `پس‌انداز` Savings), Tags, and Notes.
- **Currency → Toman Converter**: One selected-currency input, API-only refresh, and Toman/words output. No manual rates or transaction-recording action.
- **Jalali Calendar Picker**: Day calendar → 12-month grid → six-year grid, with previous/next arrows and Today.
- **Overview Configuration**: Open Settings → سفارشی‌سازی to change Overview sections and budget assignment.
- **Encrypted Storage**: The complete database is encrypted with AES-256-GCM and its key is protected by Windows DPAPI. Existing SQLite data migrates automatically. See [storage and recovery notes](../README.md#-storage-migration--recovery).
- **Compatible Backup & Sync with iPhone (iOS Web App)**:
  - Export/Import `.json` backups that work seamlessly with the companion `ios-webapp/` version, plus `.csv` export (UTF-8 with BOM) for Microsoft Excel.

---

Requires **Python 3.11+** when running from source. JSON backup exports now require a passphrase; keep it safe. CSV is an explicitly warned plaintext export.

## 🚀 How to Run on Windows

### Option A: One-Click Launcher (`run_windows.bat`)
1. Double-click **`run_windows.bat`**.
2. On first run, it automatically creates a `.venv` virtual environment, installs `PySide6`, and opens the app.

### Option B: Build Standalone Windows `.exe` (`build_exe.bat`)
1. Double-click **`build_exe.bat`**.
2. It compiles the app using `PyInstaller` into a single standalone Windows executable:
   ```
   dist\AccountingAssistant.exe
   ```
3. You can pin `AccountingAssistant.exe` to your Windows Taskbar or Desktop — no console window appears, and your database (`accounting_data.db`) is saved automatically next to the `.exe`.

### Option C: Run from Terminal
```bash
cd windows-desktop
pip install -r requirements.txt
python main.py
```
