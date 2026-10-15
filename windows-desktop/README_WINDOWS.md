# Windows Desktop Accounting Assistant (PySide6 / Qt6)

A fast, native Windows Desktop personal accounting application built with **Python & PySide6 (Qt 6)** — no Electron, no CustomTkinter.

## ✨ Key Features
- **Toman-First Accounting (`تومان`)**:
  - Designed specifically around **Iranian Toman** with automatic thousand-separator formatting and live **Persian/English words readout (`حروفی`)** + Rial (`ریال`) equivalent as you type.
  - Quick multiplier buttons (`× هزار (+000)` and `× میلیون (+000,000)`) so you never miscount zeros.
- **Bilingual UI (Persian RTL `فارسی` + English LTR)**:
  - Defaults to Persian (`فارسی`) with full Right-to-Left layout and Shamsi (Jalali) calendar (`۱۴۰۵/۰۷/۲۳`).
  - Switch to **English** (Left-to-Right) at any time with 1 click.
- **Dark Mode & Light Mode**:
  - Instant switching between sleek Dark Mode and crisp Light Mode.
- **Detailed Purchase & Income Tracking**:
  - Record Title, Amount (Toman), Category, Bank Card / Wallet, Merchant / Store, Date (Shamsi or Gregorian), Necessity/Priority (`ضروری` Essential vs `غیرضروری` Want vs `پس‌انداز` Savings), Tags, and Notes.
- **Dedicated Toman ↔ World Currency & Gold Converter**:
  - Convert Toman to **USD ($), EUR (€), GBP (£), TRY (₺), AED (د.إ), CAD (C$), JPY (¥), CNY (¥), and 18K Gold Gram**, or convert any foreign currency back into Toman & Rial.
  - Edit exchange rates anytime to match daily open-market rates (`نرخ روز بازار آزاد`), and record any converted amount directly as a transaction with 1 click.
- **Compatible Backup & Sync with iPhone (iOS Web App)**:
  - Export/Import `.json` backups that work seamlessly with the companion `ios-webapp/` version, plus `.csv` export (UTF-8 with BOM) for Microsoft Excel.

---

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
