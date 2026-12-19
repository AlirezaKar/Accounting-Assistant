# Incremental JavaScript → TypeScript migration plan

## Decision

Use TypeScript for **new code from now on**, and migrate existing code in small, tested slices. JavaScript and TypeScript can coexist. TypeScript is erased/compiled to JavaScript before it runs; iPhone Safari and Vercel continue to execute the same kinds of JavaScript assets/functions. There is no need to rewrite the UI framework or change Vercel.

This plan is deliberately incremental. The current app is a classic-script PWA with ordered `<script>` tags, browser globals, a large UI controller, encrypted local persistence, and a service worker. Replacing all of that in one operation would add risk without giving an immediate runtime benefit.

## Non-negotiable compatibility rules

During the migration, preserve:

1. **On-device data:** localStorage keys, IndexedDB key handling, encrypted payload shape, state normalization, profile migration, and legacy imports.
2. **Backups:** existing encrypted and plaintext JSON imports remain readable; exports retain their documented format and passphrase behavior; CSV remains unchanged.
3. **Browser surface:** route/page names, element IDs used by behavior and tests, event behavior, Persian/English text, RTL/LTR, keyboard handling, and accessible states.
4. **PWA behavior:** script order/dependencies, asset URLs, manifest, offline cache/update logic, and cache-version bumps when emitted assets change.
5. **Backend contract:** Vercel route paths, HTTP methods/statuses, response JSON, environment-variable names, SQL migrations, and Neon behavior.
6. **Deploy contract:** Vercel project root remains `ios-webapp/`; `npm run build` continues to create `public/` and leave `api/` discoverable as functions.

No TypeScript step may silently initialize a new ledger, replace a missing key, reset a user, or change persisted JSON. Any actual data-format change needs its own explicit migration and old-data fixtures.

## Current baseline

- `api/health.ts` is the first TypeScript Vercel route. The shared API folders are organized by capability, and `npm run typecheck` is part of build verification.
- Most of the browser application in `js/`, its tests, and `sw.js` are still JavaScript. Currency conversion, the Jalali picker, the pure bank-card catalogue/formatting helper, and the pure motivation engine have moved to `src/client/` TypeScript sources.
- Client TypeScript is strictly checked and emitted as a classic browser script into `public/js/`; the development server and test harness use the same transpilation helper. No generated JS copy is maintained in `js/`.
- The client still uses classic scripts, not ES modules. `index.html` script order currently provides dependencies such as storage before the app controller.
- Existing checks include unit/DOM tests, a Persian/English navigation sweep, the real-Postgres API E2E suite, and a Vercel-output build check.

## Progress so far

- **Phase 1, first slice done:** strict client TypeScript configuration, production emit to `public/js/`, local-dev TypeScript serving, and test loading of emitted-equivalent JavaScript are wired. The API TypeScript check remains separate.
- **Phase 2, domain and browser-boundary slices done:** `persisted-models.d.ts` describes compatible transaction, goal, settings, profile, legacy/current store, JSON backup, and encrypted-envelope shapes. `browser-boundaries.d.ts` describes the ordered `AppStore`/`AppI18n` globals, summary/profile/filter results, and account/card records; the Jalali picker now consumes the shared `AppI18n` boundary type. These declarations are compile-time only and have not changed storage or encryption runtime code.
- **Phase 2 compatibility coverage:** JSON fixtures cover pre-profile local state, current multi-profile state, legacy backups, and profile-aware backups; store tests load/import these shapes and verify ledger, active-profile, settings, and install-level security boundaries survive. The encrypted-backup format remains covered by its existing runtime round-trip/tamper tests.
- **Phase 3, four pure helpers done:** currency conversion, the layered Jalali picker, the bank-card catalogue/formatting helper, and the motivation engine are TypeScript sources. Focused tests, the UI smoke test, and the bilingual navigation sweep exercise transpiled classic scripts. Existing browser-global and CommonJS APIs are retained; changed asset URLs and the service-worker cache are versioned.
- **Next slice:** start Phase 4's bounded `store.js` normalization/types slice only after mapping its read/write boundaries and extending fixture-backed round-trip coverage. Do not combine this with storage encryption changes or UI controller migration.
- **Phase 4, secure-storage slice done:** `secure-storage.js` is now `src/client/secure-storage.ts`; algorithm, storage key/database name, non-extractable key policy, envelope fields, PBKDF2 iteration count, plaintext-backup pass-through, and failure behavior are covered by focused tests. The module remains a classic script and `AppStore` runtime is still JavaScript.
- **Not started:** converting `store.js`, the large UI controller, or the remaining API modules.

