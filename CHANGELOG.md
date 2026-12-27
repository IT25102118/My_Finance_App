# Changelog

All notable changes to **My Finance** are documented in this file using [Conventional Commits](https://www.conventionalcommits.org/).

## [1.0.3] - 2026-12-27 (Go-Live — Supabase Mumbai & Cloudflare Pages Free)

### Deployed & Verified Live
- Provisioned free-tier Supabase organization **`My Finance`** and project **`my-finance`** (`eifljkuqkyejuipgpjcc`) in **Mumbai (`ap-south-1`)**, Postgres `17.12`.
- Applied all 5 SQL migrations (`20261226000001`–`20261227000005`), including dropping legacy 6-arg `apply_sync_operation` overload caught during live multi-device testing.
- Passed **20/20** live two-user RLS isolation, FK ownership, idempotency, conflict, negative-amount, and overdraft transfer tests, plus live multi-device sync & cross-user PK hijack tests.
- Deployed `send-reminders` Edge Function with `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `CRON_SECRET`; verified `401` (unauth/wrong secret), `405` (GET), and `200` (valid bearer).
- Deployed production bundle to **Cloudflare Pages Free**: **https://my-finance-app-4yq.pages.dev**.
- Verified HTTPS, security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Permissions-Policy`), SPA routing (`/transactions`, `/reports`, `/settings`), PWA manifest, `sw.js`, `sw-push.js`, service worker registration, and 0 console/page errors.
- Configured Supabase production `site_url` and `additional_redirect_urls` via `supabase/config.toml`.

## [1.0.2] - 2026-12-26 (Phase 09 — Cloud Integration & Production Hardening)

### Fixed & Hardened
- Resolved `zod` (high) and `i18next` (moderate) advisories cleanly via `zod@4.6.7`, `i18next@27.2.17`, and `react-i18next@18.0.5`. Avoided `npm audit fix --force` downgrade trap on `exceljs`.
- Added `supabase/migrations/20261226000004_ledger_invariants_and_ownership.sql` with `assert_owned_fk()` ownership verification, transfer balance & positive-amount checks inside `apply_sync_operation`, cross-user force-overwrite denial, and partial UNIQUE index preventing duplicate default Cash/Savings wallets.
- Implemented bidirectional sync (`pullRemoteDataset`) in `src/services/syncService.ts` with protected pending/conflict records and default wallet deduplication by `kind`.
- Added persistent PIN brute-force rate limiting in `src/stores/authStore.ts` & `src/features/auth/AuthScreens.tsx` (5 failures → 30s cooldown, 10+ → 5m cooldown, persisted in Dexie).
- Added `public/sw-push.js` imported into Workbox SW for Web Push display and same-origin click navigation.
- Updated `docs/ci-workflow.yml` to use Node 22 LTS and include Playwright E2E checks.
- Created gitignored `.env.local` placeholder for user's Supabase credentials.

## [1.0.1] - 2026-12-26 (Phase 08 — Verification & Stabilization)

### Fixed & Hardened
- Upgraded `jspdf` from `3.x` to `4.2.1` to eliminate critical security advisories.
- Added `supabase/migrations/20261226000003_security_and_sync_hardening.sql`: row-locked balance check in `create_atomic_transfer`, atomic `record_credit_card_payment` RPC, and real allowlisted user-scoped upserts in `apply_sync_operation` with `p_force_overwrite`.
- Secured `supabase/functions/send-reminders` with constant-time `Authorization: Bearer <CRON_SECRET>` validation.
- Reset in-memory Zustand financial state on `signOut()` to prevent cross-account memory leakage.
- Replaced `userId.slice(0,8)` default wallet/category IDs with full random UUIDs (`createId()`) to prevent PostgreSQL PK collisions.
- Cascade soft-deleted linked loan transactions when deleting a loan record.
- Replaced magic `baseVersion: 999999` conflict hack with explicit `forceOverwrite` flag.
- Fixed Tailwind v3 CSS-variable opacity syntax using RGB channel variables (`rgb(var(--*-rgb) / <alpha-value>)`) so all Emerald Dark/Light tinted borders and badges render cleanly.
- Moved toast container to `bottom-right` so toasts never obstruct header controls.
- Translated transaction type labels (`loan_received`, `transfer`, etc.) in Dashboard, History, and Reports; polished transfer placeholder & toast wording; added read-only type badge when editing linked ledger entries.
- Added `"engines": { "node": ">=22.12.0" }` and expanded Playwright E2E suite across desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`) Chrome.

## [1.0.0] - 2026-12-26

### Added
- Phase 01: Project foundation, Emerald Finance design system, Dark/Light themes, Inter & Noto Sans Sinhala fonts, English & Sinhala localization, responsive navigation, documentation suite, Git workflow rules, and CI workflow.
- Phase 02: Integer minor-unit finance engine (`src/lib/financeEngine.ts`), wallets (Cash in Hand & Savings), atomic transfers, custom categories, fast transaction entry, edit/delete, search/filter, and period history.
- Phase 03: Supabase PostgreSQL SQL migrations with RLS (`auth.uid()`), atomic RPC functions, auth screens (login, register, forgot/reset password), and PBKDF2-protected 6-digit App PIN lock.
- Phase 04: Credit cards (no sensitive card numbers/CVV/PIN), loans & debts with interest separation, monthly budgets with 80%/100% alerts, and savings goals allocated inside the Savings wallet.
- Phase 05: Encrypted IndexedDB vault (AES-GCM 256-bit via Web Crypto), persistent idempotent sync queue with conflict detection, encrypted JSON backup/restore with rollback, and installable PWA manifest & service worker.
- Phase 06: In-app payment reminders, Web Push subscription manager & Supabase Edge Function template, comprehensive financial reports, Recharts visualizations, ExcelJS `.xlsx` export with formula-injection protection, and Sinhala-safe PDF export.
- Phase 07: Comprehensive unit/integration tests for all 15 mandatory business rules, cross-user RLS verification checklist, responsive Playwright E2E tests, Cloudflare Pages deployment config (`public/_redirects`, `public/_headers`), and updated documentation.
