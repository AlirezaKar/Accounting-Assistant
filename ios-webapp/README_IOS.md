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
- **SMS import: two ways to save**: *Parse and save* stores the transaction with the usual defaults and closes; *Save & edit details* stores **only** what the message carries (direction, amount, account, date) and immediately opens that transaction's edit form, leaving title, category, priority, merchant, tags and notes blank (`saveTransaction()` now honours an explicit `""` instead of defaulting, and the edit form shows an explicit `— No category —` / `— Not set —` choice). The cursor lands in the title field, so the parts the message did not carry can be typed straight away. Records that stay uncategorised are counted under "Uncategorized"/"Not set" in reports and the chart rather than being folded into a guessed category.
- **Blank-safe form and duplicate warning**: an empty title is saved as «بی نام»/“Untitled” and an empty amount as 0 instead of blocking the save. If a transaction with the **same title and same amount** already exists, the sheet shows a warning (with the matching value) and only saves the second copy after *Save anyway*; editing either field clears the warning. Titles are compared leniently (spacing, ا/آ, ی/ي, ک/ك, Persian digits), and existing records are never flagged while being edited.
- **Weekly review page** (Home → «مرور هفته»/“Weekly review”): the current week (Saturday–Friday) in one place — every transaction grouped by day, income vs. expense per day and as one split bar, rings for spending categories and income sources, and the goal entries dated inside that week. It closes with a tutorial-style step-by-step review, a rule-based plan for next week (spending cap, cap on the largest category, a goal deposit, micro-transaction savings — arithmetic only, no AI) and an “A look at last week” card that compares both weeks and grades the result. `‹ previous week` walks back; the forward arrow stops at the current week.
- **Category breakdown page**: the Home donut chart is now a control — tapping it opens a dedicated page with a larger interactive ring (slices highlight the matching row on hover/tap), the expenses/income scope switch, four headline tiles (transactions, active categories, average per transaction, biggest category), a row per category with its share %, amount, transaction count, average and largest transaction, a jump to that category's filtered transaction list, plus general details (date range, months covered, monthly average, most active account, top merchant, largest transaction, busiest category) and the essential/optional/savings split.
- **Title and amount are required**: neither field may be left empty any more (the sheet marks the missing field and puts the cursor in it), the amount sits above the title in the form, and a label typed into the form is only added to the saved label list once the transaction it belongs to is saved.
- **Date-sorted transaction list**: rows are ordered by the day each record really has — ISO date first, Jalali date as a fallback for older records — and day-first (`25/07/1405`) or dotted (`1405.07.25`) dates are read correctly instead of landing on today.
- **Typing stays visible**: while a field has the focus the page scrolls so the field sits in the middle of the area left visible above the on-screen keyboard, with temporary extra scroll room so even the last field can reach it.
- **Six-digit passcode**: the app PIN is limited to 4–6 digits in the field (`maxlength`) and on save; an older, longer passcode can still be typed on the lock screen.
- **No focus scrolling**: tapping a field only focuses it — the page no longer scrolls or pads itself while typing, and the sticky Save/Cancel bar keeps its place at the bottom of the sheet. The labels field carries a one-line hint that labels are comma-separated.
- **Brief copy**: every in-app hint, description and subtitle is a single short sentence (the tests fail if one grows past 80 characters).
- **More weekly charts**: the ring chart's numbers moved out of the circle into a caption underneath, and the weekly review gained a daily balance bar chart (bars above the zero line for a surplus, below for a deficit) plus a bar chart of spending categories.
- **Clear page names**: the More hub lists **مدیریت داده / Data Management** (categories, labels, accounts and presets) and **پشتیبان‌گیری / Backup** as separate pages; on the backup page, file export/import (JSON + CSV) lives in its own card, apart from "refresh data" and the reset actions.
- **Label chips stay lit**: a tag chip inside the transaction form is highlighted while that label is on the transaction (tapped, typed or restored from a draft), and tapping a highlighted chip takes the label back out.
- **Drafts only on close**: the transaction draft is written when the sheet closes, so the "draft restored" banner no longer flashes while you fill the form or switch between expense/income/micro; it appears only when you reopen the sheet.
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

## 💬 Feedback inbox (optional backend)

The app itself stays local: no account, no sync, no server copy of the ledger. The
**More → Feedback** page is the one exception, and it sends only the text the user
types (plus the app version and language, which they can untick).

| Endpoint | Purpose |
| --- | --- |
| `POST /api/feedback` | creates a ticket; answers `{ id, token, status }` |
| `POST /api/feedback/lookup` | returns the state of the tickets a device owns (`{ tickets: [{ id, token }] }`) |
| `GET` / `DELETE /api/feedback/:id` | read or delete one ticket; needs the `x-ticket-token` header |
| `GET` / `POST /api/admin/tickets` | inbox and replies; needs `Authorization: Bearer <ADMIN_TOKEN>` |
| `GET /api/health` | says whether storage, admin token and Telegram are configured |

### Enable it on Vercel

1. Create a free Neon project and copy the **pooled** connection string.
2. Add these environment variables to the `accounting-assistant-ios-webapp` project
   (Production + Preview), then redeploy:

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `DATABASE_URL` | yes | Postgres/Neon connection string; the table is created on first use |
   | `ADMIN_TOKEN` | yes | long random string; this is the admin page password |
   | `IP_HASH_SALT` | recommended | salt for the rate-limit IP hash (defaults to `ADMIN_TOKEN`) |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | optional | a chat message per new ticket |

3. Open `/api/health` — it should report `database: ok`, `admin: configured`.
4. Open `/feedback-admin`, paste the `ADMIN_TOKEN`, and answer tickets there.

### Privacy rules the code keeps

- The ticket body, the optional email and (optionally) version/language are the only
  things sent; no transaction, goal, card or amount ever appears in a payload.
- The server stores only `SHA-256(token)`; the token itself stays in the app's
  encrypted local state, so a database dump cannot read anyone's reply.
- IPs are stored only as a salted hash and only to rate-limit (6 tickets/hour).
- `DELETE /api/feedback/:id` really removes the row, and the app shows the button.
