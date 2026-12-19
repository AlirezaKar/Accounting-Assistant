# iOS PWA architecture

The application is a **modular monolith**, not a collection of independently deployed microservices. That keeps the offline-first client cohesive and avoids network hops between related capabilities, while Vercel still exposes independently addressable serverless HTTP routes where deployment requires them.

## Runtime boundaries

```text
 iPhone Safari / Home Screen
 ├── static shell: index.html + css/ + assets/
 ├── client feature modules: js/
 │    ├── app.js                 UI composition, navigation, page rendering
 │    ├── store.js               persistence, backups and domain operations
 │    ├── secure-storage.js      encrypted local storage
 │    ├── i18n.js                Persian/English copy and formatting
 │    └── focused features       dates, cards, motivation, currency conversion
 ├── sw.js                       offline cache and update lifecycle
 └── optional /api/* calls       feedback/device/admin integration

 Vercel function adapters (api/)
 ├── route files                  HTTP parsing/status/response boundary
 ├── modules/support/             ticket and device-support operations
 ├── modules/admin/               admin session/authentication
 ├── modules/notifications/       Telegram delivery and reply integration
 └── shared/                      transport and HTTP primitives
```

The browser owns personal financial data and operates without the server. The API is intentionally limited to optional support/admin features and must not become a dependency for normal accounting. `api/` files are thin Vercel adapters; reusable operations belong in a bounded module, and shared transport helpers belong in `api/shared/`. Database schema changes remain versioned SQL in `db/migrations/`.

## Conventions

- Keep modules cohesive by capability and avoid importing another module's private implementation. A capability that needs another module should use a small exported operation.
- Keep persistence, presentation, and transport separate. UI rendering belongs to the client; migrations belong in `db/migrations/`; API route files validate/translate HTTP and delegate.
- Preserve the existing local data and encrypted-backup formats. Type changes must not alter storage keys, serialized shapes, or encryption behavior without an explicit migration and compatibility test.
- Keep Vercel's project root at `ios-webapp/`. The static PWA build does not bundle or rewrite its source files; routes in `api/` remain platform-detected functions.

## JavaScript to TypeScript, incrementally

A complete migration is possible without feature loss. TypeScript can be introduced as a compile-time change while preserving the browser runtime, Vercel route contract, storage format, and public APIs. Rewriting the entire client at once would create unnecessary regression risk, so migration should proceed at feature boundaries. The current stage and detailed phase-by-phase checklist are in [`docs/typescript-migration-plan.md`](docs/typescript-migration-plan.md).

`api/health.ts` plus `src/client/currency-converter.ts`, `src/client/jalali-picker.ts`, and `src/client/bank-cards.ts` establish the API/client TypeScript paths. `src/client/persisted-models.d.ts` adds compile-time-only contracts for persisted state, backups, and encryption envelopes; compatibility fixtures and profile tests cover legacy/current local state and both JSON backup generations without changing runtime serialization. `src/client/browser-boundaries.d.ts` describes the shared `AppStore`, `AppI18n`, and account/card contracts; the Jalali picker consumes the shared i18n interface. `npm run typecheck` checks both configurations, and the build emits typed client scripts to `public/js/` while preserving their classic-script APIs. The pure bank-card catalogue/formatting and motivation calculation helpers now join the migrated client modules, and `secure-storage.ts` now owns the existing encrypted-at-rest/backup implementation with the original envelopes and cryptographic parameters. Next is a bounded store-normalization/types slice with fixture-backed read/write round trips; the large UI controller remains JavaScript.

Do not enable broad `checkJs` on the legacy client as a shortcut: it has implicit browser globals and a large script-based integration surface. Type each migrated module explicitly and increase strict coverage as the boundaries become typed. TypeScript source must be compiled to browser JavaScript; never point Safari at `.ts` files.
