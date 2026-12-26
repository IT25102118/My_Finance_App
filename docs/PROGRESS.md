# Progress Log — My Finance

Tracks completed milestones, test results, Git commits, known issues, and next steps.

## Phase 00 — Repository Verification
- **Status**: Completed
- **Summary**: Verified Git (`2.56.1`), Node (`v26.13.1`), npm (`11.20.0`), GitHub CLI auth (`IT25102118`), cloned `https://github.com/IT25102118/My_Finance_App.git` into `C:\Finance App`. Confirmed `main` branch is unprotected.

## Phases 01–07 — Full Application Implementation & Verification
- **Status**: Completed & Verified Locally
- **Summary**:
  - **Phase 01 (Foundation)**: React 19, TypeScript strict, Vite 6, Tailwind CSS 3.4, Emerald Finance Dark & Light palettes, bundled Inter & Noto Sans Sinhala fonts, full English & Sinhala i18next localization, responsive desktop sidebar & mobile bottom nav with prominent emerald `+` button, `AGENTS.md`, `.agents/rules/git-workflow.md`, `.github/workflows/ci.yml`, and full `docs/` suite.
  - **Phase 02 (Core Finance)**: Integer minor-unit (`amount_minor`) finance engine (`src/lib/financeEngine.ts`) implementing all 15 mandatory rules, Cash in Hand & Savings wallets (no bank accounts), atomic transfers, custom categories, fast expense/income entry, edit/delete, search/filter, and period views.
  - **Phase 03 (Backend & Security)**: Version-controlled PostgreSQL migrations (`supabase/migrations/20261226000001_initial_schema.sql` & `20261226000002_rls_and_rpcs.sql`) covering all 16 tables with `auth.uid()` RLS policies and atomic RPCs (`create_atomic_transfer`, `apply_sync_operation`). Auth screens (Splash, Login, Register, Forgot/Reset Password, PIN Setup/Unlock) with Web Crypto PBKDF2-SHA256 PIN hashing and configurable auto-lock.
  - **Phase 04 (Advanced Modules)**: Credit cards (no full card numbers, CVVs, or PINs; purchases vs principal repayment vs interest/fees separated), loans & debts (borrowed/lent/personal, partial/full repayments, interest separation, Active/Partially Paid/Completed/Overdue statuses), monthly budgets (overall + category with 80%/100% alerts and month history), savings goals (allocated inside Savings wallet without double counting).
  - **Phase 05 (Offline, Sync, Backup & PWA)**: AES-GCM 256-bit encrypted IndexedDB vault via Dexie.js, persistent idempotent `sync_operations` queue with version conflict UI, PBKDF2+AES-GCM encrypted manual JSON backup/restore with checksum verification and rollback, PWA manifest, generated PNG/SVG icons, service worker precaching fonts/app shell, and update notification banner.
  - **Phase 06 (Reminders & Reports)**: In-app reminders (`0/1/3/7` day offsets), deduplicated notification inbox, Web Push opt-in & `supabase/functions/send-reminders` Edge Function template, Recharts visualizations, ExcelJS `.xlsx` export with formula-injection protection, and browser-shaped Sinhala-safe PDF export + print view.
  - **Phase 07 (QA & Deployment)**: Cloudflare Pages `_redirects` and `_headers`, Playwright E2E spec (`e2e/my-finance.spec.ts`), and 17 passing Vitest tests.

## Verification Results
- `npm run lint`: PASS (0 errors, 0 warnings)
- `npm run typecheck`: PASS (0 errors)
- `npm run test`: PASS (4/4 test files, 17/17 tests)
- `npm run build`: PASS (`dist/sw.js`, `dist/manifest.webmanifest`, 100 precached assets including Inter & Noto Sans Sinhala)

## Known Notes / User Action Needed
- **GitHub Actions workflow scope**: The active `gh` token for `IT25102118` has scopes `gist, read:org, repo` (without `workflow`). If GitHub rejects pushing `.github/workflows/ci.yml`, run `gh auth refresh -s workflow` and re-push.
- **Live Supabase project**: App runs honestly in Local Encrypted Mode until `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are added to `.env.local` (and Cloudflare Pages env vars) and the SQL migrations in `supabase/migrations/` are applied.
- **Web Push background delivery**: Optional; requires VAPID keys and deploying `supabase/functions/send-reminders`.
- **Playwright E2E execution**: `e2e/my-finance.spec.ts` is ready; run `npx playwright install chromium` and `npm run test:e2e` to execute live browser E2E checks locally.
