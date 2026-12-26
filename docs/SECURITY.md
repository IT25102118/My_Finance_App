# Security Architecture & Phase 08 Audit — My Finance

## Authentication & Authorization
- Supabase email/password authentication with email verification and password reset flows.
- Row Level Security (RLS) enabled on every PostgreSQL table using `auth.uid() = user_id` (`profiles` uses `auth.uid() = id`).
- Cross-user reads, inserts, updates, and deletes are denied at the database engine level.
- Service-role keys are NEVER included in frontend code or `VITE_*` variables.

## Local App PIN & Encrypted Vault
- The 6-digit App PIN is an **additional local lock layer**, NOT a substitute for server authentication.
- Plaintext PINs and passwords are never persisted.
- Key derivation uses Web Crypto **PBKDF2 (SHA-256, 120,000 iterations, random 16-byte salt)**.
- Financial records stored in IndexedDB (`Dexie.js`) are encrypted using **AES-GCM (256-bit)** with a fresh 12-byte random IV per write.
- Auto-lock triggers after inactivity (configurable: 1, 5, 15, 30 min, or disabled) and on app cold start when enabled.
- `localStorage` stores only non-sensitive UI preferences (`theme`, `language`, UI flags).
- On `signOut()`, in-memory Zustand financial state is immediately reset so previous user data cannot linger in memory.

> **Threat Model Note**: The non-extractable Web Crypto `CryptoKey` stored in IndexedDB protects offline backups and casual plaintext inspection, though same-origin XSS could still invoke browser APIs. Maintain strict dependency hygiene and CSP/security headers (`public/_headers`).

## Sensitive Data Controls
- Credit cards store only nickname, optional last 4 digits, limit, statement/due dates, and balances — NEVER full card numbers, CVVs, or PINs.
- Spreadsheet exports (`.xlsx`) sanitize formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) with a leading `'` to prevent CSV/Excel formula injection (CWE-1236).
- Encrypted manual JSON backups use PBKDF2 + AES-GCM with a user-chosen passphrase and SHA-256 integrity checksum.
- `.gitignore` excludes `.env*`, secrets, keys, backups, `.xlsx`, `.pdf`, `.csv`, and database dumps.

## Phase 08 Source-Code Security Audit Summary

| Area | Status | Notes |
|------|--------|-------|
| RLS policies (`auth.uid()`) | Source Reviewed | Enabled on all 16 tables in `20261226000002_rls_and_rpcs.sql`. **Live two-user isolation test pending real Supabase project.** |
| Atomic RPCs & Transfers | Hardened | `20261226000003_security_and_sync_hardening.sql` adds `FOR UPDATE` row lock + server-side balance check to `create_atomic_transfer`, plus `record_credit_card_payment`. |
| Sync `apply_sync_operation` | Fixed | Previously only logged idempotency token on upsert; now executes allowlisted user-scoped upserts/deletes with optimistic version conflict detection and explicit `p_force_overwrite`. |
| Edge Function (`send-reminders`) | Hardened | Now requires constant-time verified `Authorization: Bearer <CRON_SECRET>` header; rejects unauthenticated callers with `401`. |
| Logout Memory Cleanup | Fixed | `authStore.signOut()` now calls `useFinanceStore.getState().resetState()`. |
| PK Collision Risk | Fixed | `createDefaultWallets` / `createDefaultCategories` now use full random UUIDs (`createId()`) instead of `userId.slice(0,8)` prefixes. |
| Dependency Audit (`npm audit --omit=dev`) | Hardened (3 transitive left) | Upgraded `jspdf@4.2.1` (critical CVEs fixed), `zod@4.6.7` (high CVE fixed), `i18next@27.2.17` + `react-i18next@18.0.5` (moderate CVE fixed). Remaining: `exceljs@4.4.0` → `unzipper <= 0.12.4` (high, Zip Slip on unzip) and `uuid < 11.1.1` (moderate). App only **writes** `.xlsx` client-side (`writeBuffer()`), never unzips untrusted archives. Did NOT run `npm audit fix --force` (would downgrade `exceljs` to `1.7.0`). |
| Sync FK Ownership & Ledger Invariants | Hardened (`000004`) | `20261226000004_ledger_invariants_and_ownership.sql` adds `assert_owned_fk()`, positive-amount & transfer balance checks inside `apply_sync_operation`, cross-user `force_overwrite` denial, and partial UNIQUE index preventing duplicate default Cash/Savings wallets. |
| PIN Brute-Force Resistance | Hardened | Failed PIN attempts persist in Dexie `pins` table: 5 failures → 30s lockout; 10+ failures → 5m lockout (survives page reload). |
| Web Push Click Navigation | Hardened | `public/sw-push.js` enforces same-origin relative paths (`startsWith('/') && !startsWith('//')`) preventing open-redirect phishing. |
| Secret Leakage | Verified Clean | Zero hardcoded secrets, tokens, or `.env` files in repository. |
| Live Supabase & Multi-Device Sync | **NOT YET VERIFIED** | Requires user-configured free-tier Supabase project. |

## Web Push Limitations
- Browser notifications require explicit user-initiated permission.
- Background push delivery depends on OS/browser support, device battery policies, internet connectivity, and free-tier Edge Function scheduling limits. Notifications cannot be guaranteed while offline or when permissions are disabled.
