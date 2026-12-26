# Architecture — My Finance

## High-Level Layers
```text
React UI (Tailwind + Emerald Design System + i18next)
        │
        ▼
State Layer (Zustand finance/auth/ui stores + TanStack Query)
        │
        ├── Pure Financial Engine (src/lib/financeEngine.ts — integer minor units)
        ├── Encrypted Local Vault (Dexie.js IndexedDB + Web Crypto AES-GCM / PBKDF2)
        ├── Sync Engine (idempotent sync_operations queue + version conflict detection)
        ├── Export Engine (ExcelJS formula-safe XLSX + Browser-shaped html2canvas/jsPDF PDF)
        └── Supabase Client (Auth + PostgreSQL + RLS + RPC + Edge Functions)
```

## Key Technical Decisions
1. **Integer Minor Units (`amount_minor`)**: Every LKR amount is stored as integer cents (e.g. `Rs. 1,250.50` = `125050`) in both TypeScript and PostgreSQL `BIGINT`. Eliminates IEEE-754 floating-point drift.
2. **Ledger-Derived Balances**: Balances for Cash, Savings, Credit Cards, Loans, Budgets, and Net Worth are computed deterministically from opening balances and non-deleted transactions. Editing or deleting any transaction immediately reconciles every metric.
3. **Sinhala PDF Rendering**: Built-in jsPDF Helvetica/Type1 fonts cannot shape complex Indic/Sinhala ligatures (e.g. kombuwa reordering, hal kirima, yansaya, rakaransaya). Therefore, PDF export renders a dedicated print-styled HTML report with locally bundled `Noto Sans Sinhala` through the browser's native HarfBuzz/DirectWrite shaper, captures high-DPI pages with `html2canvas` into `jsPDF` for direct `.pdf` download, AND supports `window.print()` with `@media print` CSS for crisp vector PDF printing.
4. **Offline-First Vault Encryption**: All financial records in IndexedDB are encrypted with AES-GCM (256-bit) using a Data Encryption Key (DEK) derived/unwrapped via PBKDF2 (SHA-256, 120,000 iterations, random 16-byte salt). Only non-sensitive UI preferences (theme, language) live in `localStorage`.
5. **Graceful Unconfigured Mode**: When `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are absent, the app operates explicitly in Local Encrypted Mode and displays a clear status banner rather than pretending to sync to a server.
6. **Project Structure**: Matches the suggested layout cleanly (`src/app`, `src/components/{ui,layout,shared}`, `src/features/*`, `src/lib`, `src/services`, `src/stores`, `src/types`, `src/utils`, `src/i18n/locales/{en,si}`, `src/styles`, `src/tests`, `supabase/{migrations,functions}`, `e2e/`, `docs/`).
