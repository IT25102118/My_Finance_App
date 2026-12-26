# Changelog

All notable changes to **My Finance** are documented in this file using [Conventional Commits](https://www.conventionalcommits.org/).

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