## Phases and completion gates

### Phase 0 — Baseline and migration guardrails

**Work**
- Keep the current test/build commands green and record the current supported data/backup examples as fixtures.
- Add or retain at least one fixture for a legacy local-state document, a multi-profile document, an older backup, and an encrypted backup round-trip.
- Add a short rule to PR review: a TypeScript conversion is a behavior-preserving refactor unless a separate product change is explicitly described.

**Gate**
- Before each conversion, the existing baseline passes; after it, the same tests pass with no changes to serialized output unless a separately reviewed migration is included.

### Phase 1 — TypeScript tooling and browser output pipeline

**Work**
- Keep the current strict API typecheck and extend the build with a dedicated client compilation configuration rather than changing the API configuration implicitly.
- Put migrated client source in a clear source directory (for example, `src/client/`) and emit browser-ready `.js` into the deployable `public/js/` output. Do not serve `.ts` files to Safari.
- Initially preserve the current classic-script contract: the emitted file stays a classic script, exposes the same `window.App…` API, and is inserted at the same place in `index.html`/the service-worker asset list.
- Make tests run against the compiled output (or test the source and add an explicit source-to-output build check). Never let tests pass against TS while production accidentally serves an older checked-in JS copy.
- Keep generated files in the ignored build output, not as a second hand-maintained source of truth.

**Gate**
- A clean install can typecheck and build; emitted assets are present in `public/`; Vercel output checks and local static/API smoke checks pass. The app still starts without enabling a new framework or changing the hosting root.

### Phase 2 — Add domain and browser-boundary types

**Work**
- Define explicit types for core persisted shapes: transaction, goal, account/card, CMS item, app settings, profile, exchange currency/rate, and backup envelope.
- Define browser boundary types for the existing `window.AppStore`, `window.AppI18n`, and other global APIs while the classic-script architecture remains.
- Mark optional/legacy fields as optional and normalize them at the same existing boundary. Do not pretend old backups contain fields that were introduced later.
- Prefer `unknown` plus a validator/normalizer at imports and storage boundaries over `any` or unsafe casts.

**Gate**
- Types describe actual current state and are covered by fixtures for older/missing fields. No runtime behavior or data serialization changes.

### Phase 3 — Convert low-risk, isolated client helpers

**Order**
1. Currency conversion math (`currency-converter.js`): pure calculations and an existing focused unit test make this a good first client candidate.
2. Calendar/date helpers (`jalali-picker.js` and related pure date functions), with leap-year, boundary, and timezone fixtures.
3. Small feature helpers such as bank-card formatting or motivation calculations, only after their public API is clear.

**Work**
- Convert one helper at a time to `.ts`; retain its existing API and output shape.
- Add explicit input/output types and handle malformed data at the boundary, not by changing valid-case semantics.
- Keep a regression test that exercises the production-emitted JS, including Persian digits and RTL/LTR presentation where applicable.

**Gate**
- Focused tests plus the complete UI suite pass for each file. No user-facing data, labels, precision, or dates change.

### Phase 4 — Convert storage/domain operations (highest risk)

**Order**
1. `secure-storage.js` and the encryption/backup boundary types.
2. `store.js` in bounded sections: normalization/types first, then read/write operations, then backups/imports, then remaining domain operations.

