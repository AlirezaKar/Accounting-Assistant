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
- **Profiles — separate sets of books on one PC**:
  - The box above the navigation lists every profile; a new one is the last entry in that list. Each profile keeps its own transactions, goals, accounts, categories, currencies and settings, so two people can share a laptop without sharing a ledger. There are no accounts and nothing leaves the machine.
  - A profile is a name and a colour dot (no photo). Deleting a profile asks first and refuses the last one.
- **Real bank cards**: each saved card is drawn as the plastic — the bank's mark, the chip, the number in four groups of four, the holder and a masked expiry. Karafarin, Melli and Blu carry their real marks; any other bank gets a neutral face with its initial. The bank is recognised from whatever you typed (`بانك ملي`, `بانک ملی ایران شعبه ونک`, `BLU Bank`).
- **Motivation card on the Overview**: answer four short questions in Settings → Personalisation and the dashboard grows a card in the style you chose — a milestone rail, quick add, an active-days score or badges. Each question has one answer, and the card stays out of the way until you have answered.
- **Any icon, any colour**: categories, accounts and merchants take any emoji and any colour — picked from the wheel or typed as a code (`#27765B`, `27765b`, `27f`). A code that is not a colour is reported instead of being replaced by a preset.
- **Closable notices**: every banner and warning has a ×, so a message never sits over the thing you are reading.

### Version

The desktop build follows the iOS web app's numbering — this is **v1.38**, matching the iOS release it was brought up to. The running version is printed at the foot of the sidebar.

---

Requires **Python 3.11+** when running from source. JSON backup exports now require a passphrase; keep it safe. CSV is an explicitly warned plaintext export.

## 📱 What is different from the iPhone app

The desktop build carries the same behaviour wherever the feature makes sense on a
PC, and drops the parts that only exist because a phone has a touch screen:

| iPhone feature | On the desktop |
| --- | --- |
| Profile switcher on the More page | A permanent box in the sidebar, above the navigation |
| Swipe from the left edge to go back | Not present — there are no touch gestures; use the sidebar |
| Keyboard-aware layout (visual viewport) | Not needed — a window does not lose space to a keyboard |
| Five taps on a page title to open admin | Not present, and no admin entry point: that is the phone's job |
| Feedback and Telegram admin | Not present — feedback is handled from the phone |

Everything else — profiles, cards, motivation, icons and colours, notices — is the
same feature with a desktop face.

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
