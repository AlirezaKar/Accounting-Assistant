# Session State - Accounting Assistant Migration

## Current Branch
`arena/7e2d8f1a-accounting-assistant` (active), branched from `5d5acc3f7ecb568806f769bc0550de1b76037e86` of main

## Completed Work
- Phase 1-3: Backend (FastAPI/SQLite) + Frontend (React Vite) complete, all endpoints tested
- Phase 4: Data migration (backup import/export) complete, committed `be8c98e`
- Phase 5: Drag-and-drop reordering complete, committed `5d073a7`
  - `sort_order` column + DB index on Transaction model
  - `TransactionReorder` schema + `reorder_transactions()` CRUD
  - `POST /transactions/reorder` API endpoint (tested end-to-end)
  - Frontend `transactionApi.reorder()` method
  - Transactions.jsx: drag-and-drop cards (6-dot handle only, shadow copy with tilt + opacity, no page scroll, sort toggle below filters, "بازنشانی ترتیب" reset button)
  - i18n strings added (en.json, fa.json)
- Polish (committed `b2a9a11`):
  - 14 backend tests (tests/test_transactions.py), all passing
  - frontend/vercel.json for Vercel deployment
  - backend/Dockerfile + .dockerignore for containerized deployment
  - api.js uses VITE_API_BASE env var with /api fallback
  - SESSION_STATE.md documentation

## Production Deployment
- Frontend: Vercel project `accounting-assistant-frontend` (id: `prj_a0fONsfONM5eMeEX8wKMaSLfHt3z`)
  - Deployment `dpl_DoogsCK6Hz8CvMNRE1tCj2XLdnpr` — status READY/PROMOTED (production)
  - Primary URL: https://accounting-assistant-frontend.vercel.app
  - Aliases: accounting-assistant-frontend-alireza-kalaiee-s-projects.vercel.app, accounting-assistant-fron-git-3ddc73-alireza-kalaiee-s-projects.vercel.app
  - Connected to GitHub repo AlirezaKar/Accounting-Assistant, branch arena/7e2d8f1a-accounting-assistant, rootDirectory: frontend
  - VITE_API_BASE env var configured (empty — needs backend URL)
- Backend: NOT deployed yet. Dockerfile ready at backend/Dockerfile.
  - Needs a Python/PaaS host (Railway, Render, Fly.io, etc.) with persistent storage
  - Set CORS_ORIGINS to the Vercel frontend URL in production
  - Set DEBUG=false, SECRET_KEY, ENCRYPTION_SALT to secure values

## Running Servers (local)
- Backend: port 8000 (uvicorn, SQLite DB at backend/accounting.db)
- Frontend dev: port 3000 (vite, proxies /api to backend)

## Remaining Work
1. Deploy backend to a PaaS (Dockerfile ready at backend/Dockerfile)
2. Set VITE_API_BASE on Vercel to the backend URL
3. Set CORS_ORIGINS on backend to https://accounting-assistant-frontend.vercel.app
4. Custom domain (optional)

## Git State
- Branch pushed to origin: arena/7e2d8f1a-accounting-assistant (commit b2a9a11)
- Working tree clean