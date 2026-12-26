# Changelog

All notable changes to **My Finance** are documented in this file using [Conventional Commits](https://www.conventionalcommits.org/).

## [1.0.0] - 2026-12-26

### Added
- Phase 01: Project foundation, Emerald Finance design system, Dark/Light themes, Inter & Noto Sans Sinhala fonts, English & Sinhala localization, responsive navigation, documentation suite, Git workflow rules, and CI workflow.
- Phase 02: Integer minor-unit finance engine (`src/lib/financeEngine.ts`), wallets (Cash in Hand & Savings), atomic transfers, custom categories, fast transaction entry, edit/delete, search/filter, and period history.
- Phase 03: Supabase PostgreSQL SQL migrations with RLS (`auth.uid()`), atomic RPC functions, auth screens (login, register, forgot/reset password), and PBKDF2-protected 6-digit App PIN lock.
- Phase 04: Credit cards (no sensitive card numbers/CVV/PIN), loans & debts with interest separation, monthly budgets with 80%/100% alerts, and savings goals allocated inside the Savings wallet.
- Phase 05: Encrypted IndexedDB vault (AES-GCM 256-bit via Web Crypto), persistent idempotent sync queue with conflict detection, encrypted JSON backup/restore with rollback, and installable PWA manifest & service worker.
- Phase 06: In-app payment reminders, Web Push subscription manager & Supabase Edge Function template, comprehensive financial reports, Recharts visualizations, ExcelJS `.xlsx` export with formula-injection protection, and Sinhala-safe PDF export.
- Phase 07: Comprehensive unit/integration tests for all 15 mandatory business rules, cross-user RLS verification checklist, responsive Playwright E2E tests, Cloudflare Pages deployment config (`public/_redirects`, `public/_headers`), and updated documentation.