**Work**
- Keep encryption algorithms, KDF parameters, key derivation, IndexedDB object-store names, storage keys, ciphertext envelope, and error/fail-closed behavior exactly as they are.
- Add round-trip tests using old fixtures: open old state → read/normalize → save → reload; import old backup → export → import again.
- Test bad passphrases, missing device keys, damaged ciphertext, and interrupted writes. A type error must never be handled by replacing user data with demo/default data.
- Split overly broad store responsibilities into explicit typed operations only when each split has compatibility tests. Avoid a simultaneous rewrite of storage and UI.

**Gate**
- All encryption, migration, profile, backup, and recovery tests pass against old fixtures. Manual Safari check confirms existing test data is still readable after a preview update.

### Phase 5 — Migrate the UI by feature, not by renaming the giant controller

**Work**
- Keep `app.js` as the composition/navigation entry point initially. Extract a feature only when it has a clear input/output boundary and focused smoke tests.
- Migrate one surface at a time (for example, converter UI, bank-card UI, then a page renderer) and preserve existing DOM IDs, event delegation, accessible attributes, and deep-link/tab behavior.
- Introduce typed view-models at the render boundary so the DOM layer does not need to know storage internals.
- Do not convert all 10k+ lines of UI controller code in one step. Large view functions can first be separated as JavaScript modules/files with tests, then typed individually.

**Gate**
- The UI smoke test and full navigation sweep pass in fa/light, fa/dark, en/light, and en/dark where supported. Check dock/sheets/forms, empty states, keyboard viewport, profile switching, and mobile scrolling in a real Safari session before retiring an old implementation.

### Phase 6 — Convert remaining API and tooling modules

**Work**
- Convert shared API modules by bounded context (support/tickets, admin/auth, notifications), then their route adapters. Keep route paths and response contracts unchanged.
- Replace `require`-based implicit-`any` imports with typed interfaces and explicit imports as each module is converted. Add runtime validation for untrusted HTTP input; TypeScript types do not validate JSON at runtime.
- Convert build/dev/migration scripts only when doing so simplifies maintenance; these Node scripts do not need to be TypeScript merely to claim a 100% TS codebase.

**Gate**
- The real-Postgres API E2E suite, migration idempotence checks, auth/error tests, and local development route loader pass. Compare response status/body snapshots before and after.

### Phase 7 — Increase strictness and retire transitional code

**Work**
- After all production client source and API modules are typed, enable strict options incrementally (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) and remove temporary `allowJs`/legacy declarations only when unused.
- Decide whether to keep classic scripts or move the client to ES modules and a bundler. That is a separate architectural choice; it is not required to gain TypeScript checking.
- Remove compatibility loaders only after no `.js` API routes depend on them and local development and Vercel builds agree.

**Gate**
- Clean install, typecheck, UI suite, API E2E, production build, and a Vercel preview all pass with no transitional JavaScript source being imported unintentionally.

### Phase 8 — Release and rollback

- Deploy the completed slices to a **Vercel Preview** first; do not test a data-sensitive migration directly on production.
- On an iPhone, verify first load, install/Home Screen launch, offline reopen, service-worker update, app lock/biometric path, transaction/goal create/edit/delete, profile switch, export/import, and upgrade from an existing install.
- Keep the previous deployment available for rollback. A code rollback must not require clearing local storage or deleting the IndexedDB key.
- Promote to production only after preview checks and backup/restore checks pass. Monitor API health separately from the offline ledger; the ledger must continue to work if optional APIs are unavailable.

## Day-to-day rule from now on

- New domain/client code: prefer `.ts`, add types and tests, compile it to browser JavaScript as part of build.
- Existing untouched code: leave it working in JavaScript until its phase is reached.
- Tests may stay JavaScript; test code does not need migration just to type the app.
- Keep Vercel and browser runtime output as JavaScript. TypeScript is a safer authoring/checking layer, not a browser runtime dependency.
