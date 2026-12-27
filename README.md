# Accounting Assistant — iPhone PWA

This repository now develops **one app only**: the offline-first iPhone Progressive Web App in [`ios-webapp/`](ios-webapp/). It is designed for iPhone Safari and Home Screen installation, with a Vercel-hosted static shell and optional serverless feedback/admin endpoints.

## Preview

[Open the live demo on Vercel](https://accounting-assistant-ios-webapp.vercel.app/)

The walkthrough uses sample transactions to show how to record income and expenses, check the ledger, and review the week.

[Watch the walkthrough (MP4)](docs/preview/walkthrough.mp4?raw=true)

https://github.com/user-attachments/assets/be971073-2f7b-43b4-8d42-e1b2e30ffbc8

| Dashboard | Record an expense | Transaction ledger |
| --- | --- | --- |
| ![Mobile dashboard with sample balances](docs/preview/dashboard.png) | ![Expense form filled with a sample utility bill](docs/preview/expense-entry.png) | ![Transaction ledger with sample income and expenses](docs/preview/transactions.png) |

## Develop

Requirements: Node.js 20 or newer.

```bash
npm ci
npm --prefix ios-webapp ci
npm --prefix ios-webapp/tests ci
npm run dev
```

The development server listens on port 8080. `npm run dev:demo` starts the disposable demo mode. Configure optional backend values in `ios-webapp/.env.local`; use `ios-webapp/.env.example` as the reference.

## Verify

```bash
npm run typecheck
npm test
npm run build
npm run test:api # optional: starts embedded Postgres
```

`npm run build` validates the static PWA, service-worker asset versions, JavaScript syntax, TypeScript API routes, Vercel handlers, environment documentation, and migrations, then writes the deployable site to `ios-webapp/public/`.

## Deploy on Vercel

Keep the Vercel project root set to `ios-webapp/`. The existing `vercel.json` builds the static PWA into `public/` and Vercel discovers `api/` functions from the same root. The frontend remains static and offline-capable; the optional database-backed services continue to use Neon when configured. There is no separate desktop or alternate app target.

A production build also applies pending SQL migrations (`npm run db:migrate -- --deploy`), so the Neon schema cannot be left behind the code it serves; preview builds never migrate the shared database. An unreachable database only warns, a failed migration fails the build, and `GET /api/health` always names whatever is still missing. See [`ios-webapp/README_IOS.md`](ios-webapp/README_IOS.md#a-schema-that-is-behind-the-admin-does-not-work-case).

## Storage and recovery

Financial data is stored locally in the browser. The app encrypts its state with AES-256-GCM before writing it to localStorage; the non-extractable device key is held in IndexedDB. Clearing browser data, losing that key, or changing browser profiles/origins can make local data inaccessible. Keep a password-protected JSON backup and its passphrase somewhere safe. There is no passphrase recovery. CSV exports are plaintext, and encryption at rest does not protect data visible in an unlocked app or a compromised device.

## Architecture and migration

See [`ios-webapp/ARCHITECTURE.md`](ios-webapp/ARCHITECTURE.md) for the modular-monolith boundaries and deployment model, and [`ios-webapp/docs/typescript-migration-plan.md`](ios-webapp/docs/typescript-migration-plan.md) for the phased, behavior-preserving migration checklist. The health endpoint, currency conversion, Jalali picker, bank-card helper, motivation engine, and secure-storage module are migrated TypeScript sources; compile-time persisted-state and `AppStore`/`AppI18n` browser-boundary contracts are in place, with fixtures for legacy/current storage and backup formats. The store and remaining client features stay in JavaScript during incremental migration.

For feature descriptions and the optional support inbox details, see [`ios-webapp/README_IOS.md`](ios-webapp/README_IOS.md).
