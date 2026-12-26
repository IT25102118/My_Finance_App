# Progress Log — My Finance

Tracks completed milestones, test results, Git commits, known issues, and next steps.

## Phase 00 — Repository Verification
- **Status**: Completed
- **Summary**: Verified Git (`2.56.1`), Node (`v26.13.1`), npm (`11.20.0`), GitHub CLI auth (`IT25102118`), cloned `https://github.com/IT25102118/My_Finance_App.git` into `C:\Finance App`. Confirmed `main` branch is unprotected.

## Phases 01–07 — Initial Full Implementation
- **Status**: Completed & Pushed (`922052ea8871f0aa28a4877d08a3f8caa3738f15`)
- **Summary**: All 7 milestone commits delivered foundation, Emerald Finance Dark/Light themes, Inter & Noto Sans Sinhala fonts, EN/SI localization, minor-unit ledger engine, 16-table Supabase schema + RLS, credit cards, loans, budgets, savings goals, encrypted Dexie vault, sync queue, backup/restore, PWA, reminders, reports, Excel/PDF exports, and initial automated tests.

## Phase 08 — Verification, Security Audit & Stabilization
- **Status**: Completed & Verified Locally (live Supabase & GitHub Actions `workflow` scope still pending user action)
- **Local Verification Results**:
  - `npm.cmd run lint`: **PASS** (0 errors, 0 warnings)
  - `npm.cmd run typecheck`: **PASS** (0 errors)
  - `npm.cmd run test`: **PASS** (4/4 files, 17/17 tests)
  - `npm.cmd run build`: **PASS** (`dist/sw.js`, `dist/manifest.webmanifest`, 100 precached assets, `jspdf@4.2.1`)
  - `npm.cmd run test:e2e`: **PASS** (6/6 Playwright tests in real Google Chrome across `1440×900`, `768×1024`, and `390×844` — full ledger scenario, edit/delete recalculation, credit cards, loans, budgets, savings goals, reminders, EN/SI, Dark/Light, offline navigation, PIN setup & reload unlock)
  - Visual screenshot audit: **20 screenshots**, **0 horizontal overflows**, **0 console errors**, **0 page errors**
- **Key Fixes**:
  - Upgraded `jspdf` to `4.2.1` (eliminated critical CVEs).
  - Hardened SQL migration `20261226000003_security_and_sync_hardening.sql` (real allowlisted upsert in `apply_sync_operation`, `FOR UPDATE` balance check in `create_atomic_transfer`, atomic `record_credit_card_payment`).
  - Added `CRON_SECRET` bearer authorization to `supabase/functions/send-reminders`.
  - Fixed memory cleanup on `signOut()`, UUID collision risk in default wallets/categories, loan delete cascade, and `forceOverwrite` conflict resolution.
  - Fixed Tailwind v3 RGB CSS variable opacity syntax for sharp Emerald Finance tinted borders/badges across Dark & Light themes.
  - Localized transaction type labels (`src/utils/txLabels.ts`), moved toasts to `bottom-right`, improved mobile KPI label wrapping and transfer copy/toasts.

## Remaining Blockers / User Actions Required
1. **GitHub Actions CI**: Active `gh` token for `IT25102118` still lacks `workflow` scope (`gist, read:org, repo`). Run `gh auth refresh -h github.com -s workflow` in your terminal, then move `docs/ci-workflow.yml` to `.github/workflows/ci.yml` and push.
2. **Live Supabase Project**: Backend RLS, cross-user isolation, multi-device sync, and Web Push scheduling have **NOT** been live-tested yet. Follow `docs/DEPLOYMENT.md` to connect a free-tier Supabase project and run the verification checklists.
3. **Node.js LTS**: Local machine runs Node `v26.13.1` (non-LTS). Recommended for production/CI: **Node 22 LTS** or **24 LTS**.
4. **Remaining Major Dependency Audits**: `zod` (v4), `i18next` (v27), and `exceljs` transitive `unzipper`/`uuid` remain flagged (no non-breaking patch yet; `exceljs` only generates `.xlsx` in browser and never unzips untrusted files).
