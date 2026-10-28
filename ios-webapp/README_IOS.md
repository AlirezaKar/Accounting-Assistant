# iOS / iPhone Accounting Assistant Web App (`ios-webapp/`)

A standalone **iOS Progressive Web App (PWA)** designed specifically for **iPhone Safari** & **iOS Home Screen** installation, located in its own separate folder (`ios-webapp/`).

## ✨ Key Features
- **Native-Feeling iOS UI/UX (v2 flat redesign)**:
  - Calm flat design with a five-item bottom dock — `خانه` Home, `تراکنش‌ها` Transactions, raised `＋` quick-add, `اهداف` Goals, `بیشتر` More. CMS, currency converter, bank cards, spending reports, backup/data and Settings are grouped as sub-pages under **More**.
  - Ink balance hero, Home quick actions (add income/expense), day-grouped transactions with shown-total summary, slide-up iOS bottom sheets, Dynamic Island & Safe Area Inset support, and smooth touch interactions.
  - **Hide amounts**: the eye button in the top bar (or More → Settings) masks every amount on screen. Display-only — stored data and backups are unaffected.
- **Toman-First Accounting (`تومان`)**:
  - Live **Persian/English words preview (`حروفی`)** in Toman only.
  - Additive chips (`+ هزار`, `+ میلیون`, `+100k`, `+500k`, `+1M`).
- **Persian (RTL `فارسی`) & English (LTR) + Dark / Light Mode**:
  - Defaults to Persian with Shamsi (Jalali) calendar (`۱۴۰۵/۰۷/۲۳`), switchable to English with 1 tap in the top bar. New installs start in the light theme; the dark theme is one tap away and every existing install keeps its saved theme.
- **Currency → Toman Converter**: One amount and selected currency, API-only refresh, and numeric/words output. No manual rates or record-as-transaction action.
- **Jalali Date Picker**: Day calendar → all 12 months → six-year grid, with arrows and Today.
- **Settings Customization**: Home section/budget configuration lives in More → Settings, not on the Home page.
- **Clean first run + guided start**: a new device starts with an empty ledger — only the starter categories, accounts, merchants, tags and quick titles are seeded, so there is no dummy data to delete. A short, skippable walkthrough (7 steps) opens on first launch and can be replayed any time from **More → راهنمای شروع / Getting started**, which also lists the topics and links to the optional sample data.
- **Bank SMS import (template-driven)**: pasting a bank message extracts the direction (برداشت/واریز), amount, balance, account and date/time. Recognised shapes: **Bloom** (`موجودی:` line, `۱۴۰۵.۰۷.۲۵` date, holder name in the sentence), **account-number-only** messages (`حساب… / برداشت… / مانده… / 05/07/22-13:51` — the bank name is left blank for you to fill in) and **Bank Melli** (`برداشت:1,460,000-`, `1104-14:40`), plus the original five-line generic pattern. Ambiguous short dates (`05/07/22`, `1104`) are resolved by taking the latest reading that is not in the future; templates are a list (`SMS_TEMPLATES`), so a new bank is one more entry.
- **SMS import: two ways to save**: *Parse and save* stores the transaction with the usual defaults and closes; *Save & edit details* stores **only** what the message carries (direction, amount, account, date) and immediately opens that transaction's edit form, leaving title, category, priority, merchant, tags and notes blank (`saveTransaction()` now honours an explicit `""` instead of defaulting, and the edit form shows an explicit `— No category —` / `— Not set —` choice). Records that stay uncategorised are counted under "Uncategorized"/"Not set" in reports and the chart rather than being folded into a guessed category.
- **Blank-safe form and duplicate warning**: an empty title is saved as «بی نام»/“Untitled” and an empty amount as 0 instead of blocking the save. If a transaction with the **same title and same amount** already exists, the sheet shows a warning (with the matching value) and only saves the second copy after *Save anyway*; editing either field clears the warning. Titles are compared leniently (spacing, ا/آ, ی/ي, ک/ك, Persian digits), and existing records are never flagged while being edited.
- **Category breakdown page**: the Home donut chart is now a control — tapping it opens a dedicated page with a larger interactive ring (slices highlight the matching row on hover/tap), the expenses/income scope switch, four headline tiles (transactions, active categories, average per transaction, biggest category), a row per category with its share %, amount, transaction count, average and largest transaction, a jump to that category's filtered transaction list, plus general details (date range, months covered, monthly average, most active account, top merchant, largest transaction, busiest category) and the essential/optional/savings split.
- **Organized More hub & Settings**: More groups its tools into *Tools*, *Data & settings* and *About* cards with line icons; **Categories & Custom Data** now sits with Backup and Settings. Settings is sorted into labelled cards (Appearance, Typography, Home layout, App behavior, Security, About) with compact segmented controls, a radio list for typography and tidy in-card actions, and the lock itself moved to its own **Settings → Security** page (passcode, Face ID/fingerprint, recovery code).
- **Model-aware item windows**: creating a category, account, tag or any other list item opens a window that shows exactly that model's fields — an account asks for bank, holder, card number, Sheba, account number and balance, while a category only asks for name and visuals. The same window is reused from the transaction form and from the CMS manager, and it validates card/Sheba/account numbers and balance before saving.
- **CMS manager**: each tab now shows one **New item** button above the list of saved items, so the page is a browsable table instead of a permanently parked form; edit re-opens the same window filled in. The micro-transaction **presets** have their own tab there (label, amount and the optional transaction fields), so they can be created, edited and deleted without opening the transaction form.
- **Preset box edit mode**: inside the micro form the preset box's button is **Edit**; while editing mode is on, tapping a preset (or its row) loads it back into the editor, where the amount and fields can be changed or the preset deleted. Saving leaves editing mode so chips fill the form again.
- **Lenient tag matching**: a word typed into the tags field is compared with the saved labels ignoring `آ/ا`, `ی/ي`, `ک/ك`, `ه/ة`, Persian digits, ZWNJ, diacritics and spaces, so `قهوه صبح` and `قهوه‌صبح` are one label. Only genuinely new words are saved, and there is no manual "add tag" button any more.
- **Custom Color Palette**: More → Settings → Appearance offers the preset palettes plus a **Custom (color code)** option with a circular color-wheel picker (hue/saturation by touch, lightness slider), live **HEX / RGB color-code entry** (`#27765b`, `27f`, `rgb(39, 118, 91)`), and quick-color chips. The picked color drives the accent family and tints the app surfaces; the custom background field accepts color codes too.
- **Encrypted Offline Storage**: AES-256-GCM app state in localStorage, with a non-extractable device key in IndexedDB. Password-protected JSON backups transfer to/from Windows; legacy plaintext imports remain supported. See [security and recovery notes](../README.md#-storage-migration--recovery).

---

## 📱 How to Use on Your iPhone (iOS)

### Local testing
Run `python server.py` and open `http://localhost:8080` on that same computer. To use the app on an iPhone over Wi-Fi, use an HTTPS host/tunnel: plain `http://192.168...` cannot access Web Crypto and is not supported.

### Option 2: Free Static Hosting (GitHub Pages / Netlify / Vercel)
Because `ios-webapp/` is a self-contained static PWA (`index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `assets/`), you can also enable **GitHub Pages** on the `ios-webapp` folder and install it directly on your iPhone from your HTTPS GitHub Pages URL.

Keep your encrypted backup and its passphrase before clearing Safari website data. Losing the IndexedDB key makes the local encrypted state unreadable.
