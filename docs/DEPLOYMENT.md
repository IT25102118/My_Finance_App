# Deployment Guide — Cloudflare Pages + Supabase (Free Tier)

## 1. Supabase Setup (Free Tier)
1. Create a new project at [supabase.com](https://supabase.com).
2. Run the SQL migrations in order from `supabase/migrations/` via the Supabase SQL Editor or Supabase CLI (`supabase db push`).
3. Under **Authentication → Providers**, enable Email/Password and configure email confirmation and redirect URLs (your Cloudflare Pages URL + `http://localhost:5173`).
4. Under **Settings → API**, copy **Project URL** and **anon/public key** (NEVER copy the `service_role` key into frontend env vars).
5. Optional Web Push: generate VAPID keys (`npx web-push generate-vapid-keys`), set `VAPID_PUBLIC_KEY` & `VAPID_PRIVATE_KEY` as Supabase Edge Function secrets, and deploy `supabase/functions/send-reminders`.

## 2. Cloudflare Pages Deployment (Free Tier)
1. Connect GitHub repository `IT25102118/My_Finance_App` to Cloudflare Pages.
2. Build settings:
   - Framework preset: `Vite`
   - Build command: `npm run build`
   - Output directory: `dist`
3. Environment variables (Production & Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_WEB_PUSH_VAPID_PUBLIC_KEY` (optional)
4. `public/_redirects` handles SPA client-side routing (`/* /index.html 200`).
5. `public/_headers` enforces security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, cache control for service worker).

## 3. Free-Tier Limits Note
- Supabase Free Tier: 500 MB database, 50,000 MAUs, projects may pause after 7 days of inactivity.
- Cloudflare Pages Free Tier: unlimited static requests, 500 builds/month.
- GitHub Actions Free Tier: 2,000 minutes/month on private repos, unlimited on public repos.
