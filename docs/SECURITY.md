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
| Dependency Audit (`npm audit --omit=dev`) | Partially Mitigated | Upgraded `jspdf` to `4.2.1` (resolved **critical** CVEs). Remaining transitive advisories: `exceljs` → `unzipper <= 0.12.4` (high, Zip Slip on unzip — app only **generates** `.xlsx` client-side, never unzips untrusted files), `uuid < 11.1.1` (moderate), `i18next < 26.3.4` (moderate, breaking major), `zod < 4.6.6` (high, breaking major). Plan major upgrades separately. |
| Secret Leakage | Verified Clean | Zero hardcoded secrets, tokens, or `.env` files in repository. |
| Live Supabase & Multi-Device Sync | **NOT YET VERIFIED** | Requires user-configured free-tier Supabase project. |

## Web Push Limitations
- Browser notifications require explicit user-initiated permission.
- Background push delivery depends on OS/browser support, device battery policies, internet connectivity, and free-tier Edge Function scheduling limits. Notifications cannot be guaranteed while offline or when permissions are disabled.
