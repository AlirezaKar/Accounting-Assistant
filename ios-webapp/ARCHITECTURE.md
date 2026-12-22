# iOS PWA architecture

Accounting Assistant is a modular monolith deployed from `ios-webapp/`. The PWA owns the ledger and runs offline. Vercel routes expose optional support and administration features within the same project.

| Boundary | Ownership |
| --- | --- |
| `index.html`, `css/`, `sw.js` | Responsive shell, static assets and offline cache |
| `js/app.js` | Feature composition, routing and app lifecycle |
| `js/features/` | Page rendering and UI state for transactions, dashboard, reports, catalog, goals, settings, profiles, support and related features |
| `js/store.js`, `js/i18n.js`, `src/client/` | Local data and backup contracts, translations and typed browser utilities |
| `api/` | Vercel HTTP adapters |
| `server/modules/`, `server/shared/` | Support, admin and notification operations, plus shared HTTP utilities |
| `db/migrations/` | Versioned support database schema |

Feature scripts register factories. The composition root supplies their collaborators and maps routes to renderers. Each feature keeps its UI state inside its factory. Shared UI behavior such as sheet focus, amount entry and dismissible notices lives in the corresponding feature file. Use the store for domain updates and persistence.

The static build copies browser JavaScript and compiles typed utilities into `public/js/`. When adding a browser script, include its versioned URL in both `index.html` and `sw.js` so it works on an offline launch. UI tests evaluate the scripts in shell order.

Keep personal financial data local and preserve persisted formats for existing installs. HTTP adapters validate requests and delegate to the corresponding server capability. Put schema changes in a migration.

Migrations are applied by the deployment, not by a person: `vercel.json` builds with `npm run build && npm run db:migrate -- --deploy`, which applies what is pending during a production build only. Preview builds never change the shared schema, an unreachable database degrades to a warning because the ledger is local-first, and a failing migration fails the build. Handlers still never create tables; `GET /api/health` remains the single place that names missing schema.

## JavaScript to TypeScript, incrementally

A complete migration is possible without feature loss. TypeScript can be introduced as a compile-time change while preserving the browser runtime, Vercel route contract, storage format, and public APIs. Rewriting the entire client at once would create unnecessary regression risk, so migration should proceed at feature boundaries. The current stage and detailed phase-by-phase checklist are in [`docs/typescript-migration-plan.md`](docs/typescript-migration-plan.md).

`api/health.ts` plus `src/client/currency-converter.ts`, `src/client/jalali-picker.ts`, and `src/client/bank-cards.ts` establish the API/client TypeScript paths. `src/client/persisted-models.d.ts` adds compile-time-only contracts for persisted state, backups, and encryption envelopes; compatibility fixtures and profile tests cover legacy/current local state and both JSON backup generations without changing runtime serialization. `src/client/browser-boundaries.d.ts` describes the shared `AppStore`, `AppI18n`, and account/card contracts; the Jalali picker consumes the shared i18n interface. `npm run typecheck` checks both configurations, and the build emits typed client scripts to `public/js/` while preserving their classic-script APIs. The pure bank-card catalogue/formatting and motivation calculation helpers now join the migrated client modules, and `secure-storage.ts` now owns the existing encrypted-at-rest/backup implementation with the original envelopes and cryptographic parameters. Next is a bounded store-normalization/types slice with fixture-backed read/write round trips; the UI composition root and its feature modules remain JavaScript.

Do not enable broad `checkJs` on the legacy client as a shortcut: it has implicit browser globals and a large script-based integration surface. Type each migrated module explicitly and increase strict coverage as the boundaries become typed. TypeScript source must be compiled to browser JavaScript; never point Safari at `.ts` files.
