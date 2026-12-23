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
- **Currency ⇄ Currency Converter**: Two sides and any pair, including Toman, with a swap button, a live rate line, Toman words preview, and the same amount listed in the other currencies (Toman and USD first) with tap-to-retarget. API-only refresh; no manual rates or record-as-transaction action.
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
- **Encrypted Offline Storage**: AES-256-GCM app state in localStorage, with a non-extractable device key in IndexedDB. Password-protected JSON backups are portable; legacy plaintext imports remain supported. See [storage and recovery notes](../README.md#storage-and-recovery).

---

## 📱 How to Use on Your iPhone (iOS)

### Local testing
Run `npm run dev` (or `npm run dev:demo` for a throwaway Postgres) and open `http://localhost:8080` on that same computer. To use the app on an iPhone over Wi-Fi, use an HTTPS host/tunnel: plain `http://192.168...` cannot access Web Crypto and is not supported.

### Production hosting on Vercel
Keep the Vercel project root set to `ios-webapp/`. Vercel serves the PWA shell from `public/` and deploys the optional `/api/*` support endpoints from the same project. The core ledger remains local-first and works offline after installation. A static-only host can serve the frontend, but its optional feedback/admin APIs will not be available.

Keep your encrypted backup and its passphrase before clearing Safari website data. Losing the IndexedDB key makes the local encrypted state unreadable.

## 💬 Feedback inbox (optional backend)

The app itself stays local: no account, no sync, no server copy of the ledger. The
**More → Feedback** page is the one exception, and it sends only the text the user
types, always with the app version and language (they say what the report is
about, never who wrote it).

Each install also carries a **device identity**: a random 32-byte secret made on
the device, kept in the encrypted store and sent as `x-device-secret`. The server
stores only its SHA-256 and hands back a code such as `DV-7K3QX9`. It is not a
login — nothing is created on the device, no existing data is touched — but it
behaves like an account for support: a ticket remembers which device sent it, and
that device can read (or delete) everything it ever sent even if its local list is
gone. Registering the same secret twice returns the same code.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/feedback` | creates a ticket; answers `{ id, token, device_id, status }` |
| `POST /api/feedback/lookup` | the state of a device's tickets (`x-device-secret`) or of the given tokens |
| `GET` / `DELETE /api/feedback/:id` | read or delete one ticket; `x-ticket-token` or the device headers |
| `POST /api/devices/register` | `x-device-secret` → `{ device_id }` (idempotent) |
| `POST`/`GET`/`DELETE /api/admin/session` | password → 12-hour session · is it still valid · sign out |
| `GET` / `POST /api/admin/tickets` | inbox and replies; a session or `Authorization: Bearer <ADMIN_TOKEN>` |
| `POST /api/telegram/webhook` | answers tickets from the Telegram chat |
| `GET /api/health` | storage driver, database, schema, both admin credentials and Telegram state |

Storage is **Neon Postgres** through `pg` (node-postgres): one module-level pool,
registered with `attachDatabasePool` on Vercel so Fluid compute can drain it.
The schema is code: `db/migrations/*.sql`, applied by `npm run db:migrate`. No
request handler ever creates a table, and a **production deployment applies any
pending migration in its build** (`npm run db:migrate -- --deploy`), so the
database cannot be left behind the code it serves. Preview builds never touch the
shared schema.

### First-time setup

```bash
npm install
neon login                 # opens the browser once
neon deploy                # applies neon.ts, pulls DATABASE_URL into .env.local
npm run db:migrate         # creates feedback_tickets (+ schema_migrations)
npm run dev                # http://localhost:8080 with the real api/ handlers
```

`neon deploy` writes `.env.local` (git-ignored) with `DATABASE_URL` (pooled) and
`DATABASE_URL_UNPOOLED` (direct, used by the migration only). Add the rest
yourself — `.env.example` lists every variable the code reads:

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | pooled Neon string (`-pooler` host) |
| `DATABASE_URL_UNPOOLED` | for migrations | direct string |
| `ADMIN_PAGE_KEY` | yes | the password you type (5 taps on the Feedback title, or `/feedback-admin`); a long passphrase |
| `ADMIN_TOKEN` | yes | `openssl rand -hex 32`; machine credential for scripts/curl only — never typed into a browser |
| `ADMIN_SESSION_SECRET` | optional | `openssl rand -hex 32`; signs sessions (defaults to a value derived from `ADMIN_PAGE_KEY`) |
| `IP_HASH_SALT` | recommended | `openssl rand -hex 16`; salt for the rate-limit and device hashes |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | optional | one chat message per new ticket |
| `TELEGRAM_WEBHOOK_SECRET` | for Telegram replies | `openssl rand -hex 24`; registered with the webhook |

On Vercel set the same variables for Production + Preview, then redeploy (env
vars only reach a new deployment). The production build runs the pending
migrations itself and prints `✓ deploy: applied …` or `✓ deploy: schema was
already up to date`; `GET /api/health` should then report `"database":"ok"` and
`"schema":"ready"`. Two things keep that honest: a database that cannot be
reached only warns (the local-first app still ships), while a migration that
fails exits 1 and blocks the deploy.

### Commands

| Command | What it does |
| --- | --- |
| `npm run build` | verifies the static shell, asset versions, handler loading, deps and that schema still lives in migrations |
| `npm run dev` | static app + the real `api/` handlers (needs `DATABASE_URL`) |
| `npm run dev:demo` | same, but boots a throwaway embedded Postgres so you need no Neon account |
| `npm run db:migrate` | applies pending migrations; `-- --dry-run` lists them; `-- --deploy` is the guarded form the Vercel build runs |
| `npm run test` | jsdom UI suite (no database) |
| `npm run test:api` | end-to-end: real Postgres → migrations → real handlers → HTTP |

### Telegram ping and replies

1. **@BotFather** → `/newbot` → copy the token into `TELEGRAM_BOT_TOKEN`.
2. Send your bot any message (a bot cannot start a chat), then open
   `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `chat.id` into
   `TELEGRAM_CHAT_ID`. For a group, add the bot and use the negative id.
3. A failed ping never fails a ticket; the ticket is stored either way.
4. To answer tickets **from Telegram**, set `TELEGRAM_WEBHOOK_SECRET` and register
   the webhook once (needs `ADMIN_TOKEN` and the deployed URL):

   ```bash
   npm run telegram:webhook -- https://your-app.vercel.app
   ```

   It calls `setWebhook` with `secret_token`, so only Telegram can post to
   `/api/telegram/webhook`, and registers the `/` command menu in both the
   default and private-chat scopes (Persian in the private chat).

   Two companions, neither of which needs `ADMIN_TOKEN`:

   ```bash
   npm run telegram:webhook -- --check      # read-only: what Telegram actually has
   npm run telegram:webhook -- --commands   # re-register the "/" menu only
   ```

   `--check` prints the webhook URL, queued updates, the last delivery error and
   the menu per scope, and exits non-zero when anything is wrong — so it is the
   first thing to run when a command "does nothing".

   Then, in the admin chat:

   | You send | What happens |
   | --- | --- |
   | a reply to a ticket notification | that text is saved as the ticket's answer |
   | a reply to any bot line quoting `FB-…` (a `/list` or `/pending` row) | the same, to that ticket |
   | `/reply FB-7K3QX9 your answer` | the same, by id |
   | `/pending` or `/pending 5` | the oldest tickets still waiting |
   | `/list` · `/list pending` · `/list answered` · `/list 20` | the inbox, newest first |
   | `/show FB-7K3QX9` | one ticket in full, with the answer already sent |
   | `/delete FB-7K3QX9` | asks first; the same command again with `confirm` deletes it |
   | `/stats` | how many are pending, answered and of each kind |
   | `/help` | the list above |

   The notification's message id is stored next to the ticket id, so a reply maps
   back even when Telegram rewrites the text. Messages from any other chat are
   ignored, and every answer is saved through the same function the panel uses.
   A command that hits a storage problem reports what to run in the chat instead
   of failing the webhook (Telegram would retry a 500 forever).

### Turning replies on, end to end

The short version, for a bot that already pings you:

```bash
cd ios-webapp
# 1. the bot token and the webhook secret (openssl rand -hex 24), either exported
#    here or in .env.local — both are also set in Vercel
export TELEGRAM_BOT_TOKEN=...  TELEGRAM_WEBHOOK_SECRET=...

# 2. point Telegram at the deployment and register the "/" menu in one go
npm run telegram:webhook -- https://your-app.vercel.app

# 3. prove it: URL, queued updates, last delivery error, menu per scope
npm run telegram:webhook -- --check
```

Then check the schema — a production deploy applies the migrations itself, so
this should already be `ready`. Send `/help` to the bot: if the reply arrives,
replies are on. If the inbox still says the tables are missing, the deploy was
not a production build or it could not reach the database; the build log says
which, and the schema can be applied by hand once — the inbox is the one feature
that needs tables:

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://your-app.vercel.app/api/admin/migrate
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://your-app.vercel.app/api/admin/migrate
```

`/api/health` should then read `"schema":"ready"` and
`"admin":{"sign_in":"ok","inbox":"ok"}`. After changing the command list,
`--commands` alone is enough — it re-registers the menu without touching the
webhook.

### Profiles: several sets of books on one device

A profile is a complete, separate ledger — transactions, goals, accounts,
categories and custom data, currencies and settings. Work, college and personal
stay apart without a second install and without an account.

- **Where it lives:** the box at the top of **More**. Tapping it drops down the
  profile list, with **New profile** at the end of the list. There is no picture:
  a colour dot and the name identify a profile.
- **Its own settings page** (from the dropdown): name, colour, theme, monthly
  budget and default currency, plus *Make a copy* and *Delete profile*. The
  colour doubles as the profile's palette, so a profile is recognisable inside
  the app, not just in the switcher.
- **What is deliberately NOT per profile:** the app lock (PIN/biometrics), the
  device identity used by Feedback, and the feedback admin session. These belong
  to the install — a profile switch must never change who can open the app.
- **The last profile cannot be deleted**, so the app always has books open.
- **Storage**: one encrypted document holds every profile. A pre-profile
  installation is migrated on first load: its single set of books becomes the
  first profile, untouched.
- **Backups** carry every profile. The open profile is also written in the
  pre-profile shape at the top level, so an older bundle (a stale service worker)
  reading the same document still finds its ledger instead of a blank one.

Deleting a profile erases everything inside it permanently — it is not a filter.

### Managing tickets from the phone

Open **More → Feedback** and tap the page title **five times**. That opens the
sign-in window; nothing on the page advertises it, so a normal user never finds
it. It asks for `ADMIN_PAGE_KEY`. The password is exchanged once at
`POST /api/admin/session` for a 12-hour HMAC session; only the session is kept,
in the encrypted app state — so the panel is still open after a reload, and the
password is never stored. From then on that device shows a **Manage** button,
which opens an inbox inside the app — every ticket, «در انتظار / پاسخ داده»
filters, the sender's email as a mailto link, and a reply box per ticket.
«خروج» drops the session.

### A schema that is behind (the "admin does not work" case)

`GET /api/health` names anything missing. If `schema` says `missing (…)` — for
example a deployment that ran migration 0001 but not 0002 — the inbox cannot
read tickets.

**Normally this cannot happen:** `vercel.json` builds with
`npm run build && npm run db:migrate -- --deploy`, so every production
deployment applies what is pending before it is published. The `--deploy` mode is
deliberately narrow:

- it does nothing when the build has no `DATABASE_URL` (a static-only deploy);
- preview builds skip it, so an unmerged migration can never reach the shared
  database — `MIGRATE_ON_DEPLOY=always` is the explicit override for a one-off;
- an unreachable database only warns: the ledger is local-first and must still
  ship, and `/api/health` keeps naming the missing tables;
- a migration that fails exits 1 and blocks the deploy, because code whose schema
  it cannot create should not go live;
- the lock is best effort (Neon's pooler rejects session advisory locks), and
  every file is `IF NOT EXISTS` with an `ON CONFLICT DO NOTHING` bookkeeping
  insert, so two builds at once converge instead of racing.

When that is not available — an older deployment, a build that could not reach
the database — the deployed app can still apply the schema with the **machine**
`ADMIN_TOKEN` (a browser session is refused on purpose):

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://your-app.vercel.app/api/admin/migrate
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://your-app.vercel.app/api/admin/migrate
```

`GET` lists what is pending; `POST` applies it exactly once (it records each file
in `schema_migrations` and holds an advisory lock, so two calls cannot race) and
is safe to repeat. `npm run db:migrate` still does the same thing locally, and all
three share one bookkeeping definition (`scripts/schema-bookkeeping.cjs`).

Signing in needs **only** the page key: the throttling counter is kept in the
database and in memory, and a missing or unreachable table is treated as "no
counter", so a deployment whose migrations have not run yet still signs in and
says why the inbox is empty instead of refusing the password. Reading and
answering tickets does need the tables — `GET /api/health` reports
`"admin": {"sign_in": "ok", "inbox": "unavailable until npm run db:migrate"}`.

- Two credentials, on purpose: the password is never stored on a device, and the
  machine `ADMIN_TOKEN` cannot be obtained from one — so a stolen device or a
  leaked session can never act as the deployment.
- Wrong passwords are counted per hashed IP: five in fifteen minutes locks
  sign-in for fifteen minutes (`admin_auth_failures`, no table for sessions).
- No session → no button, no panel and no admin request: a normal user only sees
  the feedback form. A refused session (401) shows the sign-in prompt instead of
  failing silently.
- `/feedback-admin` still exists for a desktop browser; it now asks for the same
  password and keeps only the session in its tab.

### Privacy rules the code keeps

- The ticket body, the optional email, the version and the language are the only
  things sent; no transaction, goal, card or amount ever appears in a payload.
- The server stores only `SHA-256(token)` and `SHA-256(device secret)`; both secrets
  stay in the app's encrypted local state, so a database dump cannot read anyone's
  reply or impersonate a device.
- IPs are stored only as a salted hash and only to rate-limit (6 tickets/hour).
- `DELETE /api/feedback/:id` really removes the row, and the app shows the button.
- Prune answered tickets when you like:
  `delete from feedback_tickets where status = 'answered' and replied_at < now() - interval '90 days';`
