# Deployment Guide — Cloudflare Pages + Supabase (Free Tier)

## 1. Create a New Free-Tier Supabase Project
1. Go to [supabase.com](https://supabase.com), sign in, and click **New Project** (Free tier — \$0/month).
2. Choose a strong database password (keep it in your password manager — never paste it into chat or Git) and select the closest region (e.g. **ap-south-1 Mumbai** or **ap-southeast-1 Singapore** for low latency from Sri Lanka).
3. Wait for project provisioning to complete.

## 2. Apply SQL Migrations (In Exact Order)
Open **SQL Editor → New Query** in Supabase Dashboard and run each migration file in order:
1. `supabase/migrations/20261226000001_initial_schema.sql`
   - Creates all 16 tables (`profiles`, `user_settings`, `wallets`, `categories`, `credit_cards`, `loans`, `transactions`, `transaction_entries`, `loan_payments`, `budgets`, `savings_goals`, `savings_allocations`, `reminders`, `notifications`, `push_subscriptions`, `sync_operations`), UUID PKs, `BIGINT` minor units, check constraints, indexes, and `updated_at` triggers.
2. `supabase/migrations/20261226000002_rls_and_rpcs.sql`
   - Enables Row Level Security (`auth.uid()`) on all 16 tables, adds `handle_new_user()` bootstrap trigger, and initial RPCs.
3. `supabase/migrations/20261226000003_security_and_sync_hardening.sql`
   - Hardens `create_atomic_transfer` with `FOR UPDATE` row locking and server-side balance validation, adds `record_credit_card_payment` atomic RPC, and upgrades `apply_sync_operation` to perform allowlisted user-scoped upserts/deletes with idempotency and optimistic version conflict detection.
4. `supabase/migrations/20261226000004_ledger_invariants_and_ownership.sql`
   - Enforces `assert_owned_fk()` ownership verification on all referenced foreign keys, positive-amount and locked transfer balance checks inside `apply_sync_operation`, cross-user force-overwrite denial, and partial UNIQUE index preventing duplicate default Cash/Savings wallets.

### Restricting Public Signups (Personal-Use Hardening)
After creating your personal owner account and confirming your email:
1. Go to **Supabase Dashboard → Authentication → Providers / Settings**.
2. Disable **Allow new users to sign up** so strangers cannot create accounts on your personal instance.

*(Alternative using CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.)*

## 3. Configure Authentication & Redirect URLs
1. In **Authentication → Providers → Email**: ensure **Email** provider is enabled and **Confirm email** is enabled.
2. In **Authentication → URL Configuration**:
   - **Site URL**: `https://<your-pages-domain>.pages.dev`
   - **Redirect URLs**:
     - `http://localhost:5173/**`
     - `http://127.0.0.1:5173/**`
     - `https://<your-pages-domain>.pages.dev/**`

## 4. Configure Local Environment Variables (`.env.local`)
Copy `.env.example` to `.env.local` (NEVER commit `.env.local`):
```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-or-publishable-key>
# Optional — only for server-triggered Web Push:
VITE_WEB_PUSH_VAPID_PUBLIC_KEY=<your-vapid-public-key>
```
**SECURITY**: Never place a `service_role` key in any `VITE_*` variable or frontend file.

## 5. Verify Live Cross-User RLS Isolation
Before declaring cloud mode production-ready:
1. Create two test users (User A and User B) via the app's Registration page.
2. User A adds a wallet transfer, transaction, credit card, loan, budget, savings goal, and reminder.
3. Sign in as User B and query every table via the Supabase JS client (or REST API with User B's JWT).
4. Confirm User B receives `0` rows from User A across all 16 tables, and that inserting/updating/deleting with User A's `id` or `user_id` is rejected by PostgreSQL RLS.

## 6. Cloud Synchronization Verification Procedure
1. Sign in as the same user on Desktop browser and Android Chrome PWA.
2. Add an expense on Android while offline (`Airplane Mode`); confirm it saves locally with `pending` status.
3. Re-enable connectivity; confirm the sync queue uploads it via `apply_sync_operation` with unique `operation_id`.
4. Confirm re-sending the exact same `operation_id` returns `status: "duplicate"` without creating a second transaction.
5. Modify the same transaction concurrently on both devices before syncing; confirm the server returns `status: "conflict"` and the UI surfaces **Keep Local / Accept Remote**.

## 7. Optional: Web Push & Scheduled Reminders
1. Generate VAPID keys locally: `npx web-push generate-vapid-keys`.
2. Add secrets to Supabase Edge Functions: `supabase secrets set CRON_SECRET=<strong-random-secret> VAPID_PUBLIC_KEY=<pub> VAPID_PRIVATE_KEY=<priv>`.
3. Deploy the Edge Function: `supabase functions deploy send-reminders`.
4. Schedule daily execution via **Supabase → Database → Cron (pg_cron)** using `pg_net` to POST to `https://<project-ref>.supabase.co/functions/v1/send-reminders` with header `Authorization: Bearer <CRON_SECRET>`.
5. Note: Free-tier scheduling and mobile OS battery policies do not guarantee real-time or offline push delivery.

## 8. Deploy Frontend to Cloudflare Pages (Free Tier)
1. Connect GitHub repo `IT25102118/My_Finance_App` in **Cloudflare Dashboard → Workers & Pages → Create**.
2. Build settings:
   - Framework preset: `Vite`
   - Build command: `npm run build`
   - Output directory: `dist`
   - Node version env var: `NODE_VERSION=22` (recommended LTS)
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (and optional `VITE_WEB_PUSH_VAPID_PUBLIC_KEY`) under **Environment variables**.
4. `public/_redirects` handles SPA routing and `public/_headers` sets security headers automatically.

## 9. Node.js Compatibility
- Recommended: **Node.js 22 LTS** or **Node.js 24 LTS** (`"engines": { "node": ">=22.12.0" }`).
- Local development was executed on Node `v26.13.1`, which works cleanly but emits an `ExperimentalWarning` for `localStorage` inside Vitest/jsdom (safely polyfilled in `src/tests/setup.ts`).
