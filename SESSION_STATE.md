# Session State - Accounting Assistant Migration

## Current Branch
`arena/7e2d8f1a-accounting-assistant` (active), branched from `5d5acc3f7ecb568806f769bc0550de1b76037e86` of main

## Completed Work
- Phase 1-3: Backend (FastAPI/SQLite) + Frontend (React Vite) complete, all endpoints tested
- Phase 4: Data migration (backup import/export) complete, committed `be8c98e`
- Phase 5: Drag-and-drop reordering complete, committed `5d073a7`
  - `sort_order` column added to Transaction model with DB index
  - `TransactionReorder` schema + `reorder_transactions()` CRUD function
  - `POST /transactions/reorder` API endpoint tested end-to-end (3 txns reordered 3,1,2 → verified)
  - Frontend `transactionApi.reorder()` method added
  - Transactions.jsx rewritten with drag-and-drop cards:
    - Drag only from 6-dot handle; card body scrolls page
    - Shadow copy with tilt (3deg) + lower opacity (0.55) on drag
    - Detach on drag; no page scroll during drag (body overflow hidden)
    - Sort toggle buttons (date/manual) below filter buttons
    - "بازنشانی ترتیب" (Reset Order) button in manual mode
    - RTL-friendly layout, Persian locale support
  - i18n strings added to en.json and fa.json
  - Production build verified (436.77 kB JS, 20.30 kB CSS)

## Running Servers
- Backend: port 8000 (uvicorn, SQLite DB at backend/accounting.db)
- Frontend dev server: port 3000 (vite, proxies /api to backend)

## Remaining Work
- Production deployment
- Testing
- Polish

## Key Files
- backend/app/api/transactions.py — transaction endpoints incl. /reorder
- backend/app/crud/transactions.py — CRUD incl. reorder_transactions()
- backend/app/models.py — Transaction model with sort_order
- backend/app/schemas.py — TransactionReorder schema
- frontend/src/services/api.js — transactionApi.reorder()
- frontend/src/pages/Transactions.jsx — drag-and-drop card UI
- frontend/src/i18n/en.json, fa.json — new sort/reset strings