# My Finance — Personal Finance Management System

**Live Production App**: [https://my-finance-app-4yq.pages.dev](https://my-finance-app-4yq.pages.dev) *(Cloudflare Pages Free + Supabase Free, Mumbai `ap-south-1`)*

A production-ready, zero-cost, offline-first personal finance Progressive Web App built with the **Emerald Finance** design system for **LKR** (`en-LK` / `si-LK`, `Asia/Colombo`), supporting **English** and **Sinhala** across Android, Windows, and modern web browsers.

## Highlights

- **Emerald Finance Design System**: Emerald Dark & Emerald Light themes, bundled Inter & Noto Sans Sinhala fonts, mobile-first 44px touch targets, prominent center `+` navigation button.
- **Exact Financial Engine**: Integer minor-unit (`amount_minor`, LKR cents) ledger math implementing all 15 mandatory financial business rules with zero floating-point drift.
- **Core Modules**:
  - Dashboard with real-time calculated balances, net worth, charts, budget utilization, savings goals, and upcoming payments
  - Fast Income & Expense tracking (5–10s entry flow) with custom categories and filters
  - **Cash in Hand** & **Savings** wallets with atomic transfers (no bank accounts)
  - Manually managed **Credit Cards** (never stores full card numbers, CVVs, or PINs)
  - **Loans & Debts** (borrowed, lent, personal loans, partial/full repayments, interest separation)
  - **Monthly Budgets** (overall + category limits with 80% / 100% warnings and historical review)
  - **Savings Goals** (allocations inside the Savings wallet with zero double-counting)
  - **Payment Reminders** (in-app + supported Web Push with deduplication)
  - **Reports & Exports** (Excel `.xlsx` with formula-injection protection + Sinhala-safe PDF export)
- **Offline-First & Security**:
  - Encrypted IndexedDB (`Dexie.js` + Web Crypto AES-GCM 256-bit / PBKDF2 SHA-256)
  - 6-digit local App PIN lock (hashed with PBKDF2 + random salt, auto-lock timer)
  - Persistent idempotent sync queue with version conflict detection
  - Encrypted manual JSON backup & restore with rollback
  - Full Supabase PostgreSQL schema with `auth.uid()` Row Level Security (RLS) on every table

## Quick Start

```bash
npm install
cp .env.example .env.local
# Add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local (optional for local offline testing)
npm run dev
```

## Scripts

```bash
npm run dev        # Start Vite dev server
npm run lint       # Run ESLint
npm run typecheck  # Run TypeScript checks
npm run test       # Run Vitest unit & integration tests
npm run build      # Build production bundle
npm run preview    # Preview production build
npm run test:e2e   # Run Playwright E2E tests
```

## Documentation

- [PRD](docs/PRD.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [UI/UX Spec](docs/UI_UX_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [Business Rules](docs/BUSINESS_RULES.md)
- [Security](docs/SECURITY.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Progress Log](docs/PROGRESS.md)
- [Agent Workflow Rules](AGENTS.md)

## Cost Target

Zero monthly subscription cost using free tiers: GitHub Pages/Actions, Cloudflare Pages (free tier), and Supabase (free tier). No paid APIs or bank integrations required.

## License

Private personal finance project source code. Never commit personal financial records, backups, or secrets.
