# Progress Log — My Finance

Tracks completed milestones, test results, Git commits, known issues, and next steps.

## Production Go-Live Summary (2026-12-27)
- **Live Production URL**: https://my-finance-app-4yq.pages.dev (Cloudflare Pages Free, project `my-finance-app`)
- **Supabase Backend**: `my-finance` (`eifljkuqkyejuipgpjcc`), org `My Finance` (`dkmrviqznpzflfpmzznj`), region **Mumbai (`ap-south-1`)**, **Free tier**, Postgres `17.12` (`ACTIVE_HEALTHY`)
- **SQL Migrations**: **5/5 applied** (`20261226000001` through `20261227000005_drop_legacy_sync_rpc.sql`)
- **Auth Configuration**: `site_url` = `https://my-finance-app-4yq.pages.dev`, redirect URLs configured via `supabase/config.toml` (`enable_confirmations = true`, `enable_signup = true` until owner account is registered)
- **Edge Function**: `send-reminders` deployed with `CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (`401` no-auth, `401` wrong-auth, `405` GET, `200` valid bearer)
- **Live Security & Sync Tests**:
  - **20/20 PASSED** (`scripts/verify-live-rls.mjs`): 2 default wallets, sync upsert, duplicate `operation_id`, version conflict, 12/12 RLS tables `leaked=0`, cross-user force-overwrite & FK probing blocked, negative amount & overdraft transfer rejected
  - **Live multi-device sync & PK-hijack test PASSED**: identical default wallets, duplicate default wallet blocked by `uq_wallets_default_per_kind`, cross-user PK hijack using attacker's own wallet blocked by RLS `USING` expression, Cash = Rs. 75,000 / Savings = Rs. 20,000 converged identically across 2 clients, all synthetic test users deleted
- **Live Production Smoke Test (Chrome)**: HTTPS `200`, security headers verified (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`), SPA routes `/transactions`, `/reports`, `/settings` return `200`, `manifest.webmanifest`, `sw.js` (`Cache-Control: public, max-age=0, must-revalidate`), `sw-push.js` return `200`, `SW_REGISTRATIONS=1`, `0` console/page errors
- **Local Verification Suite**: `lint` **PASS**, `typecheck` **PASS**, Vitest **18/18 PASS**, Playwright E2E **6/6 PASS** (Desktop/Tablet/Mobile), `build` **PASS** (`101` precached assets)
- **Cost Target**: **\$0 / month** (Cloudflare Pages Free + Supabase Free)

## Remaining Actions / Deferred Items
1. **Register your personal owner account** on https://my-finance-app-4yq.pages.dev, confirm your email, then disable **Allow new users to sign up** in Supabase Auth (`enable_signup = false`).
2. **GitHub Actions CI (temporarily deferred)**: Add `workflow` scope (`gh auth refresh -h github.com -s workflow`) when ready to move `docs/ci-workflow.yml` → `.github/workflows/ci.yml`.
3. **Daily reminder cron schedule (optional)**: Add a `pg_cron` job in Supabase Dashboard calling `https://eifljkuqkyejuipgpjcc.supabase.co/functions/v1/send-reminders` with `Authorization: Bearer <CRON_SECRET>` from `.env.push.secrets` (and Web Push delivery dispatch for stored `push_subscriptions` if you want OS-level background push beyond the in-app notification inbox).
4. **Physical Android PWA install test**: Open https://my-finance-app-4yq.pages.dev in Android Chrome and install to Home screen.
5. **Cloudflare Pages Git auto-deploy (optional)**: Right now production deploys via `npx.cmd wrangler pages deploy dist --project-name=my-finance-app --branch=main`. You can optionally link GitHub repo `IT25102118/My_Finance_App` inside Cloudflare Dashboard with env vars `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_WEB_PUSH_VAPID_PUBLIC_KEY` and `NODE_VERSION=22` for automatic Git-triggered rebuilds.
6. **Residual dependency advisories**: `exceljs@4.4.0` transitive `unzipper <= 0.12.4` (high, Zip Slip on unzip) and `uuid < 11.1.1` (moderate); app only generates `.xlsx` client-side (`writeBuffer()`).
