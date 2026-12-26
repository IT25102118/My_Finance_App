# Security Architecture — My Finance

## Authentication & Authorization
- Supabase email/password authentication with email verification and password reset flows.
- Row Level Security (RLS) enabled on every PostgreSQL table using `auth.uid() = user_id`.
- Cross-user reads, inserts, updates, and deletes are denied at the database engine level.
- Service-role keys are NEVER included in frontend code or `VITE_*` variables.

## Local App PIN & Encrypted Vault
- The 6-digit App PIN is an **additional local lock layer**, NOT a substitute for server authentication.
- Plaintext PINs and passwords are never persisted.
- Key derivation uses Web Crypto **PBKDF2 (SHA-256, 120,000 iterations, random 16-byte salt)**.
- Financial records stored in IndexedDB (`Dexie.js`) are encrypted using **AES-GCM (256-bit)** with a fresh 12-byte random IV per write.
- Auto-lock triggers after inactivity (configurable: 1, 5, 15, 30 min, or disabled) and on app cold start when enabled.
- `localStorage` stores only non-sensitive UI preferences (`theme`, `language`, UI flags).

## Sensitive Data Controls
- Credit cards store only nickname, optional last 4 digits, limit, statement/due dates, and balances — NEVER full card numbers, CVVs, or PINs.
- Spreadsheet exports (`.xlsx`) sanitize formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) with a leading `'` to prevent CSV/Excel formula injection.
- Encrypted manual JSON backups use PBKDF2 + AES-GCM with a user-chosen passphrase.
- `.gitignore` excludes `.env*`, secrets, keys, backups, `.xlsx`, `.pdf`, `.csv`, and database dumps.

## Transport & Deployment Headers
- HTTPS enforced in production via Cloudflare Pages.
- `public/_headers` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and a conservative `Permissions-Policy`.

## Web Push Limitations
- Browser notifications require explicit user-initiated permission.
- Background push delivery depends on OS/browser support, device battery policies, internet connectivity, and free-tier Edge Function scheduling limits. Notifications cannot be guaranteed while offline or when permissions are disabled.
