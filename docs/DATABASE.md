# Database Architecture (PostgreSQL / Supabase)

All migrations live in `supabase/migrations/` and are version-controlled.

## Tables
1. `profiles` — user profile metadata (`id` FK → `auth.users`)
2. `user_settings` — currency (`LKR`), locale (`en`/`si`), theme, timezone (`Asia/Colombo`), auto-lock minutes
3. `wallets` — default `cash` (Cash in Hand) and `savings` (Savings) wallets per user (no bank accounts)
4. `categories` — system and custom income/expense categories
5. `transactions` — core immutable/versioned ledger events (`amount_minor BIGINT`, `type`, `wallet_id`, `to_wallet_id`, `credit_card_id`, `loan_id`, `transaction_date`, `version`, `deleted_at`)
6. `transaction_entries` — double-entry-style normalized ledger legs linked to `transactions`
7. `credit_cards` — manually tracked cards (nickname, optional last 4 digits, limit, opening balance, statement/due days, minimum payment). **NO full card number, CVV, or PIN columns exist.**
8. `loans` — borrowed, lent, and personal loan accounts with principal, interest rate, due date, and status
9. `loan_payments` — principal and interest repayment history linked to `loans` and `transactions`
10. `budgets` — monthly overall and category-specific limits (`month_key` `YYYY-MM`)
11. `savings_goals` — goal definitions within the Savings wallet
12. `savings_allocations` — allocation/withdrawal entries inside Savings wallet (enforces total allocated ≤ Savings balance)
13. `reminders` — scheduled payment reminders with configurable lead days (`0`, `1`, `3`, `7`)
14. `notifications` — in-app notification inbox with deduplication keys
15. `push_subscriptions` — Web Push endpoints & keys per device
16. `sync_operations` — idempotent client sync log (`operation_id` UNIQUE)

## Integrity & Security
- Every table has `user_id UUID NOT NULL` with **Row Level Security (RLS)** enabled using `auth.uid() = user_id`.
- Monetary amounts use `BIGINT` minor units (`CHECK (amount_minor >= 0)` or `> 0` as appropriate).
- Atomic PostgreSQL RPC functions:
  - `create_atomic_transfer(...)`
  - `record_credit_card_payment(...)`
  - `record_loan_payment(...)`
  - `apply_sync_operation(...)` (idempotent via `operation_id` + version conflict detection)
